import type {
  AdPlacementKind,
  AudioPlayOptions,
  AudioSettings,
  BgmMode,
  CanvasLike,
  EditionType,
  IPlatformHost,
  KeyInputEvent,
  LocaleCode,
  PointerInputEvent,
  RewardedAdResult,
  ShareGamePayload,
  Unsubscribe,
  ViewportInfo,
} from '@my-game/core';
import type { TtCanvas, TtRewardedVideoAd, TtTouchEvent, TtWebAudioContextLike } from './ttTypes.js';

declare const __HEX_ALLOW_ADS__: boolean;

export interface DouyinAdUnitConfig {
  readonly expand_grid: string;
  readonly take_all_protocols: string;
  readonly revive_core: string;
  readonly double_chips: string;
}

function getDefaultAdUnits(): DouyinAdUnitConfig {
  if (__HEX_ALLOW_ADS__) {
    // Replace with real Douyin Open Platform Ad Unit IDs after passing Traffic-Owner review,
    // then build with `npm run build:douyin:ads` (DOUYIN_ENABLE_ADS=true).
    return {
      expand_grid: 'adunit-placeholder-douyin-expand',
      take_all_protocols: 'adunit-placeholder-douyin-take-all',
      revive_core: 'adunit-placeholder-douyin-revive',
      double_chips: 'adunit-placeholder-douyin-double-chips',
    };
  }
  return { expand_grid: '', take_all_protocols: '', revive_core: '', double_chips: '' };
}

const MAX_REWARDED_ADS_PER_SESSION = 12;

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

/**
 * Pure Douyin (ByteDance) Mini-Game Platform Adapter (Zero DOM, Pure Canvas 2D, Pure IAA).
 */
export class DouyinPlatformAdapter implements IPlatformHost {
  public readonly edition: EditionType = 'douyin_iaa';
  public readonly isAdEnabled: boolean = __HEX_ALLOW_ADS__;
  public readonly supportsSaveSlots = false;

  private readonly canvas: TtCanvas;
  private readonly adUnits: DouyinAdUnitConfig;
  private readonly memoryStorage = new Map<string, string>();
  private readonly adCache = new Map<string, TtRewardedVideoAd>();

  private adInFlight = false;
  private sessionAdCount = 0;
  private audioCtx: TtWebAudioContextLike | null = null;
  private bgmMode: BgmMode = 'off';
  private bgmPausedByLifecycle = false;
  private audioSettings: AudioSettings = {
    muted: false,
    sfxVolume: 0.75,
    bgmVolume: 0.48,
  };
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private bgmNextNoteTime = 0;
  private lastShareTitle = '九格核心过载 — 合体炮台连线翻倍，三分钟超爽守塔！';

  constructor(adUnits: Partial<DouyinAdUnitConfig> = {}) {
    if (typeof tt === 'undefined') {
      throw new Error('DouyinPlatformAdapter requires the Douyin Mini-Game global `tt` runtime.');
    }
    this.adUnits = __HEX_ALLOW_ADS__
      ? { ...getDefaultAdUnits(), ...adUnits }
      : { expand_grid: '', take_all_protocols: '', revive_core: '', double_chips: '' };
    this.canvas = tt.createCanvas();
    this.setupShareHandlers();
    this.setupLifecycleHandlers();
    if (__HEX_ALLOW_ADS__) {
      this.preloadRewardedAds();
    }
  }

  public getCanvas(): CanvasLike {
    return this.canvas;
  }

