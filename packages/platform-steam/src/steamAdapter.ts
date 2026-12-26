import type {
  AudioPlayOptions,
  AudioSettings,
  BgmMode,
  CanvasLike,
  IPlatformHost,
  KeyInputEvent,
  PointerInputEvent,
  ShareGamePayload,
  Unsubscribe,
  ViewportInfo,
} from '@my-game/core';

export type SteamEdition = 'steam_premium' | 'steam_demo';

interface TauriInternalsLike {
  invoke<T = unknown>(cmd: string, args?: Record<string, unknown>): Promise<T>;
}

interface SteamWindow extends Window {
  __TAURI_INTERNALS__?: TauriInternalsLike;
  __STEAM_WISHLIST_CLICKS__?: number;
  __STEAM_UNLOCKED_ACHIEVEMENTS__?: string[];
}

// D Dorian / Dark Precision Synth note frequencies (Hz)
const BASS_SEQ_CALM = [73.42, 73.42, 87.31, 87.31, 98.0, 98.0, 82.41, 87.31];
const BASS_SEQ_BOSS = [73.42, 146.83, 73.42, 130.81, 87.31, 174.61, 82.41, 164.81];
const ARP_SEQ_PREP = [293.66, 0, 440.0, 0, 349.23, 0, 523.25, 0, 329.63, 0, 440.0, 0, 392.0, 0, 587.33, 0];
const ARP_SEQ_COMBAT = [
  293.66, 349.23, 440.0, 523.25,
  440.0, 349.23, 392.0, 587.33,
  329.63, 440.0, 523.25, 659.25,
  587.33, 440.0, 392.0, 349.23,
];
const ARP_SEQ_BOSS = [
  293.66, 311.13, 440.0, 587.33,
  293.66, 440.0, 622.25, 587.33,
  349.23, 440.0, 523.25, 698.46,
  659.25, 587.33, 440.0, 311.13,
];

function getTauriInternals(): TauriInternalsLike | null {
  const w = window as SteamWindow;
  return w.__TAURI_INTERNALS__ ?? null;
}

/**
 * Steam Desktop Adapter (Tauri v2 IPC + Steamworks Achievements / Steam Cloud + Graceful Offline Fallback).
 * Guaranteed ZERO ads (`isAdEnabled = false` immutable constant).
 */
export class SteamPlatformAdapter implements IPlatformHost {
  public readonly edition: SteamEdition;
  public readonly isAdEnabled = false as const;

  private readonly canvas: HTMLCanvasElement;
  private readonly steamAppId: string;
  private audioCtx: AudioContext | null = null;
  private bgmMode: BgmMode = 'off';
  private audioSettings: AudioSettings = {
    muted: false,
    sfxVolume: 0.75,
    bgmVolume: 0.5,
  };
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private bgmNextNoteTime = 0;
  private readonly memoryStorage = new Map<string, string>();

  constructor(canvas: HTMLCanvasElement, edition: SteamEdition, steamAppId: string) {
    this.canvas = canvas;
    this.edition = edition;
    this.steamAppId = steamAppId;
    document.title =
      edition === 'steam_demo' ? 'HEX-CORE: OVERCLOCK (Demo)' : 'HEX-CORE: OVERCLOCK';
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
    // 1. Prefer Steam Cloud via Tauri Rust bridge (auto-syncs Demo -> Full saves!)
    const tauri = getTauriInternals();
    if (tauri) {
      try {
        const cloudData = await tauri.invoke<string | null>('steam_cloud_read', {
          fileName: `${key}.json`,
        });
        if (typeof cloudData === 'string' && cloudData.length > 0) {
          return cloudData;
        }
      } catch {
        // Fall through to local mirror cleanly when Steam client is offline
      }
    }
    try {
      const localVal = window.localStorage.getItem(key);
      if (localVal !== null) {
        return localVal;
      }
    } catch {
      // Fall through to in-memory mirror
    }
    return this.memoryStorage.get(key) ?? null;
  }

