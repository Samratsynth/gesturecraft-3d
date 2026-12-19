import { VoiceStatus } from '../types/game';

export type VoiceAction =
  | 'START'
  | 'LAUNCH'
  | 'ARMORY'
  | 'LEFT'
  | 'RIGHT'
  | 'FIRE'
  | 'SHIELD'
  | 'MEDKIT'
  | 'DEAGLE'
  | 'SNIPER'
  | 'SHOTGUN'
  | 'SMG'
  | 'RIFLE'
  | 'EMP_LAUNCHER'
  | 'SWITCH'
  | 'SLOWMO'
  | 'THERMAL'
  | 'SHURIKEN'
  | 'DRIFT'
  | 'RELOAD'
  | 'REPLAY';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly 0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  readonly resultIndex: number;
  readonly results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

/**
 * 100% browser-native Web Speech API voice command fallback (zero external API).
 * Supports: "Start", "Launch", "Left", "Right", "Fire", "Shield",
 * "Medkit", "Heal", "Sniper", "Desert Eagle", "Switch", "Replay".
 */
export class VoiceCommandEngine {
  private recognition: SpeechRecognitionInstance | null = null;
  private status: VoiceStatus = 'OFF';
  private active = false;
  private lastActionMs = 0;
  private onCommand: (action: VoiceAction, transcript: string) => void;
  private onStatusChange: (status: VoiceStatus) => void;

  constructor(
    onCommand: (action: VoiceAction, transcript: string) => void,
    onStatusChange: (status: VoiceStatus) => void
  ) {
    this.onCommand = onCommand;
    this.onStatusChange = onStatusChange;
  }

  private getCtor(): SpeechRecognitionCtor | null {
    if (typeof window === 'undefined') return null;
    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
  }

  public isSupported(): boolean {
    return this.getCtor() !== null;
  }

  public getStatus(): VoiceStatus {
    return this.status;
  }

  private setStatus(next: VoiceStatus): void {
    this.status = next;
    this.onStatusChange(next);
  }

  public start(): void {
    const Ctor = this.getCtor();
    if (!Ctor) {
      this.setStatus('UNSUPPORTED');
      return;
    }
    if (this.active) return;

    try {
      const rec = new Ctor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = 'en-US';

      rec.onresult = (event) => {
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          const text = (res?.[0]?.transcript || '').trim().toLowerCase();
          if (!text) continue;
          const action = this.matchPhrase(text);
          if (action) {
            const now = performance.now();
            // Rate limit voice actions to avoid duplicate triggers from interim frames
            if (now - this.lastActionMs < 480) continue;
            this.lastActionMs = now;
            this.onCommand(action, text);
          }
        }
      };

      rec.onerror = (e) => {
        if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
          this.active = false;
          this.setStatus('DENIED');
        }
      };

      rec.onend = () => {
        if (this.active) {
          try {
            rec.start();
          } catch {
            this.active = false;
            this.setStatus('OFF');
          }
        }
      };

      rec.start();
      this.recognition = rec;
      this.active = true;
      this.setStatus('LISTENING');
    } catch {
      this.active = false;
      this.setStatus('DENIED');
    }
  }

  private matchPhrase(text: string): VoiceAction | null {
    if (text.includes('emp launcher') || text.includes('rail launcher') || text.includes('launcher')) {
      return 'EMP_LAUNCHER';
    }
    if (text.includes('desert eagle') || text.includes('deagle') || text.includes('eagle')) {
      return 'DEAGLE';
    }
    if (text.includes('sniper') || text.includes('rail-x') || text.includes('scope')) {
      return 'SNIPER';
    }
    if (text.includes('shotgun') || text.includes('breacher')) {
      return 'SHOTGUN';
    }
    if (text.includes('smg') || text.includes('vector')) {
      return 'SMG';
    }
    if (text.includes('assault rifle') || text.includes('plasma rifle') || text.includes('rifle') || text.includes('mk')) {
      return 'RIFLE';
    }
    if (text.includes('armory') || text.includes('loadout') || text.includes('weapons')) {
      return 'ARMORY';
    }
    if (text.includes('medkit') || text.includes('heal') || text.includes('health') || text.includes('repair')) {
      return 'MEDKIT';
    }
    if (text.includes('slow mo') || text.includes('slowmo') || text.includes('bullet time') || text.includes('slow')) {
      return 'SLOWMO';
    }
    if (text.includes('thermal') || text.includes('infrared') || text.includes('vision')) {
      return 'THERMAL';
    }
    if (text.includes('shuriken') || text.includes('distract')) {
      return 'SHURIKEN';
    }
    if (text.includes('drift')) {
      return 'DRIFT';
    }
    if (text.includes('reload')) {
      return 'RELOAD';
    }
    if (text.includes('replay') || text.includes('restart') || text.includes('again')) {
      return 'REPLAY';
    }
    if (text.includes('switch') || text.includes('change gun') || text.includes('swap')) {
      return 'SWITCH';
    }
    if (text.includes('shield') || text.includes('cloak') || text.includes('emp')) {
      return 'SHIELD';
    }
    if (text.includes('fire') || text.includes('shoot') || text.includes('attack')) {
      return 'FIRE';
    }
    if (text.includes('launch') || text.includes('deploy')) {
      return 'LAUNCH';
    }
    if (text.includes('start') || text.includes('play')) {
      return 'START';
    }
    if (text.includes('left')) {
      return 'LEFT';
    }
    if (text.includes('right')) {
      return 'RIGHT';
    }
    return null;
  }

  public stop(): void {
    this.active = false;
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch {
        /* ignore */
      }
      this.recognition = null;
    }
    if (this.status !== 'DENIED' && this.status !== 'UNSUPPORTED') {
      this.setStatus('OFF');
    }
  }

  public dispose(): void {
    this.stop();
  }
}