  public getViewport(): ViewportInfo {
    const info = tt!.getSystemInfoSync();
    const width = Math.max(1, Math.round(info.windowWidth));
    const height = Math.max(1, Math.round(info.windowHeight));
    const dpr = Math.max(1, Math.min(3, info.pixelRatio || 2));
    // Reserve space for iOS/Android notch, status bar, AND Douyin top-right capsule / custom buttons
    const rawSafeTop = info.safeArea ? info.safeArea.top : (info.statusBarHeight ?? 0);
    let capsuleBottom = 0;
    try {
      const menuRect = tt?.getMenuButtonBoundingClientRect?.();
      if (menuRect && menuRect.bottom > 0) {
        capsuleBottom = Math.max(capsuleBottom, menuRect.bottom + 6);
      }
      const customRects = tt?.getCustomButtonBoundingClientRect?.();
      if (customRects?.capsule && customRects.capsule.bottom > 0) {
        capsuleBottom = Math.max(capsuleBottom, customRects.capsule.bottom + 6);
      }
      if (customRects?.leftIcon && customRects.leftIcon.bottom > 0) {
        capsuleBottom = Math.max(capsuleBottom, customRects.leftIcon.bottom + 6);
      }
    } catch {
      // Ignore on unsupported simulator runtimes
    }
    const safeTop = Math.max(0, Math.min(116, Math.round(Math.max(rawSafeTop, capsuleBottom))));
    const safeBottom = info.safeArea ? Math.max(0, Math.round(height - info.safeArea.bottom)) : 0;
    return {
      width,
      height,
      dpr,
      orientation: width >= height ? 'landscape' : 'portrait',
      safeTop,
      safeBottom,
    };
  }

  public async storageGet(key: string): Promise<string | null> {
    try {
      const val = tt!.getStorageSync(key);
      if (typeof val === 'string' && val.length > 0) {
        return val;
      }
      return this.memoryStorage.get(key) ?? null;
    } catch {
      return this.memoryStorage.get(key) ?? null;
    }
  }

  public async storageSet(key: string, value: string): Promise<void> {
    this.memoryStorage.set(key, value);
    try {
      tt!.setStorageSync(key, value);
    } catch {
      // Safe fallback to in-memory cache if quota exceeded
    }
  }

  public getEditionLabel(locale: LocaleCode): string {
    switch (locale) {
      case 'zh-TW':
        return '抖音小遊戲版';
      case 'en':
        return 'Douyin Mini-Game';
      case 'ja':
        return 'Douyin ミニゲーム版';
      case 'ko':
        return 'Douyin 미니게임';
      default:
        return '抖音小游戏版';
    }
  }

  public getAdLabel(placement: AdPlacementKind, usesLeft: number, locale: LocaleCode): string {
    if (__HEX_ALLOW_ADS__) {
      if (placement === 'expand') {
        switch (locale) {
          case 'zh-TW':
            return `看廣告擴2格 (${usesLeft})`;
          case 'en':
            return `Watch Ad +2 Tiles (${usesLeft})`;
          case 'ja':
            return `広告視聴 +2マス (${usesLeft})`;
          case 'ko':
            return `광고 보고 +2칸 (${usesLeft})`;
          default:
            return `看广告扩2格 (${usesLeft})`;
        }
      }
      if (placement === 'take_all') {
        switch (locale) {
          case 'zh-TW':
            return `觀看激勵影片：3 條協議全都要！(餘 ${usesLeft} 次)`;
          case 'en':
            return `Watch Rewarded Video: Take All 3! (${usesLeft} left)`;
          case 'ja':
            return `広告視聴：3種すべて獲得！(残 ${usesLeft})`;
          case 'ko':
            return `리워드 광고: 3개 모두 획득! (${usesLeft}회)`;
          default:
            return `观看激励视频：3 条协议全都要！(余 ${usesLeft} 次)`;
        }
      }
      if (placement === 'double_chips') {
        switch (locale) {
          case 'zh-TW':
            return `看激勵影片：結算晶片 ×2 (+⚡${usesLeft})`;
          case 'en':
            return `Watch Video: 2× Chips (+⚡${usesLeft})`;
          case 'ja':
            return `広告視聴：報酬チップ ×2 (+⚡${usesLeft})`;
          case 'ko':
            return `광고 보고 칩 ×2배 (+⚡${usesLeft})`;
          default:
            return `看激励视频：结算芯片 ×2 (+⚡${usesLeft})`;
        }
      }
      switch (locale) {
        case 'zh-TW':
          return '看激勵影片滿血復活再戰';
        case 'en':
          return 'Watch Video: Full Core Revive';
        case 'ja':
          return '広告視聴でコア全回復リトライ';
        case 'ko':
          return '광고 보고 실드 100% 부활';
        default:
          return '看激励视频满血复活再战';
      }
    }
    return '';
  }

