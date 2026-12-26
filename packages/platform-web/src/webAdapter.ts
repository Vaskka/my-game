import {
  COMPILE_ALLOW_ADS,
  type AdPlacementKind,
  type AudioPlayOptions,
  type AudioSettings,
  type BgmMode,
  type CanvasLike,
  type EditionType,
  type IPlatformHost,
  type KeyInputEvent,
  type LocaleCode,
  type PointerInputEvent,
  type RewardedAdResult,
  type ShareGamePayload,
  type TelemetryProps,
  type Unsubscribe,
  type ViewportInfo,
} from '@my-game/core';

export interface PlaytestFunnelSummary {
  sessions: number;
  runsStarted: number;
  onboardingCompleted: number;
  onboardingSkipped: number;
  highestWaveCleared: number;
  victories: number;
  gameovers: number;
  playAgainCount: number;
  sharesCopied: number;
  feedbackClicks: number;
  wavesClearedHistogram: Record<string, number>;
  recentEvents: Array<{
    readonly event: string;
    readonly ts: number;
    readonly props?: TelemetryProps;
  }>;
}

const FUNNEL_STORAGE_KEY = 'hex_core_funnel_v1';

interface WebTelemetryWindow extends Window {
  __HEX_FUNNEL__?: PlaytestFunnelSummary;
  __HEX_TELEMETRY_URL__?: string;
  __HEX_FEEDBACK_URL__?: string;
  __STEAM_WISHLIST_URL__?: string;
  plausible?: (event: string, opts?: { props?: TelemetryProps }) => void;
  umami?: { track: (event: string, props?: TelemetryProps) => void };
}

function createEmptyFunnel(): PlaytestFunnelSummary {
  return {
    sessions: 0,
    runsStarted: 0,
    onboardingCompleted: 0,
    onboardingSkipped: 0,
    highestWaveCleared: 0,
    victories: 0,
    gameovers: 0,
    playAgainCount: 0,
    sharesCopied: 0,
    feedbackClicks: 0,
    wavesClearedHistogram: {},
    recentEvents: [],
  };
}

