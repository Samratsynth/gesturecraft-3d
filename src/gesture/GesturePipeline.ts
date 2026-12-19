import { GestureType, HandLandmark, TrackerEngineStatus } from '../types/game';
import { classifyLandmarks, createHysteresisState } from './classifier';
import { resetEma2D, updateEma2D } from './ema';

export interface GestureFrame {
  active: boolean;
  aimX: number; // -1..1
  aimY: number; // -1..1
  gesture: GestureType;
  swipe: 'LEFT' | 'RIGHT' | null;
  pinchRatio: number;
  confidence: number;
  landmarks: HandLandmark[] | null;
  status: TrackerEngineStatus;
}

interface MediaPipeHandsResults {
  multiHandLandmarks?: HandLandmark[][];
}

interface MediaPipeHandsInstance {
  setOptions(options: {
    maxNumHands: number;
    modelComplexity: 0 | 1;
    minDetectionConfidence: number;
    minTrackingConfidence: number;
  }): void;
  onResults(cb: (results: MediaPipeHandsResults) => void): void;
  send(input: { image: HTMLVideoElement }): Promise<void>;
  close(): Promise<void>;
}

type MediaPipeHandsConstructor = new (config: {
  locateFile: (file: string) => string;
}) => MediaPipeHandsInstance;

const MEDIAPIPE_VERSION = '0.4.1675469240';
const MEDIAPIPE_CDN_BASE = `https://cdn.jsdelivr.net/npm/@mediapipe/hands@${MEDIAPIPE_VERSION}`;

const HAND_CONNECTIONS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

let cdnScriptPromise: Promise<MediaPipeHandsConstructor | null> | null = null;

function loadMediaPipeHandsFromCdn(): Promise<MediaPipeHandsConstructor | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  const existing = (window as unknown as { Hands?: MediaPipeHandsConstructor }).Hands;
  if (existing) return Promise.resolve(existing);

  if (cdnScriptPromise) return cdnScriptPromise;

  cdnScriptPromise = new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = `${MEDIAPIPE_CDN_BASE}/hands.js`;
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.referrerPolicy = 'no-referrer';
    const timeout = window.setTimeout(() => {
      resolve(null);
    }, 9000);

    script.onload = () => {
      window.clearTimeout(timeout);
      const ctor = (window as unknown as { Hands?: MediaPipeHandsConstructor }).Hands ?? null;
      resolve(ctor);
    };
    script.onerror = () => {
      window.clearTimeout(timeout);
      resolve(null);
    };
    document.head.appendChild(script);
  });

  return cdnScriptPromise;
}

/**
 * Real-time @mediapipe/hands webcam tracking pipeline with adaptive EMA smoothing,
 * glowing landmark skeleton overlay, and local motion-centroid fallback when offline.
 */
export class GesturePipeline {
  private video: HTMLVideoElement | null = null;
  private previewVideo: HTMLVideoElement | null = null;
  private stream: MediaStream | null = null;
  private overlayCanvas: HTMLCanvasElement | null = null;
  private overlayCtx: CanvasRenderingContext2D | null = null;

  private procCanvas: HTMLCanvasElement | null = null;
  private procCtx: CanvasRenderingContext2D | null = null;
  private prevFrame: Uint8ClampedArray | null = null;

  private mpHands: MediaPipeHandsInstance | null = null;
  private mpSending = false;
  private hysteresis = createHysteresisState();
  private ema = { x: 0, y: 0, initialized: false };

  private status: TrackerEngineStatus = 'OFFLINE';
  private lastTickMs = 0;
  private lastPalmX: number | null = null;
  private lastSwipeMs = 0;
  private running = false;
  private allowLaunch = true;
  private accentPrimary = '#00f5ff';
  private accentSecondary = '#ff2a85';

  private latestFrame: GestureFrame = {
    active: false,
    aimX: 0,
    aimY: 0,
    gesture: 'NONE',
    swipe: null,
    pinchRatio: 1,
    confidence: 0,
    landmarks: null,
    status: 'OFFLINE',
  };

  private onStatusChange?: (status: TrackerEngineStatus) => void;

  constructor(onStatusChange?: (status: TrackerEngineStatus) => void) {
    this.onStatusChange = onStatusChange;
  }

  public attachPreviewElements(
    video: HTMLVideoElement | null,
    overlayCanvas: HTMLCanvasElement | null
  ): void {
    this.previewVideo = video;
    this.overlayCanvas = overlayCanvas;
    this.overlayCtx = overlayCanvas ? overlayCanvas.getContext('2d') : null;

    if (video && this.stream) {
      video.srcObject = this.stream;
      void video.play().catch(() => {
        /* ignore autoplay errors */
      });
    }
  }