  public async storageSet(key: string, value: string): Promise<void> {
    this.memoryStorage.set(key, value);
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Ignore browser localStorage errors
    }
    const tauri = getTauriInternals();
    if (tauri) {
      try {
        await tauri.invoke('steam_cloud_write', {
          fileName: `${key}.json`,
          content: value,
        });
      } catch {
        // Non-fatal: local mirror already saved
      }
    }
  }

  public async unlockAchievement(achievementId: string): Promise<void> {
    const sw = window as SteamWindow;
    if (!sw.__STEAM_UNLOCKED_ACHIEVEMENTS__) {
      sw.__STEAM_UNLOCKED_ACHIEVEMENTS__ = [];
    }
    if (!sw.__STEAM_UNLOCKED_ACHIEVEMENTS__.includes(achievementId)) {
      sw.__STEAM_UNLOCKED_ACHIEVEMENTS__.push(achievementId);
    }
    const tauri = getTauriInternals();
    if (tauri) {
      try {
        await tauri.invoke('unlock_steam_achievement', { achievementId });
      } catch {
        // Graceful no-op when running offline without Steam client
      }
    }
  }

  public openWishlistPage(): void {
    const sw = window as SteamWindow;
    sw.__STEAM_WISHLIST_CLICKS__ = (sw.__STEAM_WISHLIST_CLICKS__ ?? 0) + 1;
    const tauri = getTauriInternals();
    if (tauri) {
      void tauri.invoke('open_wishlist_page', { appId: this.steamAppId }).catch(() => undefined);
      return;
    }
    try {
      const storeUrl = `https://store.steampowered.com/app/${this.steamAppId}/`;
      window.open(storeUrl, '_blank', 'noopener,noreferrer');
    } catch {
      // Ignore popup restrictions in headless browser tests
    }
  }

  public shareGame(payload: ShareGamePayload): void {
    const text = payload.summaryText || payload.title;
    try {
      void navigator.clipboard?.writeText(text).catch(() => undefined);
    } catch {
      // Ignore clipboard permission errors in desktop webview
    }
  }

  public setAudioSettings(settings: AudioSettings): void {
    this.audioSettings = {
      muted: Boolean(settings.muted),
      sfxVolume: Math.max(0, Math.min(1, settings.sfxVolume)),
      bgmVolume: Math.max(0, Math.min(1, settings.bgmVolume)),
    };
    this.syncBgmScheduler();
  }

  public setBgmMode(mode: BgmMode): void {
    if (this.bgmMode === mode) return;
    this.bgmMode = mode;
    this.syncBgmScheduler();
  }

  public playAudio(id: string, opts?: AudioPlayOptions): void {
    if (this.audioSettings.muted || this.audioSettings.sfxVolume <= 0.01) {
      return;
    }
    const ctx = this.ensureAudioContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const pitch = opts?.pitch ?? 1;
      const baseVol =
        Math.min(0.2, Math.max(0.012, (opts?.volume ?? 0.28) * 0.26)) *
        this.audioSettings.sfxVolume;

      const playTone = (
        type: OscillatorType,
        fStart: number,
        fEnd: number,
        dur: number,
        delay = 0,
        volScale = 1,
      ): void => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(Math.max(40, fStart * pitch), now + delay);
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, fEnd * pitch), now + delay + dur);
        gain.gain.setValueAtTime(Math.max(0.0002, baseVol * volScale), now + delay);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + delay);
        osc.stop(now + delay + dur + 0.015);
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
      // Ignore Web Audio errors
    }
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

    const handleDown = (e: PointerEvent): void => {
      this.ensureAudioContext();
      this.syncBgmScheduler();
      listener(mapPoint(e, 'down'));
    };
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
      if (this.bgmTimer !== null) {
        window.clearInterval(this.bgmTimer);
        this.bgmTimer = null;
      }
    };
  }

  public onKey(listener: (event: KeyInputEvent) => void): Unsubscribe {
    const handleDown = (e: KeyboardEvent): void => {
      this.ensureAudioContext();
      this.syncBgmScheduler();
      // PC Desktop Fullscreen QoL: F11 or Alt+Enter
      if (e.code === 'F11' || (e.altKey && e.code === 'Enter')) {
        e.preventDefault();
        this.toggleFullscreen();
        return;
      }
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
    const handleResize = (): void => listener(this.getViewport());
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }

  private toggleFullscreen(): void {
    const tauri = getTauriInternals();
    if (tauri) {
      void tauri.invoke('toggle_fullscreen').catch(() => undefined);
      return;
    }
    try {
      if (!document.fullscreenElement) {
        void document.documentElement.requestFullscreen?.();
      } else {
        void document.exitFullscreen?.();
      }
    } catch {
      // Ignore headless fullscreen rejections
    }
  }

  private ensureAudioContext(): AudioContext | null {
    try {
      const AudioCtx = window.AudioContext;
      if (!AudioCtx) return null;
      if (!this.audioCtx) {
        this.audioCtx = new AudioCtx();
      }
      if (this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume();
      }
      return this.audioCtx;
    } catch {
      return null;
    }
  }

  private syncBgmScheduler(): void {
    const shouldPlay =
      this.bgmMode !== 'off' &&
      !this.audioSettings.muted &&
      this.audioSettings.bgmVolume > 0.01;

    if (!shouldPlay) {
      if (this.bgmTimer !== null) {
        window.clearInterval(this.bgmTimer);
        this.bgmTimer = null;
      }
      return;
    }

    if (this.bgmTimer === null) {
      this.bgmNextNoteTime = this.audioCtx ? this.audioCtx.currentTime + 0.06 : 0;
      this.bgmTimer = window.setInterval(() => this.tickBgmScheduler(), 90);
    }
  }

  private tickBgmScheduler(): void {
    if (
      this.bgmMode === 'off' ||
      this.audioSettings.muted ||
      this.audioSettings.bgmVolume <= 0.01
    ) {
      return;
    }
    const ctx = this.audioCtx;
    if (!ctx || ctx.state !== 'running') return;

    const bpm = this.bgmMode === 'boss' ? 124 : this.bgmMode === 'combat' ? 114 : 96;
    const stepDur = 60 / bpm / 2;

    if (this.bgmNextNoteTime < ctx.currentTime - 0.15) {
      this.bgmNextNoteTime = ctx.currentTime + 0.04;
    }

    while (this.bgmNextNoteTime < ctx.currentTime + 0.22) {
      this.scheduleBgmStep(ctx, this.bgmStep, this.bgmNextNoteTime, stepDur);
      this.bgmNextNoteTime += stepDur;
      this.bgmStep = (this.bgmStep + 1) % 32;
    }
  }

  private scheduleBgmStep(ctx: AudioContext, step: number, time: number, stepDur: number): void {
    const masterGain = this.audioSettings.bgmVolume * 0.085;
    if (masterGain <= 0.0005) return;

    const mode = this.bgmMode;
    const stepInBar = step % 16;
    const bassIdx = Math.floor(step / 4) % 8;

    const playBass =
      mode === 'boss'
        ? step % 2 === 0
        : mode === 'combat'
          ? step % 4 === 0 || step % 16 === 10
          : step % 8 === 0;

    if (playBass) {
      const freq =
        mode === 'boss' ? BASS_SEQ_BOSS[step % BASS_SEQ_BOSS.length]! : BASS_SEQ_CALM[bassIdx]!;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = mode === 'boss' ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq, time);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(mode === 'boss' ? 420 : mode === 'combat' ? 340 : 250, time);
      const dur = mode === 'boss' ? stepDur * 1.4 : stepDur * 3.2;
      const peak = masterGain * (mode === 'boss' ? 0.95 : mode === 'combat' ? 0.85 : 0.65);
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(peak, time + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(time);
      osc.stop(time + dur + 0.02);
    }

    const arpSeq =
      mode === 'boss' ? ARP_SEQ_BOSS : mode === 'combat' ? ARP_SEQ_COMBAT : ARP_SEQ_PREP;
    const arpFreq = arpSeq[stepInBar] ?? 0;
    if (arpFreq > 0 && (mode !== 'title' || step % 4 === 0)) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = mode === 'boss' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(arpFreq, time);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(
        mode === 'boss' ? 1850 : mode === 'combat' ? 1350 : mode === 'prep' ? 820 : 640,
        time,
      );
      const dur = mode === 'combat' || mode === 'boss' ? stepDur * 0.85 : stepDur * 1.65;
      const peak =
        masterGain *
        (mode === 'boss' ? 0.52 : mode === 'combat' ? 0.44 : mode === 'prep' ? 0.32 : 0.25);
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(peak, time + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(time);
      osc.stop(time + dur + 0.02);
    }
  }
}