function copyTextWithFallback(text: string): boolean {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      void navigator.clipboard.writeText(text).catch(() => undefined);
      return true;
    }
  } catch {
    // Fall through to execCommand fallback for restricted iframes (e.g. itch.io)
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', 'true');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    area.style.left = '-9999px';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

// D Dorian / Dark Precision Synth note frequencies (Hz)
const BASS_SEQ_CALM = [73.42, 73.42, 87.31, 87.31, 98.0, 98.0, 82.41, 87.31]; // D2, F2, G2, E2/F2
const BASS_SEQ_BOSS = [73.42, 146.83, 73.42, 130.81, 87.31, 174.61, 82.41, 164.81]; // Driving octave pulse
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

export class WebPlatformAdapter implements IPlatformHost {
  public readonly edition: EditionType;
  public readonly isAdEnabled: boolean;

  private readonly canvas: HTMLCanvasElement;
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
  private funnel: PlaytestFunnelSummary = createEmptyFunnel();

  constructor(canvas: HTMLCanvasElement, edition: EditionType = 'web_playtest') {
    this.canvas = canvas;
    this.edition = edition;
    this.isAdEnabled = COMPILE_ALLOW_ADS && edition === 'wechat_iaa';
    this.initFunnelState();
  }

  private initFunnelState(): void {
    try {
      const raw = window.localStorage.getItem(FUNNEL_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PlaytestFunnelSummary>;
        this.funnel = {
          ...createEmptyFunnel(),
          ...parsed,
          wavesClearedHistogram: { ...(parsed.wavesClearedHistogram ?? {}) },
          recentEvents: Array.isArray(parsed.recentEvents) ? parsed.recentEvents.slice(-30) : [],
        };
      }
    } catch {
      this.funnel = createEmptyFunnel();
    }
    this.funnel.sessions += 1;
    this.persistFunnel();
  }

  private persistFunnel(): void {
    (window as WebTelemetryWindow).__HEX_FUNNEL__ = this.funnel;
    try {
      window.localStorage.setItem(FUNNEL_STORAGE_KEY, JSON.stringify(this.funnel));
    } catch {
      // Ignore storage failures in private/iframe contexts
    }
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
      const val = window.localStorage.getItem(key);
      if (val !== null) {
        return val;
      }
    } catch {
      // Fall through to in-memory storage in restricted 3rd-party iframes
    }
    return this.memoryStorage.get(key) ?? null;
  }

  public async storageSet(key: string, value: string): Promise<void> {
    this.memoryStorage.set(key, value);
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Safe in-memory fallback when localStorage is blocked in 3rd-party iframes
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
    if (!ctx || ctx.state !== 'running') {
      return;
    }

    const bpm = this.bgmMode === 'boss' ? 124 : this.bgmMode === 'combat' ? 114 : 96;
    const stepDur = 60 / bpm / 2; // 8th-note grid

    if (this.bgmNextNoteTime < ctx.currentTime - 0.15) {
      this.bgmNextNoteTime = ctx.currentTime + 0.04;
    }

    while (this.bgmNextNoteTime < ctx.currentTime + 0.22) {
      this.scheduleBgmStep(ctx, this.bgmStep, this.bgmNextNoteTime, stepDur);
      this.bgmNextNoteTime += stepDur;
      this.bgmStep = (this.bgmStep + 1) % 32;
    }
  }

  private scheduleBgmStep(
    ctx: AudioContext,
    step: number,
    time: number,
    stepDur: number,
  ): void {
    const masterGain = this.audioSettings.bgmVolume * 0.085;
    if (masterGain <= 0.0005) return;

    const mode = this.bgmMode;
    const stepInBar = step % 16;
    const bassIdx = Math.floor(step / 4) % 8;

    // 1. Warm Lowpass Sub-Bass Pulse
    const playBass =
      mode === 'boss'
        ? step % 2 === 0
        : mode === 'combat'
          ? step % 4 === 0 || step % 16 === 10
          : step % 8 === 0;

    if (playBass) {
      const freq =
        mode === 'boss'
          ? BASS_SEQ_BOSS[step % BASS_SEQ_BOSS.length]!
          : BASS_SEQ_CALM[bassIdx]!;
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

    // 2. Precision Circuit Arpeggio Layer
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

    // 3. Tight Electronic Kick & Precision Tick (Combat & Boss only)
    if (mode === 'combat' || mode === 'boss') {
      if (step % 4 === 0) {
        const kick = ctx.createOscillator();
        const kGain = ctx.createGain();
        kick.type = 'sine';
        kick.frequency.setValueAtTime(mode === 'boss' ? 132 : 112, time);
        kick.frequency.exponentialRampToValueAtTime(38, time + 0.085);
        kGain.gain.setValueAtTime(masterGain * (mode === 'boss' ? 1.1 : 0.78), time);
        kGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.11);
        kick.connect(kGain);
        kGain.connect(ctx.destination);
        kick.start(time);
        kick.stop(time + 0.12);
      }
      if (step % 2 === 1) {
        const tick = ctx.createOscillator();
        const hp = ctx.createBiquadFilter();
        const tGain = ctx.createGain();
        tick.type = 'square';
        tick.frequency.setValueAtTime(mode === 'boss' ? 2400 : 1950, time);
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(1600, time);
        tGain.gain.setValueAtTime(masterGain * 0.16, time);
        tGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.028);
        tick.connect(hp);
        hp.connect(tGain);
        tGain.connect(ctx.destination);
        tick.start(time);
        tick.stop(time + 0.035);
      }
    }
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
        delay: number = 0,
        volScale: number = 1,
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
      // Ignore Web Audio errors in headless environments
    }
  }

  public getAdLabel(placement: AdPlacementKind, usesLeft: number, locale: LocaleCode): string {
    if (COMPILE_ALLOW_ADS && this.isAdEnabled) {
      if (placement === 'expand') {
        return locale === 'en' ? `Watch Ad +2 Tiles (${usesLeft})` : `看广告扩2格 (${usesLeft})`;
      }
      if (placement === 'take_all') {
        return locale === 'en'
          ? `Watch Rewarded Video: Take All 3! (${usesLeft} left)`
          : `观看激励视频：3 条协议全都要！(余 ${usesLeft} 次)`;
      }
      if (placement === 'double_chips') {
        return locale === 'en'
          ? `Watch Video: 2× Chips (+⚡${usesLeft})`
          : `看激励视频：结算芯片 ×2 (+⚡${usesLeft})`;
      }
      return locale === 'en' ? 'Watch Video: Full Core Revive' : '看激励视频满血复活再战';
    }
    return '';
  }

  public async showRewardedAd(_placementId: string): Promise<RewardedAdResult> {
    if (COMPILE_ALLOW_ADS && this.isAdEnabled) {
      return {
        completed: true,
        reason: 'web_dev_mock_grant',
      };
    }
    return {
      completed: false,
      reason: 'ads_disabled_in_web_playtest',
    };
  }

  public async unlockAchievement(_achievementId: string): Promise<void> {
    // No-op in web playtest host
  }

  public shareGame(payload: ShareGamePayload): void {
    let shareLine = payload.summaryText || payload.title;
    try {
      const href = window.location.href.split('#')[0] ?? '';
      if (href.startsWith('http')) {
        shareLine = `${shareLine} | ${href}`;
      }
    } catch {
      // Ignore URL access issues
    }
    copyTextWithFallback(shareLine);
    this.trackEvent('share_summary', { length: shareLine.length });
  }

  public openFeedbackPage(summaryText?: string): void {
    this.trackEvent('feedback_click', { hasSummary: Boolean(summaryText) });
    const w = window as WebTelemetryWindow;
    const customUrl = w.__HEX_FEEDBACK_URL__;
    const funnelSnap = `Sessions:${this.funnel.sessions} Runs:${this.funnel.runsStarted} MaxWaveCleared:${this.funnel.highestWaveCleared} Wins:${this.funnel.victories}`;
    const issueBody = encodeURIComponent(
      `### Playtest Run Diagnostic\n- Summary: ${summaryText ?? 'N/A'}\n- Funnel: ${funnelSnap}\n- Viewport: ${window.innerWidth}x${window.innerHeight} (${navigator.language})\n\n### Feedback (前3分钟哪里卡住 / 爽点或槽点)\n- `,
    );
    const issueTitle = encodeURIComponent('[Playtest Feedback] HEX-CORE: OVERCLOCK 试玩体验反馈');
    const url =
      customUrl ||
      `https://github.com/Vaskka/my-game/issues/new?title=${issueTitle}&body=${issueBody}`;
    try {
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch {
      // Ignore popup blockers in restricted environments
    }
  }

  public trackEvent(event: string, props?: TelemetryProps): void {
    const f = this.funnel;
    if (event === 'run_start') {
      f.runsStarted += 1;
      if (props?.isReplay === true) f.playAgainCount += 1;
    } else if (event === 'onboarding_complete') {
      if (props?.skipped === true) f.onboardingSkipped += 1;
      else f.onboardingCompleted += 1;
    } else if (event === 'wave_clear') {
      const w = Number(props?.wave ?? 0);
      if (w > 0) {
        f.highestWaveCleared = Math.max(f.highestWaveCleared, w);
        const key = `w${w}`;
        f.wavesClearedHistogram[key] = (f.wavesClearedHistogram[key] ?? 0) + 1;
      }
    } else if (event === 'run_end') {
      if (props?.result === 'victory') f.victories += 1;
      else if (props?.result === 'gameover') f.gameovers += 1;
    } else if (event === 'share_summary') {
      f.sharesCopied += 1;
    } else if (event === 'feedback_click') {
      f.feedbackClicks += 1;
    }

    f.recentEvents = [
      ...f.recentEvents.slice(-29),
      { event, ts: Date.now(), ...(props ? { props } : {}) },
    ];
    this.persistFunnel();

    // Optional privacy-safe external analytics hooks (0 cookies, 0 PII)
    const w = window as WebTelemetryWindow;
    try {
      w.plausible?.(event, props ? { props } : undefined);
      w.umami?.track(event, props);
      if (w.__HEX_TELEMETRY_URL__ && typeof navigator.sendBeacon === 'function') {
        const blob = new Blob(
          [
            JSON.stringify({
              event,
              edition: this.edition,
              props: props ?? {},
              vp: `${window.innerWidth}x${window.innerHeight}`,
              ts: Date.now(),
            }),
          ],
          { type: 'application/json' },
        );
        navigator.sendBeacon(w.__HEX_TELEMETRY_URL__, blob);
      }
    } catch {
      // Never allow telemetry failure to impact gameplay
    }
  }

  public openWishlistPage(): void {
    const customUrl = (
      window as unknown as { __STEAM_WISHLIST_URL__?: string }
    ).__STEAM_WISHLIST_URL__;
    const url =
      customUrl ||
      'https://store.steampowered.com/search/?term=HEX-CORE+OVERCLOCK';
    try {
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch {
      // Ignore popup blocker errors in headless/iframe environments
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