  public async showRewardedAd(placementId: string): Promise<RewardedAdResult> {
    if (!__HEX_ALLOW_ADS__) {
      return { completed: false, reason: 'ads_disabled' };
    } else {
      if (this.adInFlight) {
        return { completed: false, reason: 'ad_already_in_flight' };
      }
      if (this.sessionAdCount >= MAX_REWARDED_ADS_PER_SESSION) {
        return { completed: false, reason: 'session_cap_reached' };
      }

      const adUnitId = this.resolveAdUnitId(placementId);
      const envType = tt?.getEnvInfoSync?.().microapp?.envType ?? 'development';

      if (adUnitId.startsWith('adunit-placeholder-') && envType !== 'production') {
        this.sessionAdCount += 1;
        return { completed: true, reason: 'dev_placeholder_grant' };
      }

      if (!tt?.createRewardedVideoAd) {
        return { completed: false, reason: 'sdk_unsupported' };
      }

      this.adInFlight = true;
      const prevPaused = this.bgmPausedByLifecycle;
      this.bgmPausedByLifecycle = true;
      this.syncBgmScheduler();

      try {
        let ad = this.adCache.get(adUnitId);
        if (!ad) {
          ad = tt.createRewardedVideoAd({ adUnitId });
          this.adCache.set(adUnitId, ad);
        }

        const result = await new Promise<RewardedAdResult>((resolve) => {
          let settled = false;
          const finish = (res: RewardedAdResult): void => {
            if (settled) return;
            settled = true;
            ad!.offClose?.(onClose);
            ad!.offError?.(onError);
            resolve(res);
          };

          const onClose = (res?: { readonly isEnded?: boolean }): void => {
            const completed = res === undefined ? true : Boolean(res.isEnded);
            if (completed) {
              this.sessionAdCount += 1;
            }
            finish({
              completed,
              reason: completed ? 'rewarded_completed' : 'user_closed_early',
            });
          };

          const onError = (err: { readonly errCode?: number; readonly errMsg?: string }): void => {
            finish({
              completed: false,
              reason: err.errMsg ? `ad_error_${err.errCode ?? 0}:${err.errMsg}` : 'ad_load_failed',
            });
          };

          ad!.onClose(onClose);
          ad!.onError(onError);

          ad!.show().catch(() => {
            ad!
              .load()
              .then(() => ad!.show())
              .catch(() => finish({ completed: false, reason: 'ad_show_failed' }));
          });
        });

        return result;
      } finally {
        this.adInFlight = false;
        this.bgmPausedByLifecycle = prevPaused;
        this.syncBgmScheduler();
      }
    }
  }

  public async unlockAchievement(_achievementId: string): Promise<void> {
    // Achievements are persisted locally in v2 save storage
  }

  public shareGame(payload: ShareGamePayload): void {
    this.lastShareTitle = payload.title;
    const imageUrl = payload.imageUrl ?? this.captureShareImage();
    try {
      tt?.shareAppMessage?.({
        title: payload.title,
        ...(imageUrl ? { imageUrl } : {}),
        ...(payload.query ? { query: payload.query } : {}),
      });
    } catch {
      // Ignore share cancellation errors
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
    if (this.audioSettings.muted || this.audioSettings.sfxVolume <= 0.01 || this.bgmPausedByLifecycle) {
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
        type: 'sine' | 'square' | 'sawtooth' | 'triangle',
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
          break;
        case 'frost':
          playTone('sine', 520, 820, 0.11, 0, 0.6);
          break;
        case 'pulse':
        case 'nova':
          playTone('sawtooth', 210, 72, 0.16, 0, 0.9);
          break;
        case 'merge':
        case 'wave_clear':
        case 'achievement':
          playTone('triangle', 440, 440, 0.08, 0, 0.85);
          playTone('sine', 659, 880, 0.15, 0.07, 0.95);
          break;
        case 'hit_core':
          playTone('sawtooth', 160, 65, 0.15, 0, 1.0);
          break;
        case 'breaker':
        case 'boss_kill':
          playTone('sawtooth', 200, 72, 0.24, 0, 1.0);
          playTone('triangle', 523, 1046, 0.22, 0.08, 0.9);
          break;
        case 'error':
          playTone('square', 190, 140, 0.09, 0, 0.55);
          break;
        default:
          playTone('sine', 480, 600, 0.065, 0, 0.65);
          break;
      }
    } catch {
      // Safe silent fallback on unsupported Douyin hosts
    }
  }

