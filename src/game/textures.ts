import * as THREE from 'three';

/**
 * Material Maker Equivalent — Real-Time Procedural PBR Texture Synthesizer.
 * Generates albedo, roughness, metalness, bump, and emissive CanvasTextures at runtime
 * with zero external image assets for wet neon asphalt, brushed gun metal,
 * glowing holographic signage, destructible crates, and megacity tower facades.
 */

export interface ProceduralPbrSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  metalnessMap?: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  emissiveMap?: THREE.CanvasTexture;
  dispose: () => void;
}

export function createTowerWindowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#070b14';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle vertical structural ribs
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  for (let x = 0; x < 256; x += 64) {
    ctx.fillRect(x, 0, 4, 512);
  }

  for (let y = 10; y < 502; y += 16) {
    const bandLit = Math.sin(y * 0.45) > -0.35;
    for (let x = 12; x < 244; x += 22) {
      const hash = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      const frac = hash - Math.floor(hash);
      if (bandLit && frac > 0.38) {
        ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.95, 0.35 + (frac - 0.38) * 1.1)})`;
        ctx.fillRect(x, y, 13, 7);
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.05)';
        ctx.fillRect(x, y, 13, 7);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCrateTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0d152a';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#00f5ff';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 236, 236);

  ctx.strokeStyle = 'rgba(255, 42, 133, 0.85)';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(24, 24);
  ctx.lineTo(232, 232);
  ctx.moveTo(232, 24);
  ctx.lineTo(24, 232);
  ctx.stroke();

  ctx.fillStyle = 'rgba(11, 17, 32, 0.88)';
  ctx.fillRect(58, 58, 140, 140);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 4;
  ctx.strokeRect(64, 64, 128, 128);

  // Subtle corner bolts
  ctx.fillStyle = '#94a3b8';
  [[74, 74], [182, 74], [74, 182], [182, 182]].forEach(([bx, by]) => {
    ctx.beginPath();
    ctx.arc(bx, by, 4, 0, Math.PI * 2);
    ctx.fill();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createRoadBumpTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#555555';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const v = 60 + Math.floor(Math.random() * 110);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, 2, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** Brushed gun-metal PBR texture set (used in Armory 3D weapon inspector). */
export function createBrushedMetalPbrSet(): ProceduralPbrSet {
  const size = 256;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const actx = albedoCanvas.getContext('2d')!;
  actx.fillStyle = '#cbd5e1';
  actx.fillRect(0, 0, size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d')!;
  rctx.fillStyle = '#5a5a5a';
  rctx.fillRect(0, 0, size, size);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Fine horizontal anisotropic machining streaks
  for (let y = 0; y < size; y++) {
    const streak = 0.85 + Math.sin(y * 1.9) * 0.08 + (Math.random() - 0.5) * 0.14;
    const av = Math.max(150, Math.min(245, Math.floor(205 * streak)));
    actx.fillStyle = `rgb(${av},${av},${Math.min(255, av + 6)})`;
    actx.fillRect(0, y, size, 1);

    const rv = Math.max(40, Math.min(160, Math.floor(88 + (Math.random() - 0.5) * 52)));
    rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rctx.fillRect(0, y, size, 1);

    const bv = Math.max(60, Math.min(200, Math.floor(128 + (Math.random() - 0.5) * 78)));
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(0, y, size, 1);
  }

  // Subtle machined panel seam lines
  [64, 192].forEach((py) => {
    bctx.fillStyle = '#303030';
    bctx.fillRect(0, py, size, 2);
    actx.fillStyle = 'rgba(15,23,42,0.28)';
    actx.fillRect(0, py, size, 2);
  });

  const makeTex = (c: HTMLCanvasElement, srgb: boolean) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };

  const map = makeTex(albedoCanvas, true);
  const roughnessMap = makeTex(roughCanvas, false);
  const bumpMap = makeTex(bumpCanvas, false);
  const metalnessMap = makeTex(roughCanvas, false);

  return {
    map,
    roughnessMap,
    metalnessMap,
    bumpMap,
    dispose: () => {
      map.dispose();
      roughnessMap.dispose();
      metalnessMap.dispose();
      bumpMap.dispose();
    },
  };
}

/** Glowing holographic cyberpunk billboard / signage texture for canyon pillars. */
export function createHoloSignTexture(label: string, accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgba(6, 12, 26, 0.9)';
  ctx.fillRect(0, 0, 256, 128);

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 5;
  ctx.strokeRect(8, 8, 240, 112);

  // Horizontal scanlines
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  for (let y = 12; y < 116; y += 6) ctx.fillRect(10, y, 236, 1.5);

  ctx.fillStyle = accentHex;
  ctx.font = 'bold 28px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 56);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 13px monospace';
  ctx.fillText('SECTOR // ONLINE', 128, 92);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface ImageTextureOptions {
  /** Treat source as sRGB color image (default true). */
  srgb?: boolean;
  /** Strip solid light-grey/white studio background via border flood-fill + 1px feathering. */
  keyOutLightBg?: boolean;
  /** Crop tightly to the non-transparent bounding box (alpha > 40). */
  cropOpaqueBounds?: boolean;
  /** Fill any remaining transparent pixels with a solid opaque hex color (for transparent: false meshes). */
  opaqueFillHex?: string;
  /** Straighten the bottom perspective road band of a track screenshot into a seamless top-down road tile. */
  extractRoadTile?: {
    topLeftX: number;
    topRightX: number;
    topY: number;
    botLeftX: number;
    botRightX: number;
    botY: number;
    outWidth?: number;
    outHeight?: number;
  };
  /** Apply moody moonlight slate-blue color grading & contrast for night canyon ruins. */
  moonlightGrade?: boolean;
  /** Apply soft vignette/edge alpha blending so rectangular backdrop planes fade cleanly into fog. */
  edgeFeather?: boolean;
  /** Subtle darkening multiplier (e.g. 0.55) for high-detail daylight backdrops in night scenes. */
  brightnessScale?: number;
  wrapS?: THREE.Wrapping;
  wrapT?: THREE.Wrapping;
  /** Max pixel width/height cap when running canvas post-processing (default 1024). */
  maxSize?: number;
}

/**
 * Loads an image asset via Three.js `TextureLoader` with graceful path fallbacks
 * (never throws or spams console errors if one candidate path differs slightly).
 * Optional canvas post-processing handles alpha key-out for grey/white backgrounds,
 * edge feathering, and moody moonlight color grading.
 */
export function loadAssetTextureWithFallback(
  candidates: readonly string[],
  options: ImageTextureOptions = {},
  onReady?: (tex: THREE.Texture) => void
): THREE.Texture {
  const {
    srgb = true,
    keyOutLightBg = false,
    cropOpaqueBounds = false,
    opaqueFillHex,
    extractRoadTile,
    moonlightGrade = false,
    edgeFeather = false,
    brightnessScale = 1,
    wrapS = THREE.ClampToEdgeWrapping,
    wrapT = THREE.ClampToEdgeWrapping,
    maxSize = 1024,
  } = options;

  const loader = new THREE.TextureLoader();
  loader.setCrossOrigin('anonymous');

  // Lightweight 1x1 transparent placeholder while loading (avoids WebGL blank-texture warnings)
  const fallbackCanvas = document.createElement('canvas');
  fallbackCanvas.width = 2;
  fallbackCanvas.height = 2;
  const placeholder = new THREE.CanvasTexture(fallbackCanvas);
  if (srgb) placeholder.colorSpace = THREE.SRGBColorSpace;

  const tryLoad = (idx: number) => {
    if (idx >= candidates.length) {
      return;
    }
    const url = candidates[idx];
    loader.load(
      url,
      (rawTex) => {
        const img = rawTex.image as HTMLImageElement | ImageBitmap | undefined;
        const needsCanvas =
          Boolean(img) &&
          (keyOutLightBg ||
            cropOpaqueBounds ||
            Boolean(opaqueFillHex) ||
            Boolean(extractRoadTile) ||
            moonlightGrade ||
            edgeFeather ||
            Math.abs(brightnessScale - 1) > 0.01);

        let finalTex: THREE.Texture = rawTex;
        if (img && needsCanvas) {
          const srcW = (img as HTMLImageElement).naturalWidth || (img as { width: number }).width || 512;
          const srcH = (img as HTMLImageElement).naturalHeight || (img as { height: number }).height || 512;

          if (extractRoadTile) {
            const outW = extractRoadTile.outWidth ?? 1024;
            const outH = extractRoadTile.outHeight ?? 1024;
            const roadCanvas = document.createElement('canvas');
            roadCanvas.width = outW;
            roadCanvas.height = outH;
            const rctx = roadCanvas.getContext('2d');
            if (rctx) {
              // Unwarp perspective road trapezoid scanline-by-scanline into parallel 4-lane asphalt
              for (let dy = 0; dy < outH; dy++) {
                const t = dy / Math.max(1, outH - 1);
                const sxLeft = (extractRoadTile.topLeftX + (extractRoadTile.botLeftX - extractRoadTile.topLeftX) * t) * srcW;
                const sxRight = (extractRoadTile.topRightX + (extractRoadTile.botRightX - extractRoadTile.topRightX) * t) * srcW;
                const sy = (extractRoadTile.topY + (extractRoadTile.botY - extractRoadTile.topY) * t) * srcH;
                const sw = Math.max(1, sxRight - sxLeft);
                rctx.drawImage(img as CanvasImageSource, sxLeft, sy, sw, 1.5, 0, dy, outW, 1.5);
              }
              // Blend top/bottom edges subtly so RepeatWrapping scrolls with zero seam
              const blendRows = Math.round(outH * 0.14);
              const topData = rctx.getImageData(0, 0, outW, blendRows);
              const botData = rctx.getImageData(0, outH - blendRows, outW, blendRows);
              for (let y = 0; y < blendRows; y++) {
                const a = y / Math.max(1, blendRows - 1);
                const rowOff = y * outW * 4;
                const mirrorOff = (blendRows - 1 - y) * outW * 4;
                for (let x = 0; x < outW * 4; x += 4) {
                  const br = botData.data[mirrorOff + x];
                  const bg = botData.data[mirrorOff + x + 1];
                  const bb = botData.data[mirrorOff + x + 2];
                  topData.data[rowOff + x] = Math.round(topData.data[rowOff + x] * a + br * (1 - a));
                  topData.data[rowOff + x + 1] = Math.round(topData.data[rowOff + x + 1] * a + bg * (1 - a));
                  topData.data[rowOff + x + 2] = Math.round(topData.data[rowOff + x + 2] * a + bb * (1 - a));
                }
              }
              rctx.putImageData(topData, 0, 0);

              if (Math.abs(brightnessScale - 1) > 0.01) {
                const allData = rctx.getImageData(0, 0, outW, outH);
                const ad = allData.data;
                for (let i = 0; i < ad.length; i += 4) {
                  ad[i] = Math.min(255, Math.round(ad[i] * brightnessScale));
                  ad[i + 1] = Math.min(255, Math.round(ad[i + 1] * brightnessScale));
                  ad[i + 2] = Math.min(255, Math.round(ad[i + 2] * brightnessScale));
                }
                rctx.putImageData(allData, 0, 0);
              }

              rawTex.dispose();
              const processed = new THREE.CanvasTexture(roadCanvas);
              if (srgb) processed.colorSpace = THREE.SRGBColorSpace;
              finalTex = processed;
              finalTex.wrapS = wrapS;
              finalTex.wrapT = wrapT;
              finalTex.needsUpdate = true;
              onReady?.(finalTex);
              return;
            }
          }

          const scale = Math.min(1, maxSize / Math.max(srcW, srcH));
          const w = Math.max(2, Math.round(srcW * scale));
          const h = Math.max(2, Math.round(srcH * scale));

          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });

          if (ctx) {
            ctx.drawImage(img as CanvasImageSource, 0, 0, w, h);
            const imgData = ctx.getImageData(0, 0, w, h);
            const d = imgData.data;

            if (keyOutLightBg) {
              // Sample 4 corners to detect whether image already has transparency or flat light grey/white bg
              const cornerIdxs = [
                0,
                (w - 1) * 4,
                (h - 1) * w * 4,
                ((h - 1) * w + (w - 1)) * 4,
              ];
              let transparentCorners = 0;
              let avgR = 0;
              let avgG = 0;
              let avgB = 0;
              for (const ci of cornerIdxs) {
                if (d[ci + 3] < 40) transparentCorners++;
                avgR += d[ci];
                avgG += d[ci + 1];
                avgB += d[ci + 2];
              }
              avgR /= 4;
              avgG /= 4;
              avgB /= 4;

              const cornerChroma =
                Math.max(avgR, avgG, avgB) - Math.min(avgR, avgG, avgB);
              const cornerLuma = avgR * 0.299 + avgG * 0.587 + avgB * 0.114;

              // Only flood-fill when background is actually opaque light-grey/white studio backdrop
              if (transparentCorners < 3 && cornerLuma > 165 && cornerChroma < 38) {
                const visited = new Uint8Array(w * h);
                const queue = new Int32Array(w * h);
                let head = 0;
                let tail = 0;
                const pushIfBg = (px: number, py: number) => {
                  const p = py * w + px;
                  if (visited[p]) return;
                  const i = p * 4;
                  const a = d[i + 3];
                  if (a < 16) {
                    visited[p] = 1;
                    queue[tail++] = p;
                    return;
                  }
                  const r = d[i];
                  const g = d[i + 1];
                  const b = d[i + 2];
                  const dist = Math.abs(r - avgR) + Math.abs(g - avgG) + Math.abs(b - avgB);
                  const chroma = Math.max(r, g, b) - Math.min(r, g, b);
                  if (dist < 105 && chroma < 34) {
                    visited[p] = 1;
                    d[i + 3] = 0;
                    queue[tail++] = p;
                  }
                };
                for (let x = 0; x < w; x++) {
                  pushIfBg(x, 0);
                  pushIfBg(x, h - 1);
                }
                for (let y = 0; y < h; y++) {
                  pushIfBg(0, y);
                  pushIfBg(w - 1, y);
                }
                while (head < tail) {
                  const p = queue[head++];
                  const px = p % w;
                  const py = (p - px) / w;
                  if (px > 0) pushIfBg(px - 1, py);
                  if (px + 1 < w) pushIfBg(px + 1, py);
                  if (py > 0) pushIfBg(px, py - 1);
                  if (py + 1 < h) pushIfBg(px, py + 1);
                }
                // Soft 1px alpha feather on edge pixels bordering keyed-out background
                for (let y = 1; y < h - 1; y++) {
                  for (let x = 1; x < w - 1; x++) {
                    const p = y * w + x;
                    if (visited[p]) continue;
                    const i = p * 4;
                    if (d[i + 3] === 0) continue;
                    if (visited[p - 1] || visited[p + 1] || visited[p - w] || visited[p + w]) {
                      const luma = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
                      if (luma > 185) d[i + 3] = Math.round(d[i + 3] * 0.42);
                    }
                  }
                }
              }
            }

            if (moonlightGrade || Math.abs(brightnessScale - 1) > 0.01) {
              const bScale = brightnessScale;
              for (let i = 0; i < d.length; i += 4) {
                if (d[i + 3] < 4) continue;
                let r = d[i] * bScale;
                let g = d[i + 1] * bScale;
                let b = d[i + 2] * bScale;
                if (moonlightGrade) {
                  // Moody cool moonlight slate-blue grade + deep contrast curve
                  r = Math.max(0, Math.min(255, (r - 128) * 1.12 + 112) * 0.72);
                  g = Math.max(0, Math.min(255, (g - 128) * 1.12 + 118) * 0.8);
                  b = Math.max(0, Math.min(255, (b - 128) * 1.14 + 132) * 0.98);
                }
                d[i] = r;
                d[i + 1] = g;
                d[i + 2] = b;
              }
            }

            if (edgeFeather) {
              for (let y = 0; y < h; y++) {
                const ny = y / (h - 1);
                const topFade = Math.min(1, ny / 0.14);
                const botFade = Math.min(1, (1 - ny) / 0.12);
                const yFade = Math.min(topFade, botFade);
                for (let x = 0; x < w; x++) {
                  const nx = x / (w - 1);
                  const sideFade = Math.min(1, Math.min(nx, 1 - nx) / 0.08);
                  const idx = (y * w + x) * 4;
                  d[idx + 3] = Math.round(d[idx + 3] * yFade * sideFade);
                }
              }
            }

            ctx.putImageData(imgData, 0, 0);

            let outCanvas = canvas;
            if (cropOpaqueBounds) {
              let minX = w;
              let minY = h;
              let maxX = -1;
              let maxY = -1;
              for (let y = 0; y < h; y++) {
                const row = y * w * 4;
                for (let x = 0; x < w; x++) {
                  if (d[row + x * 4 + 3] > 40) {
                    if (x < minX) minX = x;
                    if (x > maxX) maxX = x;
                    if (y < minY) minY = y;
                    if (y > maxY) maxY = y;
                  }
                }
              }
              if (maxX > minX + 4 && maxY > minY + 4) {
                const cw = maxX - minX + 1;
                const ch = maxY - minY + 1;
                const cropped = document.createElement('canvas');
                cropped.width = cw;
                cropped.height = ch;
                const cctx = cropped.getContext('2d');
                if (cctx) {
                  if (opaqueFillHex) {
                    cctx.fillStyle = opaqueFillHex;
                    cctx.fillRect(0, 0, cw, ch);
                  }
                  cctx.drawImage(canvas, minX, minY, cw, ch, 0, 0, cw, ch);
                  outCanvas = cropped;
                }
              }
            } else if (opaqueFillHex) {
              const filled = document.createElement('canvas');
              filled.width = w;
              filled.height = h;
              const fctx = filled.getContext('2d');
              if (fctx) {
                fctx.fillStyle = opaqueFillHex;
                fctx.fillRect(0, 0, w, h);
                fctx.drawImage(canvas, 0, 0);
                outCanvas = filled;
              }
            }

            rawTex.dispose();
            const processed = new THREE.CanvasTexture(outCanvas);
            if (srgb) processed.colorSpace = THREE.SRGBColorSpace;
            finalTex = processed;
          }
        } else if (srgb) {
          finalTex.colorSpace = THREE.SRGBColorSpace;
        }

        finalTex.wrapS = wrapS;
        finalTex.wrapT = wrapT;
        finalTex.needsUpdate = true;
        onReady?.(finalTex);
      },
      undefined,
      () => {
        tryLoad(idx + 1);
      }
    );
  };

  tryLoad(0);
  return placeholder;
}