  public setAllowLaunch(allow: boolean): void {
    this.allowLaunch = allow;
  }

  public getStatus(): TrackerEngineStatus {
    return this.status;
  }

  public getLatestFrame(): GestureFrame {
    return this.latestFrame;
  }

  private setStatus(next: TrackerEngineStatus): void {
    if (this.status === next) return;
    this.status = next;
    this.latestFrame.status = next;
    this.onStatusChange?.(next);
  }

  public async start(): Promise<TrackerEngineStatus> {
    if (this.running) return this.status;
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      this.setStatus('UNSUPPORTED');
      return this.status;
    }

    this.setStatus('REQUESTING_CAMERA');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: 'user',
        },
        audio: false,
      });

      this.stream = stream;
      const video = document.createElement('video');
      video.srcObject = stream;
      video.muted = true;
      video.playsInline = true;
      await video.play();
      this.video = video;

      if (this.previewVideo) {
        this.previewVideo.srcObject = stream;
        void this.previewVideo.play().catch(() => {
          /* ignore */
        });
      }

      this.procCanvas = document.createElement('canvas');
      this.procCanvas.width = 96;
      this.procCanvas.height = 72;
      this.procCtx = this.procCanvas.getContext('2d', { willReadFrequently: true });
      this.prevFrame = null;
      resetEma2D(this.ema);
      this.hysteresis = createHysteresisState();
      this.running = true;

      // Attempt @mediapipe/hands via jsDelivr CDN (cleanest zero-config browser WASM path)
      this.setStatus('LOADING_MODEL');
      const HandsCtor = await loadMediaPipeHandsFromCdn();
      if (!this.running) return this.status;

      if (HandsCtor) {
        try {
          const hands = new HandsCtor({
            locateFile: (file) => `${MEDIAPIPE_CDN_BASE}/${file}`,
          });
          hands.setOptions({
            maxNumHands: 1,
            modelComplexity: 1,
            minDetectionConfidence: 0.65,
            minTrackingConfidence: 0.6,
          });
          hands.onResults(this.handleMediaPipeResults);
          this.mpHands = hands;
          this.setStatus('MEDIAPIPE_CDN');
          return this.status;
        } catch {
          this.mpHands = null;
        }
      }

      // Offline fallback: local optical motion tracker on live webcam stream
      this.setStatus('CAMERA_MOTION');
      return this.status;
    } catch {
      this.stop();
      this.setStatus('DENIED');
      return this.status;
    }
  }

  private handleMediaPipeResults = (results: MediaPipeHandsResults): void => {
    const hand = results.multiHandLandmarks?.[0];
    if (hand && hand.length >= 21) {
      const cls = classifyLandmarks(hand, this.hysteresis, this.allowLaunch);
      const smooth = updateEma2D(this.ema, cls.aimX, cls.aimY, 0.24, 0.58, 0.0025);

      // Detect Open Palm horizontal swipe Left / Right for pre-game menu navigation
      let swipe: 'LEFT' | 'RIGHT' | null = null;
      const now = performance.now();
      const palmX = 1 - hand[9].x; // mirrored wrist-to-middle center
      if (cls.gesture === 'SHIELD') {
        if (this.lastPalmX !== null && now - this.lastSwipeMs > 650) {
          const dx = palmX - this.lastPalmX;
          if (dx > 0.14) {
            swipe = 'RIGHT';
            this.lastSwipeMs = now;
            this.lastPalmX = palmX;
          } else if (dx < -0.14) {
            swipe = 'LEFT';
            this.lastSwipeMs = now;
            this.lastPalmX = palmX;
          }
        } else if (this.lastPalmX === null) {
          this.lastPalmX = palmX;
        }
      } else {
        this.lastPalmX = null;
      }

      this.latestFrame = {
        active: true,
        aimX: smooth.x,
        aimY: smooth.y,
        gesture: cls.gesture,
        swipe,
        pinchRatio: cls.pinchRatio,
        confidence: cls.confidence,
        landmarks: hand,
        status: this.status,
      };
    } else {
      this.lastPalmX = null;
      this.latestFrame = {
        ...this.latestFrame,
        active: false,
        gesture: 'NONE',
        swipe: null,
        pinchRatio: 1,
        landmarks: null,
        confidence: 0,
      };
    }
    this.drawOverlay(this.accentPrimary, this.accentSecondary);
  };

  /**
   * Call once per animation frame; throttles CV inference to ~30 Hz
   * to keep WebGL firmly at 60 FPS.
   */
  public tick(nowMs: number, accentPrimary: string, accentSecondary: string): GestureFrame {
    this.accentPrimary = accentPrimary;
    this.accentSecondary = accentSecondary;

    if (!this.running || !this.video || this.video.readyState < 2) {
      return this.latestFrame;
    }

    if (nowMs - this.lastTickMs < 33) {
      return this.latestFrame;
    }
    this.lastTickMs = nowMs;

    if (this.mpHands && this.status === 'MEDIAPIPE_CDN') {
      if (!this.mpSending) {
        this.mpSending = true;
        void this.mpHands
          .send({ image: this.video })
          .catch(() => {
            /* tolerate transient frame drops */
          })
          .finally(() => {
            this.mpSending = false;
          });
      }
      return this.latestFrame;
    }

    // Fallback optical motion centroid tracking
    const motion = this.analyzeOpticalMotion();
    if (motion) {
      const smooth = updateEma2D(this.ema, motion.aimX, motion.aimY, 0.22, 0.55);
      this.latestFrame = {
        active: true,
        aimX: smooth.x,
        aimY: smooth.y,
        gesture: motion.gesture,
        swipe: null,
        pinchRatio: motion.gesture === 'FIRE' ? 0.25 : 0.8,
        confidence: motion.confidence,
        landmarks: null,
        status: this.status,
      };
    } else {
      this.latestFrame = {
        ...this.latestFrame,
        active: false,
        gesture: 'NONE',
        pinchRatio: 1,
        confidence: 0,
      };
    }

    this.drawOverlay(accentPrimary, accentSecondary);
    return this.latestFrame;
  }

  private analyzeOpticalMotion(): {
    aimX: number;
    aimY: number;
    gesture: GestureType;
    confidence: number;
  } | null {
    if (!this.procCtx || !this.procCanvas || !this.video) return null;
    const w = this.procCanvas.width;
    const h = this.procCanvas.height;

    this.procCtx.drawImage(this.video, 0, 0, w, h);
    const data = this.procCtx.getImageData(0, 0, w, h).data;

    if (!this.prevFrame || this.prevFrame.length !== data.length) {
      this.prevFrame = new Uint8ClampedArray(data);
      return null;
    }

    let sumX = 0;
    let sumY = 0;
    let activePixels = 0;
    let totalDiff = 0;

    for (let y = 0; y < h; y += 2) {
      for (let x = 0; x < w; x += 2) {
        const idx = (y * w + x) * 4;
        const dr = Math.abs(data[idx] - this.prevFrame[idx]);
        const dg = Math.abs(data[idx + 1] - this.prevFrame[idx + 1]);
        const db = Math.abs(data[idx + 2] - this.prevFrame[idx + 2]);
        const diff = (dr + dg + db) / 3;
        if (diff > 22) {
          sumX += x;
          sumY += y;
          activePixels += 1;
          totalDiff += diff;
        }
      }
    }

    for (let i = 0; i < data.length; i += 4) {
      this.prevFrame[i] = this.prevFrame[i] * 0.72 + data[i] * 0.28;
      this.prevFrame[i + 1] = this.prevFrame[i + 1] * 0.72 + data[i + 1] * 0.28;
      this.prevFrame[i + 2] = this.prevFrame[i + 2] * 0.72 + data[i + 2] * 0.28;
    }

    if (activePixels < 14) return null;

    const rawX = 1 - sumX / activePixels / w;
    const rawY = sumY / activePixels / h;
    const aimX = Math.max(-1, Math.min(1, ((rawX - 0.16) / 0.68) * 2 - 1));
    const aimY = Math.max(-1, Math.min(1, ((rawY - 0.16) / 0.68) * 2 - 1));

    const areaRatio = activePixels / ((w / 2) * (h / 2));
    const avgIntensity = totalDiff / activePixels;

    let gesture: GestureType = 'AIM';
    if (areaRatio > 0.34) {
      gesture = 'SHIELD';
    } else if (avgIntensity > 46 && areaRatio < 0.22) {
      gesture = 'FIRE';
    }

    return {
      aimX,
      aimY,
      gesture,
      confidence: Math.min(0.95, 0.45 + areaRatio * 1.4),
    };
  }

  private drawOverlay(accentPrimary: string, accentSecondary: string): void {
    const canvas = this.overlayCanvas;
    const ctx = this.overlayCtx;
    if (!canvas || !ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const lms = this.latestFrame.landmarks;
    if (lms && lms.length >= 21) {
      const gesture = this.latestFrame.gesture;
      const lineColor =
        gesture === 'SHIELD'
          ? '#38bdf8'
          : gesture === 'FIRE'
            ? accentSecondary
            : gesture === 'LAUNCH'
              ? '#4ade80'
              : gesture === 'SWITCH'
                ? '#facc15'
                : gesture === 'MEDKIT'
                  ? '#22c55e'
                  : gesture === 'SLOWMO'
                    ? '#c084fc'
                    : accentPrimary;

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = lineColor;
      ctx.shadowColor = lineColor;
      ctx.shadowBlur = 10;
      ctx.lineWidth = 2.2;

      for (const [a, b] of HAND_CONNECTIONS) {
        const ax = (1 - lms[a].x) * w;
        const ay = lms[a].y * h;
        const bx = (1 - lms[b].x) * w;
        const by = lms[b].y * h;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.stroke();
      }

      // Draw glowing pinch bridge between thumb tip (4) and index tip (8)
      const tx = (1 - lms[4].x) * w;
      const ty = lms[4].y * h;
      const ix = (1 - lms[8].x) * w;
      const iy = lms[8].y * h;
      if (this.latestFrame.pinchRatio < 0.52) {
        ctx.strokeStyle = gesture === 'FIRE' ? '#ffffff' : accentSecondary;
        ctx.lineWidth = gesture === 'FIRE' ? 3.2 : 1.6;
        ctx.shadowColor = accentSecondary;
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(ix, iy);
        ctx.stroke();
      }

      // Draw landmark joint nodes
      for (let i = 0; i < lms.length; i++) {
        const px = (1 - lms[i].x) * w;
        const py = lms[i].y * h;
        const isTip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
        const isFocus = i === 4 || i === 8;
        ctx.fillStyle = isFocus ? accentSecondary : isTip ? '#ffffff' : lineColor;
        ctx.shadowColor = isFocus ? accentSecondary : lineColor;
        ctx.shadowBlur = isFocus ? 12 : 6;
        ctx.beginPath();
        ctx.arc(px, py, isFocus ? 4.2 : isTip ? 3 : 2.1, 0, Math.PI * 2);
        ctx.fill();
      }

      // Glowing reticle ring around index tip pointer
      ctx.strokeStyle = accentPrimary;
      ctx.lineWidth = 1.6;
      ctx.shadowColor = accentPrimary;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(ix, iy, 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      return;
    }

    // Fallback motion-tracking crosshair
    if (this.latestFrame.active) {
      const px = (this.latestFrame.aimX * 0.5 + 0.5) * w;
      const py = (this.latestFrame.aimY * 0.5 + 0.5) * h;
      const col =
        this.latestFrame.gesture === 'FIRE'
          ? accentSecondary
          : this.latestFrame.gesture === 'SHIELD'
            ? '#38bdf8'
            : accentPrimary;
      ctx.save();
      ctx.strokeStyle = col;
      ctx.shadowColor = col;
      ctx.shadowBlur = 10;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(px, py, 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(px - 16, py);
      ctx.lineTo(px + 16, py);
      ctx.moveTo(px, py - 16);
      ctx.lineTo(px, py + 16);
      ctx.stroke();
      ctx.restore();
    }
  }

  public consumeSwipe(): 'LEFT' | 'RIGHT' | null {
    const s = this.latestFrame.swipe;
    if (s) this.latestFrame.swipe = null;
    return s;
  }

  public stop(): void {
    this.running = false;
    this.mpSending = false;
    if (this.stream) {
      this.stream.getTracks().forEach((track) => track.stop());
      this.stream = null;
    }
    if (this.video) {
      this.video.srcObject = null;
      this.video = null;
    }
    if (this.previewVideo) {
      this.previewVideo.srcObject = null;
    }
    this.prevFrame = null;
    this.latestFrame = {
      ...this.latestFrame,
      active: false,
      gesture: 'NONE',
      landmarks: null,
      confidence: 0,
    };
    if (this.overlayCtx && this.overlayCanvas) {
      this.overlayCtx.clearRect(0, 0, this.overlayCanvas.width, this.overlayCanvas.height);
    }
    if (this.status !== 'DENIED' && this.status !== 'UNSUPPORTED') {
      this.setStatus('OFFLINE');
    }
  }

  public dispose(): void {
    this.stop();
    if (this.mpHands) {
      void this.mpHands.close().catch(() => {
        /* ignore */
      });
      this.mpHands = null;
    }
  }
}