  public now(): number {
    return Date.now();
  }

  public requestFrame(callback: (timestampMs: number) => void): number {
    return requestAnimationFrame(callback);
  }

  public cancelFrame(handle: number): void {
    cancelAnimationFrame(handle);
  }

  public onPointer(listener: (event: PointerInputEvent) => void): Unsubscribe {
    const emit = (e: TtTouchEvent, type: PointerInputEvent['type']): void => {
      const touch = e.changedTouches[0] ?? e.touches[0];
      if (!touch) return;
      if (type === 'down') {
        // Unlock WebAudio strictly inside a real touch gesture per Douyin autoplay policy
        this.ensureAudioContext();
        this.syncBgmScheduler();
      }
      listener({
        type,
        x: touch.clientX,
        y: touch.clientY,
        pointerId: touch.identifier,
      });
    };

    const onStart = (e: TtTouchEvent): void => emit(e, 'down');
    const onMove = (e: TtTouchEvent): void => emit(e, 'move');
    const onEnd = (e: TtTouchEvent): void => emit(e, 'up');
    const onCancel = (e: TtTouchEvent): void => emit(e, 'cancel');

    tt!.onTouchStart(onStart);
    tt!.onTouchMove(onMove);
    tt!.onTouchEnd(onEnd);
    tt!.onTouchCancel(onCancel);

    return () => {
      tt?.offTouchStart?.(onStart);
      tt?.offTouchMove?.(onMove);
      tt?.offTouchEnd?.(onEnd);
      tt?.offTouchCancel?.(onCancel);
      if (this.bgmTimer !== null) {
        clearInterval(this.bgmTimer);
        this.bgmTimer = null;
      }
    };
  }

  public onKey(_listener: (event: KeyInputEvent) => void): Unsubscribe {
    // Douyin Mini-Game is touch-first
    return () => undefined;
  }

  public onResize(listener: (viewport: ViewportInfo) => void): Unsubscribe {
    const handle = (): void => listener(this.getViewport());
    tt?.onWindowResize?.(handle);
    // Re-sync viewport once shortly after boot in case Douyin capsule rect was 0 on initial tick
    const syncTimer = setTimeout(() => listener(this.getViewport()), 180);
    return () => {
      clearTimeout(syncTimer);
      tt?.offWindowResize?.(handle);
    };
  }

  private resolveAdUnitId(placementId: string): string {
    if (__HEX_ALLOW_ADS__) {
      if (placementId === 'expand_grid') return this.adUnits.expand_grid;
      if (placementId === 'take_all_protocols') return this.adUnits.take_all_protocols;
      if (placementId === 'revive_core') return this.adUnits.revive_core;
      if (placementId === 'double_chips') return this.adUnits.double_chips;
      return this.adUnits.expand_grid;
    }
    return '';
  }

  private preloadRewardedAds(): void {
    if (__HEX_ALLOW_ADS__) {
      if (!tt?.createRewardedVideoAd) return;
      for (const unitId of Object.values(this.adUnits)) {
        if (unitId.startsWith('adunit-placeholder-')) continue;
        try {
          const ad = tt.createRewardedVideoAd({ adUnitId: unitId });
          this.adCache.set(unitId, ad);
          void ad.load().catch(() => undefined);
        } catch {
          // Ignore preload error on unsupported runtimes
        }
      }
    }
  }

