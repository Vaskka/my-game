import type {
  AudioPlayOptions,
  CanvasLike,
  EditionType,
  IPlatformHost,
  KeyInputEvent,
  PointerInputEvent,
  RewardedAdResult,
  Unsubscribe,
  ViewportInfo,
} from '@my-game/core';

export class WebPlatformAdapter implements IPlatformHost {
  public readonly edition: EditionType;
  public readonly isAdEnabled: boolean;

  private readonly canvas: HTMLCanvasElement;
  private audioCtx: AudioContext | null = null;

  constructor(canvas: HTMLCanvasElement, edition: EditionType = 'web_playtest') {
    this.canvas = canvas;
    this.edition = edition;
    this.isAdEnabled = edition === 'wechat_iaa';
  }

  public getCanvas(): CanvasLike {
    return this.canvas as unknown as CanvasLike;
  }

  public getViewport(): ViewportInfo {
    const width = Math.max(1, Math.round(window.innerWidth));
    const height = Math.max(1, Math.round(window.innerHeight));
    const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
    return {
      width,
      height,
      dpr,
      orientation: width >= height ? 'landscape' : 'portrait',
    };
  }

  public async storageGet(key: string): Promise<string | null> {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  public async storageSet(key: string, value: string): Promise<void> {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Ignore storage quota/privacy mode failures
    }
  }

  public playAudio(id: string, opts?: AudioPlayOptions): void {
    try {
      const AudioCtx = window.AudioContext;
      if (!AudioCtx) return;
      if (!this.audioCtx) {
        this.audioCtx = new AudioCtx();
      }
      if (this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume();
      }

      const now = this.audioCtx.currentTime;
      const pitch = opts?.pitch ?? 1;
      const baseVol = Math.min(0.18, Math.max(0.015, (opts?.volume ?? 0.28) * 0.24));

      const playTone = (
        type: OscillatorType,
        fStart: number,
        fEnd: number,
        dur: number,
        delay: number = 0,
        volScale: number = 1,
      ): void => {
        if (!this.audioCtx) return;
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(Math.max(40, fStart * pitch), now + delay);
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, fEnd * pitch), now + delay + dur);
        gain.gain.setValueAtTime(baseVol * volScale, now + delay);
        gain.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
        osc.connect(gain);
        gain.connect(this.audioCtx.destination);
        osc.start(now + delay);
        osc.stop(now + delay + dur + 0.01);
      };

      switch (id) {
        case 'laser':
          playTone('triangle', 760, 320, 0.075, 0, 0.65);
          break;
        case 'arc':
          playTone('sawtooth', 920, 480, 0.06, 0, 0.45);
          playTone('square', 640, 1180, 0.05, 0.03, 0.35);
          break;
        case 'frost':
          playTone('sine', 520, 820, 0.11, 0, 0.6);
          break;
        case 'orbit':
          playTone('triangle', 460, 690, 0.055, 0, 0.45);
          break;
        case 'pulse':
          playTone('sawtooth', 190, 68, 0.16, 0, 0.9);
          playTone('triangle', 320, 120, 0.12, 0.02, 0.6);
          break;
        case 'siphon':
          playTone('sine', 380, 960, 0.11, 0, 0.65);
          break;
        case 'achievement':
          playTone('triangle', 587, 587, 0.09, 0, 0.9);
          playTone('triangle', 880, 880, 0.1, 0.07, 0.95);
          playTone('sine', 1174, 1318, 0.22, 0.14, 1.0);
          break;
        case 'nova':
          playTone('sawtooth', 240, 85, 0.18, 0, 0.9);
          playTone('triangle', 580, 190, 0.14, 0.02, 0.65);
          break;
        case 'merge':
          playTone('triangle', 440, 440, 0.08, 0, 0.9);
          playTone('triangle', 554, 554, 0.09, 0.055, 0.95);
          playTone('sine', 659, 880, 0.16, 0.11, 1.0);
          break;
        case 'buy':
          playTone('sine', 520, 680, 0.07, 0, 0.8);
          break;
        case 'sell':
          playTone('sine', 420, 290, 0.09, 0, 0.7);
          break;
        case 'expand':
          playTone('triangle', 330, 660, 0.12, 0, 0.85);
          break;
        case 'hit_core':
          playTone('sawtooth', 160, 65, 0.16, 0, 1.0);
          break;
        case 'breaker':
          playTone('sawtooth', 180, 740, 0.25, 0, 1.0);
          playTone('sine', 520, 110, 0.3, 0.08, 0.9);
          break;
        case 'wave_clear':
          playTone('triangle', 523, 523, 0.09, 0, 0.85);
          playTone('triangle', 659, 659, 0.09, 0.07, 0.9);
          playTone('triangle', 784, 1046, 0.18, 0.14, 1.0);
          break;
        case 'boss_kill':
          playTone('sawtooth', 220, 70, 0.26, 0, 1.0);
          playTone('triangle', 523, 1046, 0.24, 0.09, 0.95);
          break;
        case 'error':
          playTone('square', 190, 140, 0.09, 0, 0.55);
          break;
        default:
          playTone('sine', 460, 560, 0.06, 0, 0.65);
          break;
      }
    } catch {
      // Ignore Web Audio errors in headless environments
    }
  }

  public async showRewardedAd(_placementId: string): Promise<RewardedAdResult> {
    return {
      completed: false,
      reason: 'ads_disabled_in_web_playtest',
    };
  }

  public async unlockAchievement(_achievementId: string): Promise<void> {
    // No-op in web playtest host
  }

  public now(): number {
    return performance.now();
  }

  public requestFrame(callback: (timestampMs: number) => void): number {
    return window.requestAnimationFrame(callback);
  }

  public cancelFrame(handle: number): void {
    window.cancelAnimationFrame(handle);
  }

  public onPointer(listener: (event: PointerInputEvent) => void): Unsubscribe {
    const mapPoint = (e: PointerEvent, type: PointerInputEvent['type']): PointerInputEvent => {
      const rect = this.canvas.getBoundingClientRect();
      return {
        type,
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        pointerId: e.pointerId,
      };
    };

    const handleDown = (e: PointerEvent): void => listener(mapPoint(e, 'down'));
    const handleMove = (e: PointerEvent): void => listener(mapPoint(e, 'move'));
    const handleUp = (e: PointerEvent): void => listener(mapPoint(e, 'up'));
    const handleCancel = (e: PointerEvent): void => listener(mapPoint(e, 'cancel'));

    this.canvas.addEventListener('pointerdown', handleDown);
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleCancel);

    return () => {
      this.canvas.removeEventListener('pointerdown', handleDown);
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleCancel);
    };
  }

  public onKey(listener: (event: KeyInputEvent) => void): Unsubscribe {
    const handleDown = (e: KeyboardEvent): void => {
      if (e.code === 'Space') {
        e.preventDefault();
      }
      listener({ type: 'down', code: e.code, key: e.key });
    };
    const handleUp = (e: KeyboardEvent): void => {
      listener({ type: 'up', code: e.code, key: e.key });
    };

    window.addEventListener('keydown', handleDown);
    window.addEventListener('keyup', handleUp);

    return () => {
      window.removeEventListener('keydown', handleDown);
      window.removeEventListener('keyup', handleUp);
    };
  }

  public onResize(listener: (viewport: ViewportInfo) => void): Unsubscribe {
    const handleResize = (): void => {
      listener(this.getViewport());
    };
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
    };
  }
}