  private setupShareHandlers(): void {
    try {
      tt?.showShareMenu?.({ withShareTicket: true });
      tt?.onShareAppMessage?.(() => {
        const imageUrl = this.captureShareImage();
        return {
          title: this.lastShareTitle,
          ...(imageUrl ? { imageUrl } : {}),
        };
      });
    } catch {
      // Ignore if share menu API unavailable
    }
  }

  private captureShareImage(): string | undefined {
    try {
      if (!this.canvas.toTempFilePathSync) return undefined;
      const w = this.canvas.width;
      const h = this.canvas.height;
      const cropH = Math.min(h, Math.round((w * 4) / 5));
      const cropY = Math.max(0, Math.round((h - cropH) / 2));
      return this.canvas.toTempFilePathSync({
        x: 0,
        y: cropY,
        width: w,
        height: cropH,
        destWidth: 500,
        destHeight: 400,
        fileType: 'png',
      });
    } catch {
      return undefined;
    }
  }

  private setupLifecycleHandlers(): void {
    tt?.onHide?.(() => {
      this.bgmPausedByLifecycle = true;
      this.syncBgmScheduler();
      void this.audioCtx?.suspend?.();
    });
    tt?.onShow?.(() => {
      this.bgmPausedByLifecycle = false;
      void this.audioCtx?.resume();
      this.syncBgmScheduler();
    });
  }

  private ensureAudioContext(): TtWebAudioContextLike | null {
    try {
      if (!this.audioCtx && tt?.createWebAudioContext) {
        this.audioCtx = tt.createWebAudioContext();
      }
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume();
      }
      return this.audioCtx;
    } catch {
      return null;
    }
  }

  private syncBgmScheduler(): void {
    const shouldPlay =
      !this.bgmPausedByLifecycle &&
      this.bgmMode !== 'off' &&
      !this.audioSettings.muted &&
      this.audioSettings.bgmVolume > 0.01;

    if (!shouldPlay) {
      if (this.bgmTimer !== null) {
        clearInterval(this.bgmTimer);
        this.bgmTimer = null;
      }
      return;
    }

    if (this.bgmTimer === null) {
      this.bgmNextNoteTime = this.audioCtx ? this.audioCtx.currentTime + 0.06 : 0;
      this.bgmTimer = setInterval(() => this.tickBgmScheduler(), 95);
    }
  }

  private tickBgmScheduler(): void {
    if (this.bgmPausedByLifecycle || this.bgmMode === 'off' || this.audioSettings.muted) {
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

  private scheduleBgmStep(
    ctx: TtWebAudioContextLike,
    step: number,
    time: number,
    stepDur: number,
  ): void {
    const masterGain = this.audioSettings.bgmVolume * 0.08;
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
      const gain = ctx.createGain();
      osc.type = mode === 'boss' ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq, time);
      const dur = mode === 'boss' ? stepDur * 1.4 : stepDur * 3.0;
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(masterGain * 0.8, time + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
      // Graceful fallback for Android Douyin hosts without BiquadFilterNode
      if (typeof ctx.createBiquadFilter === 'function') {
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(mode === 'boss' ? 420 : 280, time);
        osc.connect(filter);
        filter.connect(gain);
      } else {
        osc.connect(gain);
      }
      gain.connect(ctx.destination);
      osc.start(time);
      osc.stop(time + dur + 0.02);
    }

    const arpSeq =
      mode === 'boss' ? ARP_SEQ_BOSS : mode === 'combat' ? ARP_SEQ_COMBAT : ARP_SEQ_PREP;
    const arpFreq = arpSeq[stepInBar] ?? 0;
    if (arpFreq > 0 && (mode !== 'title' || step % 4 === 0)) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = mode === 'boss' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(arpFreq, time);
      const dur = mode === 'combat' || mode === 'boss' ? stepDur * 0.85 : stepDur * 1.5;
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(masterGain * 0.42, time + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(time);
      osc.stop(time + dur + 0.02);
    }
  }
}
