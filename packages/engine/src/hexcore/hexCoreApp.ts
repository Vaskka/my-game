import {
  applyGameAction,
  assertValidPlatformAdapter,
  cellIndex,
  COMPILE_ALLOW_ADS,
  computeBoardSynergies,
  createGameState,
  deserializeSaveSlot,
  ENEMY_CATALOG,
  findMergeTargetsOnBoard,
  getCampaignWaves,
  getCell,
  getExpandCellCost,
  getLocalizedAscension,
  getLocalizedEnemy,
  getLocalizedModule,
  getLocalizedProtocol,
  getModuleSellValue,
  getProtocolById,
  getRerollCost,
  isCellExpandable,
  isSupportUnlinked,
  localizeLinkLabel,
  localizeRuntimeText,
  MODULE_CATALOG,
  ORBIT_RADIUS,
  ORTHOGONAL_DIRS,
  previewModuleDrop,
  SAVE_SLOTS,
  serializeSaveSlot,
  SHIELD_RADIUS,
  stepGame,
  SUPPORTED_LOCALES,
  t,
  type BgmMode,
  type Canvas2DContextLike,
  type DropPreview,
  type GameState,
  type GridCell,
  type IPlatformHost,
  type KeyInputEvent,
  type LocaleCode,
  type ModuleKind,
  type ModuleTier,
  type PointerInputEvent,
  type SaveSlotId,
  type Unsubscribe,
  type ViewportInfo,
} from '@my-game/core';
import {
  drawFittedText,
  fillRoundedRect,
  pointInRect,
  strokeRoundedRect,
  syncCanvasResolution,
  traceRoundedRect,
  wrapCanvasText,
  type Rect,
} from '../canvas.js';
import { clamp, easeOutBack, easeOutCubic } from '../easing.js';
import { FixedTimestepLoop } from '../loop.js';
import { drawCanvasButton, drawCanvasPanel } from '../ui.js';
import {
  computeHexCoreLayout,
  getCellRect,
  hitTestGridCell,
  worldToScreen,
  type HexCoreLayout,
} from './layout.js';
import {
  computeMetaModalLayout,
  DEFAULT_USER_PREFS,
  getMetaModalTotalPages,
  renderMetaModal,
  type MetaModalKind,
  type MetaModalState,
  type UserPrefs,
} from './metaModals.js';
import {
  drawAmbientCircuitBg,
  drawCircuitTrace,
  drawCoreGlyph,
  drawDangerVignette,
  drawEnemyGlyph,
  drawGearIcon,
  drawGuideArrow,
  drawLightningBolt,
  drawModuleGlyph,
  drawRestartIcon,
  drawTitleLiveDemo,
} from './shapes.js';

const LEGACY_STORAGE_KEY = 'hex_core_overclock_progress_v1';
const PREFS_STORAGE_KEY = 'hex_core_prefs_v1';
function getSlotStorageKey(slotId: SaveSlotId): string {
  return `hex_core_save_v2_${slotId}`;
}

const COLORS = {
  bg: '#0C142B',
  panel: '#131F3D',
  surface: '#1C2C52',
  border: '#354D7D',
  textPrimary: '#F8FAFC',
  textMuted: '#A5B4D4',
  cyan: '#38BDF8',
  emerald: '#34D399',
  amber: '#F59E0B',
  coral: '#FB7185',
  violet: '#A78BFA',
  gold: '#FACC15',
};

type SelectionState =
  | { readonly type: 'none' }
  | { readonly type: 'shop'; readonly offerId: number }
  | { readonly type: 'cell'; readonly col: number; readonly row: number };

interface DragState {
  readonly source:
    | { readonly type: 'shop'; readonly offerId: number }
    | { readonly type: 'cell'; readonly col: number; readonly row: number };
  readonly startX: number;
  readonly startY: number;
  readonly currentX: number;
  readonly currentY: number;
  readonly active: boolean;
}

export interface HexCoreSnapshot {
  readonly edition: string;
  readonly isAdEnabled: boolean;
  readonly locale: LocaleCode;
  readonly phase: GameState['phase'];
  readonly wave: number;
  readonly credits: number;
  readonly coreHp: number;
  readonly coreMaxHp: number;
  readonly score: number;
  readonly totalKills: number;
  readonly moduleCount: number;
  readonly estimatedDps: number;
  readonly enemiesAlive: number;
  readonly protocolsCount: number;
  readonly viewport: ViewportInfo;
  readonly layoutMode: 'landscape' | 'portrait';
  readonly buttons: {
    readonly titleStart: Rect;
    readonly titleTech: Rect;
    readonly titleCodex: Rect;
    readonly titleAch: Rect;
    readonly titleDaily: Rect;
    readonly titleSettings: Rect;
    readonly settingsBtn: Rect;
    readonly restartBtn: Rect;
    readonly restartConfirmCancel: Rect;
    readonly restartConfirmOk: Rect;
    readonly startWave: Rect;
    readonly reroll: Rect;
    readonly expandContract: Rect;
    readonly sell: Rect;
    readonly speed: Rect;
    readonly shopCards: readonly Rect[];
    readonly draftCards: readonly Rect[];
    readonly draftContract: Rect;
    readonly modalAdDouble: Rect;
    readonly modalPrimary: Rect;
    readonly modalSecondary: Rect;
    readonly modalShare: Rect | null;
    readonly modalFeedback: Rect | null;
  };
  readonly activeSlot: SaveSlotId;
  readonly difficulty: number;
  readonly metaModal: MetaModalState['kind'];
  readonly restartConfirmOpen: boolean;
  readonly matrixRect: Rect;
  readonly cellSize: number;
}

export class HexCoreApp {
  private readonly host: IPlatformHost;
  private readonly loop: FixedTimestepLoop;
  private readonly unsubscribers: Unsubscribe[] = [];
  private state: GameState;
  private viewport: ViewportInfo;
  private layout: HexCoreLayout;
  private selection: SelectionState = { type: 'none' };
  private drag: DragState | null = null;
  private pointerX = -100;
  private pointerY = -100;
  private pointerDown = false;
  private prefs: UserPrefs = DEFAULT_USER_PREFS;
  private showMobileProtocols = false;
  private activeSlot: SaveSlotId = 'slot-1';
  private savedActiveRun: GameState | null = null;
  private metaModal: MetaModalState = { kind: 'none', codexTab: 'modules', page: 0 };
  private showRestartConfirm = false;
  private modalAnimMs = 260;
  private draftAnimMs = 300;
  private endModalAnimMs = 550;
  private copiedToastMs = 0;
  private completedRunsInSession = 0;
  private onboardingTracked = false;
  private lastPhase: GameState['phase'] = 'title';
  private lastSavedSignature = '';

  constructor(
    host: IPlatformHost,
    opts?: { readonly seed?: number; readonly startInTitle?: boolean; readonly initialLocale?: LocaleCode },
  ) {
    assertValidPlatformAdapter(host);
    this.host = host;
    if (opts?.initialLocale && SUPPORTED_LOCALES.includes(opts.initialLocale)) {
      this.prefs = { ...DEFAULT_USER_PREFS, locale: opts.initialLocale };
    }
    this.state = createGameState({
      ...(opts?.seed !== undefined ? { seed: opts.seed } : {}),
      edition: host.edition,
      startInTitle: opts?.startInTitle ?? true,
    });
    this.viewport = host.getViewport();
    this.layout = computeHexCoreLayout(this.viewport);

    this.loop = new FixedTimestepLoop(host, {
      fixedStepMs: 1000 / 60,
      onUpdate: (dtMs) => this.update(dtMs),
      onRender: () => this.render(),
    });
  }

  public start(): void {
    this.unsubscribers.push(
      this.host.onPointer((e) => this.handlePointer(e)),
      this.host.onKey((e) => this.handleKey(e)),
      this.host.onResize((vp) => {
        this.viewport = vp;
        this.layout = computeHexCoreLayout(vp);
      }),
    );

    void this.loadProgress();
    void this.loadPrefs();
    this.syncBgmMode();
    this.host.trackEvent?.('title_view', { edition: this.host.edition });
    this.render();
    this.loop.start();
  }

  public destroy(): void {
    this.host.setBgmMode?.('off');
    this.loop.stop();
    while (this.unsubscribers.length > 0) {
      this.unsubscribers.pop()?.();
    }
  }

  public setLocale(locale: LocaleCode): void {
    if (!SUPPORTED_LOCALES.includes(locale)) return;
    this.updatePrefs({ locale });
    this.render();
  }

  public getLocale(): LocaleCode {
    return this.prefs.locale;
  }

  public debugPreviewEndScreen(victory: boolean): void {
    const sampleGrid = this.state.grid.map((c) => {
      if (c.col === 2 && c.row === 1 && c.module) {
        return { ...c, module: { ...c.module, tier: 4 as ModuleTier, totalDamageDealt: 18420 } };
      }
      if (c.col === 1 && c.row === 1) {
        return {
          ...c,
          unlocked: true,
          module: {
            id: 901,
            kind: 'prism' as ModuleKind,
            tier: 3 as ModuleTier,
            col: 1,
            row: 1,
            cooldownMs: 0,
            aimAngle: 0,
            chargeCount: 0,
            bonusDamagePct: 0,
            lastFiredMs: 0,
            mergeFlashMs: 0,
            totalDamageDealt: 0,
          },
        };
      }
      if (c.col === 3 && c.row === 1) {
        return {
          ...c,
          unlocked: true,
          module: {
            id: 902,
            kind: 'pulse' as ModuleKind,
            tier: 3 as ModuleTier,
            col: 3,
            row: 1,
            cooldownMs: 0,
            aimAngle: 0,
            chargeCount: 0,
            bonusDamagePct: 0,
            lastFiredMs: 0,
            mergeFlashMs: 0,
            totalDamageDealt: 11260,
          },
        };
      }
      if (c.col === 2 && c.row === 3) {
        return {
          ...c,
          unlocked: true,
          module: {
            id: 903,
            kind: 'siphon' as ModuleKind,
            tier: 2 as ModuleTier,
            col: 2,
            row: 3,
            cooldownMs: 0,
            aimAngle: 0,
            chargeCount: 0,
            bonusDamagePct: 0,
            lastFiredMs: 0,
            mergeFlashMs: 0,
            totalDamageDealt: 7850,
          },
        };
      }
      if (c.col === 1 && c.row === 2) {
        return {
          ...c,
          unlocked: true,
          module: {
            id: 904,
            kind: 'arc' as ModuleKind,
            tier: 2 as ModuleTier,
            col: 1,
            row: 2,
            cooldownMs: 0,
            aimAngle: 0,
            chargeCount: 0,
            bonusDamagePct: 0,
            lastFiredMs: 0,
            mergeFlashMs: 0,
            totalDamageDealt: 4920,
          },
        };
      }
      return c;
    });
    const campaignMax = getCampaignWaves(this.state.edition);
    this.metaModal = { ...this.metaModal, kind: 'none' };
    this.state = {
      ...this.state,
      phase: victory ? 'victory' : 'gameover',
      wave: victory ? campaignMax : Math.min(8, campaignMax),
      score: victory ? 28640 : 11420,
      totalKills: victory ? 312 : 148,
      totalDamage: 42450,
      chipsEarned: victory ? 145 : 64,
      adChipsDoubled: false,
      maxMergeTierReached: 4,
      breakerUsed: !victory,
      grid: sampleGrid,
    };
    this.endModalAnimMs = 550;
    this.syncBgmMode();
    this.render();
  }

  public getSnapshot(): HexCoreSnapshot {
    const synergies = computeBoardSynergies(this.state);
    const moduleCount = this.state.grid.filter((c) => c.module !== null).length;
    const protocolsCount = Object.values(this.state.activeProtocols).reduce((a, b) => a + b, 0);

    return {
      edition: this.host.edition,
      isAdEnabled: this.host.isAdEnabled,
      locale: this.prefs.locale,
      phase: this.state.phase,
      wave: this.state.wave,
      credits: this.state.credits,
      coreHp: this.state.coreHp,
      coreMaxHp: this.state.coreMaxHp,
      score: this.state.score,
      totalKills: this.state.totalKills,
      moduleCount,
      estimatedDps: synergies.totalEstimatedDps,
      enemiesAlive: this.state.enemies.length,
      protocolsCount,
      viewport: this.viewport,
      layoutMode: this.layout.mode,
      buttons: {
        titleStart: this.layout.titleStartBtn,
        titleTech: this.layout.titleTechBtn,
        titleCodex: this.layout.titleCodexBtn,
        titleAch: this.layout.titleAchBtn,
        titleDaily: this.getActiveTitleDailyRect(),
        titleSettings: this.layout.titleSettingsBtn,
        settingsBtn: this.layout.muteBtn,
        restartBtn: this.layout.restartBtn,
        restartConfirmCancel: this.layout.restartConfirmCancelBtn,
        restartConfirmOk: this.layout.restartConfirmOkBtn,
        startWave: this.layout.startWaveBtn,
        reroll: this.layout.rerollBtn,
        expandContract: this.layout.expandContractBtn,
        sell: this.layout.sellBtn,
        speed: this.layout.speedBtn,
        shopCards: this.layout.shopCards,
        draftCards: this.layout.draftCardRects,
        draftContract: this.layout.draftContractBtn,
        modalAdDouble: this.layout.modalAdDoubleBtn,
        modalPrimary: this.layout.modalPrimaryBtn,
        modalSecondary: this.getEndBottomRects().hubRect,
        modalShare: this.getEndBottomRects().shareRect,
        modalFeedback: this.getEndBottomRects().feedbackRect,
      },
      activeSlot: this.activeSlot,
      difficulty: this.state.difficulty,
      metaModal: this.metaModal.kind,
      restartConfirmOpen: this.showRestartConfirm,
      matrixRect: this.layout.matrixRect,
      cellSize: this.layout.cellSize,
    };
  }

  private getActiveTitleDailyRect(): Rect {
    if (this.savedActiveRun !== null) {
      return this.layout.titleDailyBtn;
    }
    return {
      x: this.layout.titleContinueBtn.x,
      y: this.layout.titleDailyBtn.y,
      width: this.layout.titleStartBtn.width,
      height: this.layout.titleDailyBtn.height,
    };
  }

  private getTodayDateKey(): string {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  private async loadProgress(slotId: SaveSlotId = this.activeSlot): Promise<void> {
    this.activeSlot = slotId;
    let raw = await this.host.storageGet(getSlotStorageKey(slotId));
    if (!raw && slotId === 'slot-1') {
      raw = await this.host.storageGet(LEGACY_STORAGE_KEY);
    }
    const payload = deserializeSaveSlot(raw, slotId);
    this.savedActiveRun = payload.activeRun;
    this.state = {
      ...this.state,
      progress: payload.progress,
      difficulty: Math.min(this.state.difficulty, payload.progress.maxAscensionUnlocked),
    };
    this.lastSavedSignature = '';
  }

  private maybePersistProgress(): void {
    const p = this.state.progress;
    const isSavableRun = this.state.phase === 'prep' || this.state.phase === 'draft';
    const sig = `${this.activeSlot}|${this.state.phase}|${this.state.wave}|${this.state.credits}|${p.totalChips}|${p.bestScore}|${p.achievements.length}|${Object.values(p.techLevels).join(',')}`;
    if (sig === this.lastSavedSignature) return;
    this.lastSavedSignature = sig;
    if (isSavableRun) {
      this.savedActiveRun = this.state;
    } else if (this.state.phase === 'victory' || this.state.phase === 'gameover') {
      this.savedActiveRun = null;
    }
    const encoded = serializeSaveSlot(
      this.activeSlot,
      p,
      this.savedActiveRun,
      new Date().toISOString(),
    );
    void this.host.storageSet(getSlotStorageKey(this.activeSlot), encoded);
  }

  private async loadPrefs(): Promise<void> {
    const raw = await this.host.storageGet(PREFS_STORAGE_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as Partial<UserPrefs>;
        const rawLocale = parsed.locale;
        const locale: LocaleCode =
          rawLocale && SUPPORTED_LOCALES.includes(rawLocale) ? rawLocale : DEFAULT_USER_PREFS.locale;
        this.prefs = {
          muted: Boolean(parsed.muted ?? DEFAULT_USER_PREFS.muted),
          sfxVolume: clamp(Number(parsed.sfxVolume ?? DEFAULT_USER_PREFS.sfxVolume), 0, 1),
          bgmVolume: clamp(Number(parsed.bgmVolume ?? DEFAULT_USER_PREFS.bgmVolume), 0, 1),
          shakeScale: clamp(Number(parsed.shakeScale ?? DEFAULT_USER_PREFS.shakeScale), 0, 1),
          locale,
        };
      } catch {
        this.prefs = DEFAULT_USER_PREFS;
      }
    }
    this.host.setAudioSettings?.({
      muted: this.prefs.muted,
      sfxVolume: this.prefs.sfxVolume,
      bgmVolume: this.prefs.bgmVolume,
    });
  }

  private updatePrefs(patch: Partial<UserPrefs>): void {
    this.prefs = { ...this.prefs, ...patch };
    this.host.setAudioSettings?.({
      muted: this.prefs.muted,
      sfxVolume: this.prefs.sfxVolume,
      bgmVolume: this.prefs.bgmVolume,
    });
    void this.host.storageSet(PREFS_STORAGE_KEY, JSON.stringify(this.prefs));
  }

  private openMetaModal(kind: MetaModalKind): void {
    this.metaModal = { kind, codexTab: 'modules', page: 0 };
    this.modalAnimMs = 0;
  }

  private syncBgmMode(): void {
    let mode: BgmMode = 'off';
    if (this.state.phase === 'title') {
      mode = 'title';
    } else if (this.state.phase === 'prep' || this.state.phase === 'draft') {
      mode = 'prep';
    } else if (this.state.phase === 'combat') {
      const hasBoss = this.state.enemies.some((e) => e.isBoss) || this.state.wave % 4 === 0;
      mode = hasBoss ? 'boss' : 'combat';
    } else {
      mode = 'title';
    }
    this.host.setBgmMode?.(mode);
  }

  private getEndBottomRects(): {
    readonly hubRect: Rect;
    readonly shareRect: Rect | null;
    readonly feedbackRect: Rect | null;
  } {
    if (this.host.openFeedbackPage) {
      return {
        hubRect: this.layout.modalWebHubBtn,
        shareRect: this.layout.modalWebShareBtn,
        feedbackRect: this.layout.modalWebFeedbackBtn,
      };
    }
    if (this.host.shareGame) {
      return {
        hubRect: this.layout.modalSecondaryBtn,
        shareRect: this.layout.modalShareBtn,
        feedbackRect: null,
      };
    }
    return {
      hubRect: {
        x: this.layout.modalPrimaryBtn.x,
        y: this.layout.modalSecondaryBtn.y,
        width: this.layout.modalPrimaryBtn.width,
        height: this.layout.modalSecondaryBtn.height,
      },
      shareRect: null,
      feedbackRect: null,
    };
  }

  private hasDoubleChipsAdOffer(): boolean {
    return (
      COMPILE_ALLOW_ADS &&
      this.state.isAdEnabled &&
      !this.state.adChipsDoubled &&
      this.state.chipsEarned > 0 &&
      Boolean(this.host.showRewardedAd)
    );
  }

  private buildRunShareSummary(): {
    readonly title: string;
    readonly summaryText: string;
    readonly query: string;
  } {
    const loc = this.prefs.locale;
    let topKind: ModuleKind = 'laser';
    let topTier: ModuleTier = 1;
    let topDmg = -1;
    for (const c of this.state.grid) {
      if (c.module && c.module.totalDamageDealt > topDmg) {
        topDmg = c.module.totalDamageDealt;
        topKind = c.module.kind;
        topTier = c.module.tier;
      }
    }
    const mvpMod = getLocalizedModule(topKind, loc);
    const mvpLabel = `${mvpMod.shortName} L${topTier}`;
    const isWin = this.state.phase === 'victory';
    const resTag =
      loc === 'en'
        ? isWin
          ? 'CLEAR'
          : 'FALL'
        : loc === 'ja'
          ? isWin
            ? 'クリア'
            : '防衛失敗'
          : loc === 'ko'
            ? isWin
              ? '클리어'
              : '방어실패'
            : loc === 'zh-TW'
              ? isWin
                ? '通關'
                : '惜敗'
              : isWin
                ? '通关'
                : '惜败';
    const peakDps = Math.max(
      this.state.peakEstimatedDps,
      computeBoardSynergies(this.state).totalEstimatedDps,
    );
    const summaryText = t(loc, 'shareSummaryTemplate', {
      w: this.state.wave,
      res: resTag,
      score: this.state.score,
      dps: peakDps,
      mvp: mvpLabel,
      seed: this.state.seed,
    });
    return {
      title: summaryText,
      summaryText,
      query: `seed=${this.state.seed}&wave=${this.state.wave}`,
    };
  }

  private triggerShareOrCopySummary(): void {
    const payload = this.buildRunShareSummary();
    this.host.playAudio('click', { pitch: 1.18 });
    this.host.shareGame?.(payload);
    if (this.host.supportsSaveSlots !== false) {
      this.copiedToastMs = 2200;
    }
  }

  private triggerFeedbackLink(): void {
    const payload = this.buildRunShareSummary();
    this.host.playAudio('click', { pitch: 1.12 });
    this.host.openFeedbackPage?.(payload.summaryText);
  }

  private dispatch(action: Parameters<typeof applyGameAction>[1]): void {
    const prevOnboarding = this.state.onboardingStep;
    this.state = applyGameAction(this.state, action);
    if (action.type === 'START_RUN') {
      this.copiedToastMs = 0;
      this.onboardingTracked = this.state.onboardingStep >= 3;
      this.host.trackEvent?.('run_start', {
        difficulty: this.state.difficulty,
        daily: this.state.isDailyChallenge,
        isReplay: this.completedRunsInSession > 0,
      });
    } else if (!this.onboardingTracked && prevOnboarding < 3 && this.state.onboardingStep >= 3) {
      this.onboardingTracked = true;
      this.host.trackEvent?.('onboarding_complete', {
        skipped: action.type === 'SKIP_ONBOARDING',
      });
    }
    this.drainAudio();
    this.drainAchievements();
    this.maybePersistProgress();
    this.syncBgmMode();
  }

  private drainAchievements(): void {
    if (this.state.newlyUnlockedAchievements.length === 0) return;
    for (const id of this.state.newlyUnlockedAchievements) {
      void this.host.unlockAchievement(id);
    }
    this.state = applyGameAction(this.state, { type: 'DRAIN_ACHIEVEMENTS' });
  }

  private drainAudio(): void {
    if (this.state.audioQueue.length === 0) return;
    if (!this.prefs.muted && this.prefs.sfxVolume > 0.01) {
      // Limit simultaneous cues per frame so intense combat sounds clean
      const batch = this.state.audioQueue.slice(0, 3);
      for (const cue of batch) {
        this.host.playAudio(cue.id, {
          ...(cue.volume !== undefined ? { volume: cue.volume } : {}),
          ...(cue.pitch !== undefined ? { pitch: cue.pitch } : {}),
        });
      }
    }
    this.state = applyGameAction(this.state, { type: 'DRAIN_AUDIO' });
  }

  private update(dtMs: number): void {
    if (this.copiedToastMs > 0) {
      this.copiedToastMs = Math.max(0, this.copiedToastMs - dtMs);
    }
    // Advance modal / overlay entrance animations smoothly even when paused
    if (this.metaModal.kind !== 'none' && this.modalAnimMs < 260) {
      this.modalAnimMs = Math.min(260, this.modalAnimMs + dtMs);
    }
    if (this.state.phase === 'draft' && this.draftAnimMs < 320) {
      this.draftAnimMs = Math.min(320, this.draftAnimMs + dtMs);
    }
    if ((this.state.phase === 'victory' || this.state.phase === 'gameover') && this.endModalAnimMs < 580) {
      this.endModalAnimMs = Math.min(580, this.endModalAnimMs + dtMs);
    }

    // Pause combat cleanly while Settings modal OR Restart Confirmation modal is open!
    if (this.showRestartConfirm || (this.metaModal.kind === 'settings' && this.state.phase === 'combat')) {
      return;
    }

    const prevOnboarding = this.state.onboardingStep;
    const prevWave = this.state.wave;
    this.state = stepGame(this.state, dtMs);
    if (!this.onboardingTracked && prevOnboarding < 3 && this.state.onboardingStep >= 3) {
      this.onboardingTracked = true;
      this.host.trackEvent?.('onboarding_complete', { skipped: false });
    }
    if (this.state.phase !== this.lastPhase) {
      const exitedPhase = this.lastPhase;
      this.lastPhase = this.state.phase;
      if (exitedPhase === 'combat' && (this.state.phase === 'draft' || this.state.phase === 'victory')) {
        this.host.trackEvent?.('wave_clear', {
          wave: prevWave,
          score: this.state.score,
          coreHp: this.state.coreHp,
        });
      }
      if (this.state.phase === 'draft') this.draftAnimMs = 0;
      if (this.state.phase === 'victory' || this.state.phase === 'gameover') {
        this.endModalAnimMs = 0;
        this.copiedToastMs = 0;
        this.completedRunsInSession += 1;
        this.host.trackEvent?.('run_end', {
          result: this.state.phase,
          wave: this.state.wave,
          score: this.state.score,
          kills: this.state.totalKills,
          chips: this.state.chipsEarned,
          difficulty: this.state.difficulty,
        });
      }
      this.syncBgmMode();
    }
    this.drainAudio();
    this.drainAchievements();
    this.maybePersistProgress();
  }

  private handleKey(event: KeyInputEvent): void {
    if (event.type !== 'down') return;

    if (event.code === 'Escape') {
      if (this.showRestartConfirm) {
        this.showRestartConfirm = false;
        return;
      }
      if (this.metaModal.kind !== 'none') {
        this.metaModal = { ...this.metaModal, kind: 'none' };
        return;
      }
      this.selection = { type: 'none' };
      this.drag = null;
      this.showMobileProtocols = false;
      return;
    }

    if (this.showRestartConfirm || this.metaModal.kind !== 'none') {
      return;
    }

    if (event.code === 'KeyM') {
      this.updatePrefs({ muted: !this.prefs.muted });
      return;
    }

    if (event.code === 'KeyX') {
      this.dispatch({ type: 'SET_SPEED', speed: this.state.speedMultiplier === 1 ? 2 : 1 });
      return;
    }

    if (this.state.phase === 'title') {
      if (event.code === 'Space' || event.code === 'Enter') {
        this.dispatch({ type: 'START_RUN' });
      }
      return;
    }

    if (this.state.phase === 'prep') {
      if (event.code === 'Space') {
        this.selection = { type: 'none' };
        this.drag = null;
        this.dispatch({ type: 'START_WAVE' });
      } else if (event.code === 'KeyF') {
        this.dispatch({ type: 'REROLL_SHOP' });
      } else if (event.code === 'KeyE') {
        this.triggerExpandAction();
      } else if (event.code === 'Digit1' || event.code === 'Digit2' || event.code === 'Digit3') {
        const idx = Number(event.code.slice(-1)) - 1;
        const offer = this.state.shop[idx];
        if (offer && !offer.purchased) {
          this.selection = { type: 'shop', offerId: offer.offerId };
        }
      }
      return;
    }

    if (this.state.phase === 'draft') {
      if (event.code === 'Digit1' || event.code === 'Digit2' || event.code === 'Digit3') {
        const idx = Number(event.code.slice(-1)) - 1;
        const pid = this.state.draftChoices[idx];
        if (pid) {
          this.dispatch({ type: 'PICK_PROTOCOL', protocolId: pid });
        }
      }
      return;
    }

    if (this.state.phase === 'victory' || this.state.phase === 'gameover') {
      if (event.code === 'Space' || event.code === 'Enter') {
        this.dispatch({ type: 'START_RUN' });
      }
    }
  }

  private triggerExpandAction(): void {
    if (COMPILE_ALLOW_ADS && this.state.isAdEnabled && this.host.showRewardedAd) {
      void this.host.showRewardedAd('expand_grid').then((res) => {
        if (res.completed) {
          this.dispatch({ type: 'WECHAT_AD_EXPAND' });
        }
      });
    } else {
      this.dispatch({ type: 'HIGH_VOLTAGE_EXPAND' });
    }
  }

  private triggerTakeAllProtocols(): void {
    if (COMPILE_ALLOW_ADS && this.state.isAdEnabled && this.host.showRewardedAd) {
      void this.host.showRewardedAd('take_all_protocols').then((res) => {
        if (res.completed) {
          this.dispatch({ type: 'WECHAT_AD_TAKE_ALL_PROTOCOLS' });
        }
      });
    } else {
      this.dispatch({ type: 'OVERLOAD_TAKE_ALL_PROTOCOLS' });
    }
  }

  private handlePointer(event: PointerInputEvent): void {
    this.pointerX = event.x;
    this.pointerY = event.y;

    if (event.type === 'cancel') {
      this.pointerDown = false;
      this.drag = null;
      return;
    }

    if (event.type === 'move') {
      if (this.drag) {
        const dist = Math.hypot(event.x - this.drag.startX, event.y - this.drag.startY);
        this.drag = {
          ...this.drag,
          currentX: event.x,
          currentY: event.y,
          active: this.drag.active || dist > 10,
        };
      }
      return;
    }

    if (event.type === 'down') {
      this.pointerDown = true;
      this.handlePointerDown(event.x, event.y);
      return;
    }

    if (event.type === 'up') {
      this.pointerDown = false;
      this.handlePointerUp(event.x, event.y);
    }
  }

  private handlePointerDown(x: number, y: number): void {
    // -1. Restart Confirmation Modal (blocks all clicks underneath & pauses gameplay)
    if (this.showRestartConfirm) {
      if (pointInRect(x, y, this.layout.restartConfirmOkBtn)) {
        this.showRestartConfirm = false;
        this.selection = { type: 'none' };
        this.drag = null;
        this.showMobileProtocols = false;
        this.dispatch({ type: 'START_RUN', difficulty: this.state.difficulty });
        return;
      }
      if (
        pointInRect(x, y, this.layout.restartConfirmCancelBtn) ||
        !pointInRect(x, y, this.layout.restartConfirmPanel)
      ) {
        this.showRestartConfirm = false;
        this.host.playAudio('click', { pitch: 1.05 });
      }
      return;
    }

    // 0. Meta Modal (Tech Tree / Codex / Achievements / Settings)
    if (this.metaModal.kind !== 'none') {
      const targets = computeMetaModalLayout(this.viewport, this.metaModal);
      if (pointInRect(x, y, targets.closeBtn) || !pointInRect(x, y, targets.panelRect)) {
        this.metaModal = { ...this.metaModal, kind: 'none' };
        return;
      }
      if (this.metaModal.kind === 'settings') {
        if (targets.settingsMuteBtn && pointInRect(x, y, targets.settingsMuteBtn)) {
          this.updatePrefs({ muted: !this.prefs.muted });
          if (!this.prefs.muted) this.host.playAudio('click', { pitch: 1.1 });
          return;
        }
        for (const b of targets.settingsBgmBtns) {
          if (pointInRect(x, y, b.rect)) {
            this.updatePrefs({ bgmVolume: b.value, muted: b.value > 0 ? false : this.prefs.muted });
            this.host.playAudio('click', { pitch: 0.95 + b.value * 0.3 });
            return;
          }
        }
        for (const b of targets.settingsSfxBtns) {
          if (pointInRect(x, y, b.rect)) {
            this.updatePrefs({ sfxVolume: b.value, muted: b.value > 0 ? false : this.prefs.muted });
            if (b.value > 0) this.host.playAudio('merge', { pitch: 1.0, volume: 0.35 });
            return;
          }
        }
        for (const b of targets.settingsShakeBtns) {
          if (pointInRect(x, y, b.rect)) {
            this.updatePrefs({ shakeScale: b.value });
            this.host.playAudio('click', { pitch: 1.05 });
            return;
          }
        }
        for (const b of targets.settingsLangBtns) {
          if (pointInRect(x, y, b.rect)) {
            this.updatePrefs({ locale: b.locale });
            this.host.playAudio('click', { pitch: 1.15 });
            return;
          }
        }
        return;
      }
      if (this.metaModal.kind === 'tech') {
        for (const btn of targets.techBuyBtns) {
          if (pointInRect(x, y, btn.rect)) {
            this.dispatch({ type: 'BUY_TECH_NODE', branch: btn.branch });
            return;
          }
        }
      }
      if (this.metaModal.kind === 'codex') {
        for (const tb of targets.codexTabBtns) {
          if (pointInRect(x, y, tb.rect)) {
            this.metaModal = { ...this.metaModal, codexTab: tb.tab, page: 0 };
            return;
          }
        }
      }
      const totalPages = getMetaModalTotalPages(this.viewport, this.metaModal);
      if (targets.prevPageBtn && pointInRect(x, y, targets.prevPageBtn) && this.metaModal.page > 0) {
        this.metaModal = { ...this.metaModal, page: this.metaModal.page - 1 };
        return;
      }
      if (
        targets.nextPageBtn &&
        pointInRect(x, y, targets.nextPageBtn) &&
        this.metaModal.page < totalPages - 1
      ) {
        this.metaModal = { ...this.metaModal, page: this.metaModal.page + 1 };
      }
      return;
    }

    // 1. Title screen (Progressive Disclosure: only react to visible buttons!)
    if (this.state.phase === 'title') {
      const isDemo = this.state.edition === 'steam_demo';
      const isVeteran =
        this.state.progress.runsCompleted > 0 ||
        this.state.progress.bestWave >= 4 ||
        this.state.progress.totalChips > 0 ||
        this.savedActiveRun !== null;
      const showSlots = isVeteran && this.host.supportsSaveSlots !== false && !this.host.isAdEnabled;
      const showAsc = !isDemo && this.state.progress.maxAscensionUnlocked > 0;

      if (showSlots) {
        for (let i = 0; i < this.layout.titleSlotBtns.length; i += 1) {
          const slotRect = this.layout.titleSlotBtns[i]!;
          if (pointInRect(x, y, slotRect)) {
            const nextSlot = SAVE_SLOTS[i]!;
            if (nextSlot !== this.activeSlot) {
              void this.loadProgress(nextSlot);
            }
            return;
          }
        }
      }
      if (showAsc && pointInRect(x, y, this.layout.titleAscPrevBtn)) {
        this.dispatch({ type: 'SET_DIFFICULTY', difficulty: Math.max(0, this.state.difficulty - 1) });
        return;
      }
      if (showAsc && pointInRect(x, y, this.layout.titleAscNextBtn)) {
        this.dispatch({ type: 'SET_DIFFICULTY', difficulty: this.state.difficulty + 1 });
        return;
      }
      if (pointInRect(x, y, this.layout.titleStartBtn)) {
        this.dispatch({ type: 'START_RUN', difficulty: this.state.difficulty });
        return;
      }
      if (this.savedActiveRun && pointInRect(x, y, this.layout.titleContinueBtn)) {
        this.state = {
          ...this.savedActiveRun,
          progress: this.state.progress,
        };
        return;
      }
      if (isVeteran && pointInRect(x, y, this.getActiveTitleDailyRect())) {
        this.dispatch({
          type: 'START_RUN',
          difficulty: 0,
          isDailyChallenge: true,
          dailyDateKey: this.getTodayDateKey(),
        });
        return;
      }
      if (pointInRect(x, y, this.layout.titleTechBtn)) {
        this.openMetaModal('tech');
        return;
      }
      if (pointInRect(x, y, this.layout.titleCodexBtn)) {
        this.openMetaModal('codex');
        return;
      }
      if (pointInRect(x, y, this.layout.titleAchBtn)) {
        this.openMetaModal('achievements');
        return;
      }
      if (pointInRect(x, y, this.layout.titleSettingsBtn)) {
        this.openMetaModal('settings');
      }
      return;
    }

    // 2. Top bar utility buttons (available in prep/combat/draft)
    if (pointInRect(x, y, this.layout.speedBtn)) {
      this.dispatch({ type: 'SET_SPEED', speed: this.state.speedMultiplier === 1 ? 2 : 1 });
      return;
    }
    if (pointInRect(x, y, this.layout.muteBtn)) {
      this.openMetaModal('settings');
      return;
    }
    if (pointInRect(x, y, this.layout.restartBtn)) {
      this.showRestartConfirm = true;
      this.host.playAudio('click', { pitch: 0.9 });
      return;
    }

    // 3. Draft phase modal
    if (this.state.phase === 'draft') {
      for (let i = 0; i < this.layout.draftCardRects.length; i += 1) {
        const rect = this.layout.draftCardRects[i]!;
        const pid = this.state.draftChoices[i];
        if (pid && pointInRect(x, y, rect)) {
          this.dispatch({ type: 'PICK_PROTOCOL', protocolId: pid });
          return;
        }
      }
      if (pointInRect(x, y, this.layout.draftContractBtn)) {
        this.triggerTakeAllProtocols();
      }
      return;
    }

    // 4. Victory / GameOver modal
    if (this.state.phase === 'victory' || this.state.phase === 'gameover') {
      if (
        COMPILE_ALLOW_ADS &&
        this.hasDoubleChipsAdOffer() &&
        this.host.showRewardedAd &&
        pointInRect(x, y, this.layout.modalAdDoubleBtn)
      ) {
        void this.host.showRewardedAd('double_chips').then((res) => {
          if (res.completed) {
            this.dispatch({ type: 'WECHAT_AD_DOUBLE_CHIPS' });
          }
        });
        return;
      }

      if (this.state.phase === 'victory' && pointInRect(x, y, this.layout.modalPrimaryBtn)) {
        if (this.state.edition === 'steam_demo') {
          this.host.playAudio('merge', { pitch: 1.2 });
          this.host.openWishlistPage?.();
        } else {
          this.dispatch({ type: 'CONTINUE_ENDLESS' });
        }
        return;
      }

      if (this.state.phase === 'gameover' && pointInRect(x, y, this.layout.modalPrimaryBtn)) {
        if (
          COMPILE_ALLOW_ADS &&
          this.state.isAdEnabled &&
          !this.state.wechatReviveUsed &&
          this.host.showRewardedAd
        ) {
          void this.host.showRewardedAd('revive_core').then((res) => {
            if (res.completed) this.dispatch({ type: 'WECHAT_AD_REVIVE' });
          });
          return;
        }
        this.dispatch({ type: 'START_RUN', difficulty: this.state.difficulty });
        return;
      }

      const bottomRects = this.getEndBottomRects();
      if (pointInRect(x, y, bottomRects.hubRect)) {
        this.dispatch({ type: 'RETURN_TO_TITLE' });
        return;
      }
      if (bottomRects.shareRect && pointInRect(x, y, bottomRects.shareRect)) {
        this.triggerShareOrCopySummary();
        return;
      }
      if (bottomRects.feedbackRect && pointInRect(x, y, bottomRects.feedbackRect)) {
        this.triggerFeedbackLink();
        return;
      }
      return;
    }

    // Mobile protocol overlay toggle
    if (this.layout.protocolToggleBtn && pointInRect(x, y, this.layout.protocolToggleBtn)) {
      this.showMobileProtocols = !this.showMobileProtocols;
      return;
    }
    if (this.showMobileProtocols) {
      this.showMobileProtocols = false;
      return;
    }

    // 5. Prep phase actions & drag initiation
    if (this.state.phase === 'prep') {
      const skipRect = this.getOnboardingSkipRect();
      if (skipRect && pointInRect(x, y, skipRect)) {
        this.dispatch({ type: 'SKIP_ONBOARDING' });
        return;
      }
      if (pointInRect(x, y, this.layout.startWaveBtn)) {
        this.selection = { type: 'none' };
        this.drag = null;
        this.dispatch({ type: 'START_WAVE' });
        return;
      }
      if (pointInRect(x, y, this.layout.rerollBtn)) {
        this.dispatch({ type: 'REROLL_SHOP' });
        return;
      }
      if (pointInRect(x, y, this.layout.expandContractBtn)) {
        this.triggerExpandAction();
        return;
      }
      if (pointInRect(x, y, this.layout.sellBtn) && this.selection.type === 'cell') {
        this.dispatch({ type: 'SELL_MODULE', col: this.selection.col, row: this.selection.row });
        this.selection = { type: 'none' };
        return;
      }

      // Check shop lock buttons first (hidden during onboarding), then shop cards
      const isGuiding = this.state.onboardingStep < 3;
      for (let i = 0; i < this.layout.shopCards.length; i += 1) {
        const offer = this.state.shop[i];
        const lockRect = this.layout.shopLockBtns[i]!;
        const cardRect = this.layout.shopCards[i]!;
        if (!offer || offer.purchased) continue;

        const lockHitRect: Rect = {
          x: lockRect.x - 6,
          y: lockRect.y - 6,
          width: lockRect.width + 12,
          height: lockRect.height + 12,
        };
        if (!isGuiding && pointInRect(x, y, lockHitRect)) {
          this.dispatch({ type: 'TOGGLE_LOCK_OFFER', offerId: offer.offerId });
          return;
        }
        if (pointInRect(x, y, cardRect)) {
          this.drag = {
            source: { type: 'shop', offerId: offer.offerId },
            startX: x,
            startY: y,
            currentX: x,
            currentY: y,
            active: false,
          };
          return;
        }
      }

      // Check grid cell press (either start drag on occupied cell, or handle click on up)
      const hitCell = hitTestGridCell(this.layout, x, y);
      if (hitCell) {
        const cell = getCell(this.state.grid, hitCell.col, hitCell.row);
        if (cell?.module && this.selection.type === 'none') {
          this.drag = {
            source: { type: 'cell', col: hitCell.col, row: hitCell.row },
            startX: x,
            startY: y,
            currentX: x,
            currentY: y,
            active: false,
          };
          return;
        }
        this.handleGridCellClick(hitCell.col, hitCell.row);
      } else {
        this.selection = { type: 'none' };
      }
    } else if (this.state.phase === 'combat') {
      // Allow locking/unlocking shop items even while enemies are attacking!
      for (let i = 0; i < this.layout.shopCards.length; i += 1) {
        const offer = this.state.shop[i];
        const lockRect = this.layout.shopLockBtns[i]!;
        const cardRect = this.layout.shopCards[i]!;
        if (!offer || offer.purchased) continue;
        if (pointInRect(x, y, lockRect) || pointInRect(x, y, cardRect)) {
          this.dispatch({ type: 'TOGGLE_LOCK_OFFER', offerId: offer.offerId });
          return;
        }
      }
    }
  }

  private handlePointerUp(x: number, y: number): void {
    const activeDrag = this.drag;
    this.drag = null;

    if (!activeDrag || this.state.phase !== 'prep') {
      return;
    }

    if (!activeDrag.active) {
      // Treat as a crisp tap/click!
      if (activeDrag.source.type === 'shop') {
        const id = activeDrag.source.offerId;
        this.selection =
          this.selection.type === 'shop' && this.selection.offerId === id
            ? { type: 'none' }
            : { type: 'shop', offerId: id };
      } else {
        this.handleGridCellClick(activeDrag.source.col, activeDrag.source.row);
      }
      return;
    }

    // Completed a drag!
    if (activeDrag.source.type === 'cell' && pointInRect(x, y, this.layout.sellBtn)) {
      this.dispatch({
        type: 'SELL_MODULE',
        col: activeDrag.source.col,
        row: activeDrag.source.row,
      });
      this.selection = { type: 'none' };
      return;
    }

    const target = hitTestGridCell(this.layout, x, y);
    if (!target) {
      return;
    }

    if (activeDrag.source.type === 'shop') {
      this.dispatch({
        type: 'BUY_AND_PLACE',
        offerId: activeDrag.source.offerId,
        col: target.col,
        row: target.row,
      });
      this.selection = { type: 'none' };
    } else {
      this.dispatch({
        type: 'MOVE_OR_MERGE',
        fromCol: activeDrag.source.col,
        fromRow: activeDrag.source.row,
        toCol: target.col,
        toRow: target.row,
      });
      this.selection = { type: 'cell', col: target.col, row: target.row };
    }
  }

  private handleGridCellClick(col: number, row: number): void {
    const cell = getCell(this.state.grid, col, row);
    if (!cell || cell.isCore) {
      this.selection = { type: 'none' };
      return;
    }

    // Clicking a locked expandable outer cell unlocks it with Credits!
    if (!cell.unlocked) {
      if (isCellExpandable(this.state.grid, col, row)) {
        this.dispatch({ type: 'UNLOCK_CELL', col, row });
      }
      return;
    }

    // If a shop card was selected -> buy & place/merge here!
    if (this.selection.type === 'shop') {
      this.dispatch({
        type: 'BUY_AND_PLACE',
        offerId: this.selection.offerId,
        col,
        row,
      });
      this.selection = { type: 'none' };
      return;
    }

    // If another board cell was selected -> move/swap/merge!
    if (this.selection.type === 'cell') {
      if (this.selection.col === col && this.selection.row === row) {
        this.selection = { type: 'none' };
        return;
      }
      this.dispatch({
        type: 'MOVE_OR_MERGE',
        fromCol: this.selection.col,
        fromRow: this.selection.row,
        toCol: col,
        toRow: row,
      });
      this.selection = { type: 'cell', col, row };
      return;
    }

    // Otherwise select occupied cell
    if (cell.module) {
      this.selection = { type: 'cell', col, row };
    }
  }

  private getActiveDropPreview(): {
    readonly col: number;
    readonly row: number;
    readonly preview: DropPreview;
  } | null {
    if (this.state.phase !== 'prep') return null;
    const hovered = hitTestGridCell(this.layout, this.pointerX, this.pointerY);
    if (!hovered) return null;

    if (this.drag?.active) {
      const dragSource = this.drag.source;
      if (dragSource.type === 'shop') {
        const offerId = dragSource.offerId;
        const offer = this.state.shop.find((o) => o.offerId === offerId);
        if (!offer) return null;
        return {
          col: hovered.col,
          row: hovered.row,
          preview: previewModuleDrop(
            this.state,
            { source: 'shop', kind: offer.kind, tier: offer.tier },
            hovered.col,
            hovered.row,
          ),
        };
      }
      return {
        col: hovered.col,
        row: hovered.row,
        preview: previewModuleDrop(
          this.state,
          { source: 'board', fromCol: dragSource.col, fromRow: dragSource.row },
          hovered.col,
          hovered.row,
        ),
      };
    }

    if (this.selection.type === 'shop') {
      const offerId = this.selection.offerId;
      const offer = this.state.shop.find((o) => o.offerId === offerId);
      if (!offer) return null;
      return {
        col: hovered.col,
        row: hovered.row,
        preview: previewModuleDrop(
          this.state,
          { source: 'shop', kind: offer.kind, tier: offer.tier },
          hovered.col,
          hovered.row,
        ),
      };
    }

    if (this.selection.type === 'cell') {
      if (this.selection.col === hovered.col && this.selection.row === hovered.row) {
        return null;
      }
      return {
        col: hovered.col,
        row: hovered.row,
        preview: previewModuleDrop(
          this.state,
          { source: 'board', fromCol: this.selection.col, fromRow: this.selection.row },
          hovered.col,
          hovered.row,
        ),
      };
    }

    return null;
  }

  private render(): void {
    const canvas = this.host.getCanvas();
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    syncCanvasResolution(canvas, ctx, this.viewport);
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, this.viewport.width, this.viewport.height);

    if (this.state.phase === 'title') {
      this.renderTitleScreen(ctx);
      if (this.metaModal.kind !== 'none') {
        renderMetaModal(
          ctx,
          this.viewport,
          this.metaModal,
          this.state.progress,
          this.pointerX,
          this.pointerY,
          {
            prefs: this.prefs,
            animProgress: clamp(this.modalAnimMs / 240, 0, 1),
            edition: this.host.edition,
            editionLabel: this.host.getEditionLabel?.(this.prefs.locale),
            pointerDown: this.pointerDown,
          },
        );
      }
      return;
    }

    const synergies = computeBoardSynergies(this.state);
    this.renderTopBar(ctx, synergies.totalEstimatedDps);
    this.renderArena(ctx, synergies);

    if (this.layout.mode === 'landscape') {
      this.renderLeftInspector(ctx, synergies);
      this.renderRightShopPanel(ctx);
    } else {
      this.renderMobileContextBar(ctx, synergies);
      this.renderMobileBottomDock(ctx);
    }

    this.renderDragGhost(ctx);
    this.renderOnboardingOverlay(ctx, synergies.totalEstimatedDps);

    if (this.showMobileProtocols) {
      this.renderMobileProtocolsModal(ctx);
    }
    if (this.state.phase === 'draft') {
      this.renderDraftOverlay(ctx);
    } else if (this.state.phase === 'victory' || this.state.phase === 'gameover') {
      this.renderEndModal(ctx);
    }

    if (this.metaModal.kind !== 'none') {
      renderMetaModal(
        ctx,
        this.viewport,
        this.metaModal,
        this.state.progress,
        this.pointerX,
        this.pointerY,
        {
          prefs: this.prefs,
          animProgress: clamp(this.modalAnimMs / 240, 0, 1),
          edition: this.host.edition,
          editionLabel: this.host.getEditionLabel?.(this.prefs.locale),
          pointerDown: this.pointerDown,
        },
      );
    }

    if (this.showRestartConfirm) {
      this.renderRestartConfirmModal(ctx);
    }
  }

  private renderTitleScreen(ctx: Canvas2DContextLike): void {
    const { width, height } = this.viewport;
    const loc = this.prefs.locale;
    const isDemo = this.state.edition === 'steam_demo';
    const p = this.state.progress;
    const isVeteran =
      p.runsCompleted > 0 || p.bestWave >= 4 || p.totalChips > 0 || this.savedActiveRun !== null;
    const showSlots = isVeteran && this.host.supportsSaveSlots !== false && !this.host.isAdEnabled;
    const showAsc = !isDemo && p.maxAscensionUnlocked > 0;
    const isCompactH = height < 690;
    const cx = width / 2;
    const cy = Math.round(height * (isCompactH ? 0.22 : 0.245));
    const ctaPulse = 0.5 + 0.5 * Math.sin(this.state.elapsedMs * 0.005);

    ctx.save();
    drawAmbientCircuitBg(ctx, width, height, this.state.elapsedMs);

    // Save slots: only revealed to returning non-WeChat players so newcomers aren't overwhelmed
    if (showSlots) {
      for (let i = 0; i < this.layout.titleSlotBtns.length; i += 1) {
        const slotId = SAVE_SLOTS[i]!;
        const rect = this.layout.titleSlotBtns[i]!;
        const active = slotId === this.activeSlot;
        fillRoundedRect(ctx, rect, 10, active ? COLORS.cyan : 'rgba(28, 44, 82, 0.72)');
        strokeRoundedRect(ctx, rect, 10, active ? COLORS.cyan : COLORS.border, 1.2);
        ctx.fillStyle = active ? '#061526' : COLORS.textMuted;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        drawFittedText(
          ctx,
          t(loc, 'slotLabel', { n: i + 1 }),
          rect.x + rect.width / 2,
          rect.y + rect.height / 2,
          rect.width - 10,
          11,
          '700',
          9,
        );
      }
    }

    // Live 60fps mini-battle showcase: instant 0.5-second visual comprehension with ZERO words!
    const demoScale = isCompactH ? 0.72 : width < 520 ? 0.86 : 1.0;
    drawTitleLiveDemo(ctx, cx, cy - (isCompactH ? 24 : 32), demoScale, this.state.elapsedMs, t(loc, 'coreLabel'));

    // Glowing crisp Title
    const titleY = cy + (isCompactH ? 62 : 76);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
    drawFittedText(ctx, t(loc, 'gameTitle'), cx, titleY + 2, width - 48, width < 520 ? 32 : 42, '700', 22);
    ctx.fillStyle = COLORS.textPrimary;
    drawFittedText(ctx, t(loc, 'gameTitle'), cx, titleY, width - 48, width < 520 ? 32 : 42, '700', 22);

    // Punchy, friendly 1-line tagline (zero technical jargon!)
    ctx.fillStyle = isDemo ? COLORS.amber : '#7DD3FC';
    drawFittedText(
      ctx,
      isDemo ? t(loc, 'gameSubtitleDemo') : t(loc, 'gameSubtitleFull'),
      cx,
      titleY + (isCompactH ? 30 : 36),
      width - 40,
      13,
      '600',
      10,
    );

    // Ascension difficulty selector: ONLY shown once player unlocks A1+
    if (showAsc) {
      const ascLoc = getLocalizedAscension(this.state.difficulty, loc);
      const prevBtn = this.layout.titleAscPrevBtn;
      const nextBtn = this.layout.titleAscNextBtn;
      const ascBox: Rect = {
        x: prevBtn.x + prevBtn.width + 6,
        y: prevBtn.y,
        width: nextBtn.x - (prevBtn.x + prevBtn.width + 12),
        height: prevBtn.height,
      };
      const drawAscArrow = (r: Rect, label: string, enabled: boolean): void => {
        fillRoundedRect(ctx, r, 10, enabled ? COLORS.surface : 'rgba(15, 23, 42, 0.5)');
        strokeRoundedRect(ctx, r, 10, enabled ? COLORS.amber : COLORS.border, 1.2);
        ctx.fillStyle = enabled ? COLORS.textPrimary : '#475569';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        drawFittedText(ctx, label, r.x + r.width / 2, r.y + r.height / 2, 24, 13, '700', 10);
      };
      drawAscArrow(prevBtn, '◀', this.state.difficulty > 0);
      drawAscArrow(nextBtn, '▶', this.state.difficulty < p.maxAscensionUnlocked);

      fillRoundedRect(ctx, ascBox, 10, COLORS.panel);
      strokeRoundedRect(ctx, ascBox, 10, this.state.difficulty > 0 ? COLORS.amber : COLORS.border, 1.2);
      ctx.fillStyle = this.state.difficulty > 0 ? COLORS.amber : COLORS.textPrimary;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      drawFittedText(
        ctx,
        t(loc, 'ascUnlocked', { name: ascLoc.name, max: p.maxAscensionUnlocked }),
        ascBox.x + ascBox.width / 2,
        ascBox.y + ascBox.height / 2,
        ascBox.width - 12,
        12,
        '700',
        9,
      );
    }

    // HERO Primary Start Run Button (Vibrant Arcade Gradient CTA!)
    const startHover = pointInRect(this.pointerX, this.pointerY, this.layout.titleStartBtn);
    drawCanvasButton(
      ctx,
      {
        id: 'title-start',
        label: t(loc, 'btnStartRun'),
        rect: this.layout.titleStartBtn,
        accent: COLORS.cyan,
        glow: true,
        variant: 'primary',
      },
      { hovered: startHover, pressed: startHover && this.pointerDown, pulse: ctaPulse },
    );

    // Secondary row: ONLY show Continue if there IS a saved run, and Daily once player is a veteran!
    if (this.savedActiveRun !== null) {
      const contHover = pointInRect(this.pointerX, this.pointerY, this.layout.titleContinueBtn);
      drawCanvasButton(
        ctx,
        {
          id: 'title-continue',
          label: t(loc, 'btnContinueWave', { w: this.savedActiveRun.wave }),
          rect: this.layout.titleContinueBtn,
          accent: COLORS.emerald,
          variant: 'secondary',
        },
        { hovered: contHover, pressed: contHover && this.pointerDown },
      );
    }

    if (isVeteran) {
      const dailyRect = this.getActiveTitleDailyRect();
      const dailyHover = pointInRect(this.pointerX, this.pointerY, dailyRect);
      drawCanvasButton(
        ctx,
        {
          id: 'title-daily',
          label: t(loc, 'btnDailyChallenge'),
          rect: dailyRect,
          accent: COLORS.amber,
          variant: 'secondary',
        },
        { hovered: dailyHover, pressed: dailyHover && this.pointerDown },
      );
    }

    // Quiet, clean Meta Hub row: Tech | Codex | Achievements (no noisy 0/16 zeroes for newcomers!)
    const totalTech = Object.values(p.techLevels).reduce((a, b) => a + b, 0);
    const techLabel =
      totalTech > 0 || p.totalChips > 0
        ? t(loc, 'btnTech', { cur: totalTech })
        : t(loc, 'btnTech').replace(/\s*\([^)]*\)/, '');
    const codexLabel =
      p.codex.modulesSeen.length > 1
        ? t(loc, 'btnCodex', { cur: p.codex.modulesSeen.length })
        : t(loc, 'btnCodex').replace(/\s*\([^)]*\)/, '');
    const achLabel =
      p.achievements.length > 0
        ? t(loc, 'btnAch', { cur: p.achievements.length })
        : t(loc, 'btnAch').replace(/\s*\([^)]*\)/, '');

    const techHover = pointInRect(this.pointerX, this.pointerY, this.layout.titleTechBtn);
    drawCanvasButton(
      ctx,
      {
        id: 'title-tech',
        label: techLabel,
        rect: this.layout.titleTechBtn,
        accent: COLORS.violet,
        variant: 'subtle',
      },
      { hovered: techHover, pressed: techHover && this.pointerDown },
    );
    const codexHover = pointInRect(this.pointerX, this.pointerY, this.layout.titleCodexBtn);
    drawCanvasButton(
      ctx,
      {
        id: 'title-codex',
        label: codexLabel,
        rect: this.layout.titleCodexBtn,
        accent: COLORS.cyan,
        variant: 'subtle',
      },
      { hovered: codexHover, pressed: codexHover && this.pointerDown },
    );
    const achHover = pointInRect(this.pointerX, this.pointerY, this.layout.titleAchBtn);
    drawCanvasButton(
      ctx,
      {
        id: 'title-ach',
        label: achLabel,
        rect: this.layout.titleAchBtn,
        accent: COLORS.gold,
        variant: 'subtle',
      },
      { hovered: achHover, pressed: achHover && this.pointerDown },
    );

    // Record summary: ONLY show once the player actually has chips or wave progress (never show all 0s!)
    if (p.bestWave > 0 || p.totalChips > 0) {
      const recordText = t(loc, 'titleRecord', {
        chips: p.totalChips,
        wave: p.bestWave,
        score: p.bestScore,
        runs: p.runsCompleted,
      });
      ctx.fillStyle = COLORS.textMuted;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      drawFittedText(
        ctx,
        recordText,
        cx,
        this.layout.titleTechBtn.y + this.layout.titleTechBtn.height + (isCompactH ? 13 : 17),
        width - 32,
        11,
        '600',
        9,
      );
    }

    // Quiet Audio & Language Settings Pill (pure vector Gear icon + centered label)
    const setBtn = this.layout.titleSettingsBtn;
    const setHover = pointInRect(this.pointerX, this.pointerY, setBtn);
    const setLabel = this.prefs.muted ? t(loc, 'btnSettingsMuted') : t(loc, 'btnSettings');
    const setFg = this.prefs.muted ? COLORS.coral : COLORS.textPrimary;
    fillRoundedRect(ctx, setBtn, 11, setHover ? 'rgba(38, 56, 94, 0.92)' : 'rgba(24, 37, 66, 0.72)');
    strokeRoundedRect(ctx, setBtn, 11, setHover ? COLORS.violet : 'rgba(99, 127, 179, 0.35)', 1.2);
    ctx.font = '600 12px ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
    const iconR = 7.5;
    const iconGap = 7;
    const labelW = Math.min(setBtn.width - 36, ctx.measureText(setLabel).width);
    const groupW = iconR * 2 + iconGap + labelW;
    const groupX = setBtn.x + (setBtn.width - groupW) / 2;
    const setCy = setBtn.y + setBtn.height / 2;
    drawGearIcon(ctx, groupX + iconR, setCy, iconR, setFg, this.prefs.muted);
    ctx.fillStyle = setFg;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    drawFittedText(ctx, setLabel, groupX + iconR * 2 + iconGap, setCy + 0.5, setBtn.width - 36, 12, '600', 9);

    ctx.restore();
  }

  private renderTopBar(ctx: Canvas2DContextLike, totalDps: number): void {
    const { topBar, speedBtn, muteBtn, restartBtn } = this.layout;
    const loc = this.prefs.locale;
    const maxWaves = getCampaignWaves(this.state.edition);
    const compact = this.layout.mode === 'portrait';

    drawCanvasPanel(ctx, topBar, {
      fill: COLORS.panel,
      border: COLORS.border,
      radius: 14,
    });

    ctx.save();
    ctx.textBaseline = 'middle';
    const midY = topBar.y + topBar.height / 2;

    // 1. LEFT side: Interactive utility buttons (1x, Settings vector icon, Restart vector icon) — never overlaps WeChat's top-right capsule!
    const drawMiniShell = (rect: Rect, accent: string, active: boolean): boolean => {
      const hovered = pointInRect(this.pointerX, this.pointerY, rect);
      fillRoundedRect(ctx, rect, 10, active ? accent : hovered ? '#273C66' : COLORS.surface);
      strokeRoundedRect(ctx, rect, 10, hovered || active ? accent : COLORS.border, 1.4);
      return active;
    };

    // Speed button (1x / 2x)
    const speedActive = drawMiniShell(speedBtn, COLORS.amber, this.state.speedMultiplier === 2);
    ctx.fillStyle = speedActive ? '#061526' : COLORS.textPrimary;
    ctx.textAlign = 'center';
    drawFittedText(
      ctx,
      `${this.state.speedMultiplier}x`,
      speedBtn.x + speedBtn.width / 2,
      speedBtn.y + speedBtn.height / 2,
      speedBtn.width - 8,
      compact ? 14 : 13,
      '700',
      10,
    );

    // Settings button (Big crisp vector gear icon on mobile; icon + label on desktop)
    const settingsActive = drawMiniShell(
      muteBtn,
      this.prefs.muted ? COLORS.coral : COLORS.violet,
      this.metaModal.kind === 'settings',
    );
    const settingsFg = settingsActive ? '#061526' : this.prefs.muted ? COLORS.coral : COLORS.textPrimary;
    if (compact) {
      drawGearIcon(
        ctx,
        muteBtn.x + muteBtn.width / 2,
        muteBtn.y + muteBtn.height / 2,
        Math.min(10.5, muteBtn.height * 0.31),
        settingsFg,
        this.prefs.muted,
      );
    } else {
      drawGearIcon(ctx, muteBtn.x + 17, muteBtn.y + muteBtn.height / 2, 7.5, settingsFg, this.prefs.muted);
      ctx.fillStyle = settingsFg;
      ctx.textAlign = 'left';
      drawFittedText(
        ctx,
        this.prefs.muted ? t(loc, 'topBtnMuted') : t(loc, 'topBtnSettings'),
        muteBtn.x + 29,
        muteBtn.y + muteBtn.height / 2,
        muteBtn.width - 34,
        12,
        '700',
        9,
      );
    }

    // Restart button (Big crisp vector circular-arrow icon on mobile; icon + label on desktop)
    const restartActive = drawMiniShell(restartBtn, COLORS.coral, this.showRestartConfirm);
    const restartFg = restartActive ? '#061526' : COLORS.textPrimary;
    if (compact) {
      drawRestartIcon(
        ctx,
        restartBtn.x + restartBtn.width / 2,
        restartBtn.y + restartBtn.height / 2,
        Math.min(10.5, restartBtn.height * 0.31),
        restartFg,
      );
    } else {
      drawRestartIcon(ctx, restartBtn.x + 17, restartBtn.y + restartBtn.height / 2, 7.5, restartFg);
      ctx.fillStyle = restartFg;
      ctx.textAlign = 'left';
      drawFittedText(
        ctx,
        t(loc, 'topBtnRestart'),
        restartBtn.x + 29,
        restartBtn.y + restartBtn.height / 2,
        restartBtn.width - 34,
        12,
        '700',
        9,
      );
    }

    // 2. RIGHT side: Live wave, HP, credits (and power/score on desktop)
    const statsLeftX = restartBtn.x + restartBtn.width + (compact ? 10 : 18);
    const statsRightX = topBar.x + topBar.width - (compact ? 10 : 16);
    const availW = Math.max(120, statsRightX - statsLeftX);
    const hpColor =
      this.state.coreHp > this.state.coreMaxHp * 0.45
        ? COLORS.emerald
        : this.state.coreHp > this.state.coreMaxHp * 0.22
          ? COLORS.amber
          : COLORS.coral;

    if (compact) {
      const col1W = Math.round(availW * 0.36);
      const col2W = Math.round(availW * 0.36);
      const col3W = Math.max(36, availW - col1W - col2W);
      const isNarrow = this.viewport.width < 380;

      ctx.textAlign = 'right';
      ctx.fillStyle = COLORS.gold;
      drawFittedText(ctx, `⚡${this.state.credits}`, statsRightX, midY, col3W - 2, isNarrow ? 12 : 14, '700', 9);

      ctx.fillStyle = hpColor;
      drawFittedText(
        ctx,
        `♥ ${this.state.coreHp}`,
        statsRightX - col3W - 4,
        midY,
        col2W - 4,
        isNarrow ? 12 : 14,
        '700',
        9,
      );

      ctx.fillStyle = this.state.wave % 4 === 0 ? COLORS.coral : COLORS.textPrimary;
      const waveLabel = this.state.endless
        ? `W${this.state.wave}`
        : t(loc, 'topWaveShort', { w: this.state.wave, max: maxWaves });
      drawFittedText(
        ctx,
        waveLabel,
        statsRightX - col3W - col2W - 8,
        midY,
        col1W - 2,
        isNarrow ? 12 : 13,
        '700',
        9,
      );
    } else {
      ctx.textAlign = 'right';
      ctx.fillStyle = COLORS.textMuted;
      drawFittedText(
        ctx,
        t(loc, 'topScoreKills', { score: this.state.score, kills: this.state.totalKills }),
        statsRightX,
        midY,
        180,
        13,
        '600',
        10,
      );

      const dpsRight = statsRightX - 190;
      ctx.fillStyle = COLORS.cyan;
      drawFittedText(ctx, t(loc, 'topDps', { dps: totalDps }), dpsRight, midY, 120, 14, '700', 10);

      const credRight = dpsRight - 130;
      ctx.fillStyle = COLORS.gold;
      drawFittedText(ctx, `⚡${this.state.credits}`, credRight, midY, 80, 16, '700', 11);

      const hpRight = credRight - 92;
      ctx.fillStyle = hpColor;
      drawFittedText(
        ctx,
        `♥ ${this.state.coreHp}/${this.state.coreMaxHp}`,
        hpRight,
        midY,
        126,
        15,
        '700',
        10,
      );

      const waveRight = hpRight - 136;
      ctx.fillStyle = this.state.wave % 4 === 0 ? COLORS.coral : COLORS.textPrimary;
      const waveLabel = this.state.endless
        ? t(loc, 'topEndless', { w: this.state.wave })
        : t(loc, 'topWave', { w: this.state.wave, max: maxWaves });
      drawFittedText(ctx, waveLabel, waveRight, midY, Math.max(84, waveRight - statsLeftX), 16, '700', 10);
    }

    ctx.restore();
  }

  private renderArena(
    ctx: Canvas2DContextLike,
    synergies: ReturnType<typeof computeBoardSynergies>,
  ): void {
    const { arenaRect, arenaCenterX, arenaCenterY, arenaScale, matrixRect, cellSize } = this.layout;
    const loc = this.prefs.locale;

    drawCanvasPanel(ctx, arenaRect, {
      fill: COLORS.panel,
      border: COLORS.border,
      radius: 16,
    });

    ctx.save();
    traceRoundedRect(
      ctx,
      arenaRect.x + 1,
      arenaRect.y + 1,
      arenaRect.width - 2,
      arenaRect.height - 2,
      15,
    );
    ctx.clip();

    // Screen shake transform (respects user's Shake Intensity preference!)
    if (this.state.screenShakeMs > 0 && this.prefs.shakeScale > 0) {
      const intensity =
        (this.state.screenShakeMs / 300) * this.state.screenShakeMag * this.prefs.shakeScale;
      const sx = Math.sin(this.state.elapsedMs * 0.095) * intensity;
      const sy = Math.cos(this.state.elapsedMs * 0.12) * intensity;
      ctx.translate(sx, sy);
    }

    // Soft radial cosmic arena glow (friendlier & warmer than sterile technical dark grid!)
    const arenaGrad = ctx.createRadialGradient(
      arenaCenterX,
      arenaCenterY,
      16,
      arenaCenterX,
      arenaCenterY,
      Math.max(arenaRect.width, arenaRect.height) * 0.68,
    );
    arenaGrad.addColorStop(0, '#1B2D57');
    arenaGrad.addColorStop(0.55, '#121E3D');
    arenaGrad.addColorStop(1, '#0C142B');
    ctx.fillStyle = arenaGrad;
    ctx.fillRect(arenaRect.x, arenaRect.y, arenaRect.width, arenaRect.height);

    // Subtle soft radar dots (gentler than sterile CAD grid lines)
    ctx.fillStyle = 'rgba(148, 163, 184, 0.12)';
    const step = 42;
    for (let x = arenaRect.x + step; x < arenaRect.x + arenaRect.width; x += step) {
      for (let y = arenaRect.y + step; y < arenaRect.y + arenaRect.height; y += step) {
        ctx.fillRect(x, y, 1.5, 1.5);
      }
    }

    // Shield Perimeter Ring & Orbit Blade Track
    const shieldPx = SHIELD_RADIUS * arenaScale;
    const orbitPx = ORBIT_RADIUS * arenaScale;
    const shieldHpRatio = this.state.coreHp / Math.max(1, this.state.coreMaxHp);
    ctx.strokeStyle =
      shieldHpRatio > 0.35 ? 'rgba(56, 189, 248, 0.28)' : 'rgba(251, 113, 133, 0.48)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(arenaCenterX, arenaCenterY, shieldPx, 0, Math.PI * 2);
    ctx.stroke();

    // Orbit ring track (visible if any Orbit module exists)
    const orbitModules = this.state.grid.filter((c) => c.module?.kind === 'orbit');
    if (orbitModules.length > 0) {
      ctx.strokeStyle = 'rgba(251, 113, 133, 0.16)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(arenaCenterX, arenaCenterY, orbitPx, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Incoming lane telegraphs during PREP (with clear "敌人来袭" labels)
    if (this.state.phase === 'prep') {
      const pulse = 0.5 + 0.45 * Math.sin(this.state.elapsedMs * 0.006);
      for (const lane of this.state.nextWaveLanes) {
        const edge = 0.89;
        const pos =
          lane === 0
            ? worldToScreen(this.layout, 0, -edge)
            : lane === 1
              ? worldToScreen(this.layout, edge, 0)
              : lane === 2
                ? worldToScreen(this.layout, 0, edge)
                : worldToScreen(this.layout, -edge, 0);
        const angle =
          lane === 0 ? Math.PI / 2 : lane === 1 ? Math.PI : lane === 2 ? -Math.PI / 2 : 0;
        ctx.save();
        ctx.fillStyle = `rgba(251, 113, 133, ${pulse.toFixed(2)})`;
        ctx.translate(pos.x, pos.y);
        ctx.rotate(angle);
        ctx.beginPath();
        ctx.moveTo(9, 0);
        ctx.lineTo(-6, -6);
        ctx.lineTo(-3, 0);
        ctx.lineTo(-6, 6);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        const hasBottomToast =
          this.state.achievementToastMs > 0 || (this.state.coachTipMs > 0 && Boolean(this.state.coachTipText));
        if ((lane === 2 && !hasBottomToast) || (lane === 0 && this.state.onboardingStep >= 3)) {
          ctx.save();
          ctx.fillStyle = `rgba(251, 113, 133, ${(pulse * 0.85).toFixed(2)})`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const labelY = lane === 0 ? pos.y - 14 : pos.y + 14;
          drawFittedText(ctx, t(loc, 'incomingLabel'), pos.x, labelY, 64, 10, '700', 8);
          ctx.restore();
        }
      }
    }

    // Draw crisp Matrix container glow — show clean 3x3 "九格" container initially, expand smoothly to 5x5 when outer tiles appear!
    const isInitialNineGrid =
      this.state.expandedOuterCount === 0 &&
      (this.state.onboardingStep < 3 || this.state.wave <= 2);
    const frameRect: Rect = isInitialNineGrid
      ? {
          x: matrixRect.x + cellSize - 6,
          y: matrixRect.y + cellSize - 6,
          width: cellSize * 3 + 12,
          height: cellSize * 3 + 12,
        }
      : {
          x: matrixRect.x - 4,
          y: matrixRect.y - 4,
          width: matrixRect.width + 8,
          height: matrixRect.height + 8,
        };
    fillRoundedRect(ctx, frameRect, 14, 'rgba(12, 20, 43, 0.72)');
    strokeRoundedRect(ctx, frameRect, 14, 'rgba(94, 234, 212, 0.36)', 1.8);

    const dropPreview = this.getActiveDropPreview();
    const expandCost = getExpandCellCost(this.state.expandedOuterCount);
    const hoveredCell = hitTestGridCell(this.layout, this.pointerX, this.pointerY);
    const emptyUnlockedCount = this.state.grid.filter((c) => c.unlocked && !c.isCore && !c.module).length;
    const showOuterPrices = emptyUnlockedCount <= 2 || this.state.wave >= 4;
    const activeSource = this.getActiveSourceModule();
    const pulseWave = 0.5 + 0.5 * Math.sin(this.state.elapsedMs * 0.008);

    // Draw 25 grid cells
    for (const cell of this.state.grid) {
      const rect = getCellRect(this.layout, cell.col, cell.row);
      const inset: Rect = {
        x: rect.x + 2.5,
        y: rect.y + 2.5,
        width: rect.width - 5,
        height: rect.height - 5,
      };
      const isSelected =
        this.selection.type === 'cell' &&
        this.selection.col === cell.col &&
        this.selection.row === cell.row;
      const isDropTarget =
        dropPreview !== null && dropPreview.col === cell.col && dropPreview.row === cell.row;
      const expandable = this.state.phase === 'prep' && isCellExpandable(this.state.grid, cell.col, cell.row);

      if (cell.isCore) {
        fillRoundedRect(ctx, inset, 8, '#0D1E38');
        strokeRoundedRect(ctx, inset, 8, COLORS.cyan, 1.5);
        drawCoreGlyph(
          ctx,
          inset.x + inset.width / 2,
          inset.y + inset.height / 2,
          inset.width * 0.44,
          shieldHpRatio,
          `${this.state.coreHp}`,
          this.state.elapsedMs,
          this.state.breakerAvailable,
          t(loc, 'coreLabel'),
        );
        continue;
      }

      if (!cell.unlocked) {
        const isHoveredExpand =
          expandable && hoveredCell?.col === cell.col && hoveredCell.row === cell.row;
        const shouldShowPrice =
          this.state.onboardingStep >= 3 && expandable && (showOuterPrices || isHoveredExpand);
        // Hide locked outer cells completely during onboarding & Wave 1-2 so the board reads as a clean, approachable 3x3 九格!
        if (isInitialNineGrid && !isHoveredExpand) {
          continue;
        }
        fillRoundedRect(
          ctx,
          inset,
          8,
          shouldShowPrice ? 'rgba(28, 44, 82, 0.52)' : 'rgba(15, 25, 52, 0.22)',
        );
        strokeRoundedRect(
          ctx,
          inset,
          8,
          isHoveredExpand
            ? COLORS.cyan
            : shouldShowPrice
              ? 'rgba(56, 189, 248, 0.42)'
              : 'rgba(53, 77, 125, 0.22)',
          isHoveredExpand ? 1.8 : 1,
        );
        if (shouldShowPrice) {
          ctx.fillStyle = this.state.credits >= expandCost ? COLORS.cyan : COLORS.textMuted;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          drawFittedText(
            ctx,
            `+⚡${expandCost}`,
            inset.x + inset.width / 2,
            inset.y + inset.height / 2,
            inset.width - 6,
            11,
            '700',
            8,
          );
        }
        continue;
      }

      // Unlocked cell: smart beginner-friendly highlights when holding/selecting a card!
      let bg = COLORS.surface;
      let border = COLORS.border;
      let lw = 1.2;
      let cellHintTag: { readonly text: string; readonly color: string } | null = null;

      if (activeSource && this.state.phase === 'prep') {
        const isSameOrigin =
          activeSource.fromCol === cell.col && activeSource.fromRow === cell.row;
        if (!isSameOrigin) {
          if (
            cell.module &&
            cell.module.kind === activeSource.kind &&
            cell.module.tier === activeSource.tier &&
            cell.module.tier < 4
          ) {
            bg = `rgba(245, 158, 11, ${(0.16 + pulseWave * 0.14).toFixed(2)})`;
            border = COLORS.amber;
            lw = 2.4;
            cellHintTag = { text: t(loc, 'hintMerge'), color: COLORS.amber };
          } else if (!cell.module) {
            const srcDef = MODULE_CATALOG[activeSource.kind];
            const adjWeapon = ORTHOGONAL_DIRS.some(([dc, dr]) => {
              const nb = getCell(this.state.grid, cell.col + dc, cell.row + dr);
              return nb?.module ? MODULE_CATALOG[nb.module.kind].category === 'weapon' : false;
            });
            const adjCoreOrSupport = ORTHOGONAL_DIRS.some(([dc, dr]) => {
              const nb = getCell(this.state.grid, cell.col + dc, cell.row + dr);
              return Boolean(
                nb?.isCore ||
                  (nb?.module && MODULE_CATALOG[nb.module.kind].category === 'support' && nb.module.kind !== 'bank'),
              );
            });
            if (srcDef.category === 'support' && activeSource.kind !== 'bank' && adjWeapon) {
              bg = `rgba(245, 158, 11, ${(0.1 + pulseWave * 0.1).toFixed(2)})`;
              border = COLORS.amber;
              lw = 2;
              cellHintTag = { text: t(loc, 'hintLinkSlot'), color: COLORS.amber };
            } else if (srcDef.category === 'weapon' && adjCoreOrSupport) {
              bg = `rgba(52, 211, 153, ${(0.08 + pulseWave * 0.08).toFixed(2)})`;
              border = COLORS.emerald;
              lw = 1.8;
              cellHintTag = { text: t(loc, 'hintBuffSlot'), color: COLORS.emerald };
            }
          }
        }
      }

      if (isDropTarget && dropPreview) {
        if (dropPreview.preview.action === 'merge') {
          bg = 'rgba(245, 158, 11, 0.32)';
          border = COLORS.amber;
          lw = 2.6;
        } else if (dropPreview.preview.action === 'place' || dropPreview.preview.action === 'swap') {
          bg = 'rgba(56, 189, 248, 0.24)';
          border = COLORS.cyan;
          lw = 2.2;
        } else {
          bg = 'rgba(251, 113, 133, 0.18)';
          border = COLORS.coral;
          lw = 2;
        }
      } else if (isSelected) {
        bg = '#1E314F';
        border = COLORS.cyan;
        lw = 2.2;
      }

      fillRoundedRect(ctx, inset, 8, bg);
      strokeRoundedRect(ctx, inset, 8, border, lw);

      const guidedStep1Target =
        this.state.phase === 'prep' && this.state.onboardingStep === 1
          ? this.getOnboardingStep1TargetCell()
          : undefined;
      const isGuidedStep1Cell =
        guidedStep1Target !== undefined &&
        guidedStep1Target.col === cell.col &&
        guidedStep1Target.row === cell.row;

      // Subtle empty-slot hint tag when selecting a card (skip on guided Step 2 cell which renders '放这里!')
      if (cellHintTag && !cell.module && !isGuidedStep1Cell) {
        ctx.fillStyle = cellHintTag.color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        drawFittedText(
          ctx,
          cellHintTag.text,
          inset.x + inset.width / 2,
          inset.y + inset.height / 2,
          inset.width - 6,
          10,
          '700',
          8,
        );
      }
    }

    // Draw Active Synergy Circuit Traces between adjacent cells
    const activeLinks = dropPreview && dropPreview.preview.action !== 'invalid'
      ? [...synergies.links, ...dropPreview.preview.previewLinks]
      : synergies.links;

    for (const link of activeLinks) {
      const fromRect = getCellRect(this.layout, link.fromCol, link.fromRow);
      const toRect = getCellRect(this.layout, link.toCol, link.toRow);
      const isHighlighted =
        (this.selection.type === 'cell' &&
          ((this.selection.col === link.toCol && this.selection.row === link.toRow) ||
            (this.selection.col === link.fromCol && this.selection.row === link.fromRow))) ||
        (dropPreview !== null &&
          ((dropPreview.col === link.toCol && dropPreview.row === link.toRow) ||
            (dropPreview.col === link.fromCol && dropPreview.row === link.fromRow)));

      drawCircuitTrace(
        ctx,
        fromRect.x + fromRect.width / 2,
        fromRect.y + fromRect.height / 2,
        toRect.x + toRect.width / 2,
        toRect.y + toRect.height / 2,
        link.color,
        this.state.elapsedMs,
        isHighlighted,
      );
    }

    // Draw Placed Modules on top of traces (with crisp on-cell Chinese name + tier label!)
    for (const cell of this.state.grid) {
      const mod = cell.module;
      if (!mod) continue;
      const beingDragged =
        this.drag?.active &&
        this.drag.source.type === 'cell' &&
        this.drag.source.col === cell.col &&
        this.drag.source.row === cell.row;

      const rect = getCellRect(this.layout, cell.col, cell.row);
      const cx = rect.x + rect.width / 2;
      const cy = rect.y + rect.height / 2;
      const flashScale =
        mod.mergeFlashMs > 0 ? 1 + 0.22 * easeOutBack(1 - mod.mergeFlashMs / 380) * (mod.mergeFlashMs / 380) : 1;
      const stats = synergies.statsByCell.get(cellIndex(cell.col, cell.row));
      const chargeRatio =
        mod.kind === 'capacitor' && stats ? mod.chargeCount / Math.max(1, stats.capacitorThreshold) : 0;
      const def = MODULE_CATALOG[mod.kind];

      drawModuleGlyph(ctx, mod.kind, mod.tier, cx, cy - cellSize * 0.11, cellSize * 0.27 * flashScale, {
        aimAngle: mod.aimAngle,
        elapsedMs: this.state.elapsedMs,
        chargeRatio,
        alpha: beingDragged ? 0.25 : 1,
        showPips: false,
      });

      // Crisp bottom identity label right inside cell: e.g. "激光 L2" / "LAS L2"
      if (!beingDragged) {
        const modLoc = getLocalizedModule(mod.kind, loc);
        const tagText = mod.tier === 4 ? `${modLoc.shortName}★4` : `${modLoc.shortName}L${mod.tier}`;
        const pillH = Math.max(12, Math.round(cellSize * 0.24));
        const pillW = Math.max(28, rect.width - 8);
        const pillRect: Rect = {
          x: cx - pillW / 2,
          y: rect.y + rect.height - pillH - 3.5,
          width: pillW,
          height: pillH,
        };
        fillRoundedRect(ctx, pillRect, 4, 'rgba(8, 13, 26, 0.84)');
        ctx.fillStyle = mod.tier >= 3 ? COLORS.amber : def.color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        drawFittedText(ctx, tagText, cx, pillRect.y + pillH / 2, pillW - 4, 10, '700', 7);

        // Warning pill if a support module has ZERO adjacent weapons!
        if (this.state.phase === 'prep' && isSupportUnlinked(this.state, cell.col, cell.row)) {
          const warnRect: Rect = {
            x: cx - pillW / 2,
            y: rect.y + 3,
            width: pillW,
            height: 13,
          };
          fillRoundedRect(ctx, warnRect, 4, 'rgba(245, 158, 11, 0.92)');
          ctx.fillStyle = '#080D1A';
          drawFittedText(ctx, t(loc, 'hintNeedWeapon'), cx, warnRect.y + 6.5, pillW - 2, 9, '700', 7);
        }
      }
    }

    // Draw Compact On-Line Synergy Badges right on circuit midpoints during PREP!
    if (this.state.phase === 'prep') {
      for (const link of synergies.links) {
        const fromRect = getCellRect(this.layout, link.fromCol, link.fromRow);
        const toRect = getCellRect(this.layout, link.toCol, link.toRow);
        const mx = (fromRect.x + fromRect.width / 2 + toRect.x + toRect.width / 2) / 2;
        const my = (fromRect.y + fromRect.height / 2 + toRect.y + toRect.height / 2) / 2;
        const shortLabel =
          link.kind === 'core' ? t(loc, 'badgeCoreSpeed') : localizeLinkLabel(link.label, loc);
        const bw = Math.min(48, Math.max(30, shortLabel.length * 6.5 + 8));
        const bh = 14;
        fillRoundedRect(ctx, { x: mx - bw / 2, y: my - bh / 2, width: bw, height: bh }, 4, 'rgba(8, 13, 26, 0.92)');
        strokeRoundedRect(ctx, { x: mx - bw / 2, y: my - bh / 2, width: bw, height: bh }, 4, link.color, 1);
        ctx.fillStyle = link.color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        drawFittedText(ctx, shortLabel, mx, my + 0.5, bw - 4, 8, '700', 7);
      }
    }

    // Draw Orbiting Energy Blades
    for (const cell of orbitModules) {
      const mod = cell.module!;
      const stats = synergies.statsByCell.get(cellIndex(cell.col, cell.row));
      const bladeCount = mod.tier + (stats?.multiTargets ?? 1);
      for (let b = 0; b < bladeCount; b += 1) {
        const theta = this.state.orbitAngle + (b * Math.PI * 2) / bladeCount + mod.id * 0.7;
        const pos = worldToScreen(
          this.layout,
          Math.cos(theta) * ORBIT_RADIUS,
          Math.sin(theta) * ORBIT_RADIUS,
        );
        ctx.save();
        ctx.translate(pos.x, pos.y);
        ctx.rotate(theta + Math.PI / 2);
        ctx.fillStyle = '#FB7185';
        ctx.beginPath();
        ctx.moveTo(0, -10);
        ctx.lineTo(7, 0);
        ctx.lineTo(0, 10);
        ctx.lineTo(-7, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#FFF1F2';
        ctx.beginPath();
        ctx.arc(0, 0, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Draw Rings FX
    for (const ring of this.state.rings) {
      const pos = worldToScreen(this.layout, ring.x, ring.y);
      const rPx = Math.max(2, ring.radius * arenaScale);
      const alpha = easeOutCubic(clamp(ring.ttlMs / ring.maxTtlMs, 0, 1));
      ctx.save();
      ctx.globalAlpha = alpha * 0.85;
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, rPx, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Draw Beams FX
    for (const beam of this.state.beams) {
      const p1 = worldToScreen(this.layout, beam.x1, beam.y1);
      const p2 = worldToScreen(this.layout, beam.x2, beam.y2);
      const alpha = clamp(beam.ttlMs / beam.maxTtlMs, 0, 1);

      if (beam.style === 'arc') {
        ctx.save();
        ctx.globalAlpha = alpha;
        drawLightningBolt(ctx, p1.x, p1.y, p2.x, p2.y, beam.color, beam.width, beam.id);
        ctx.restore();
      } else {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.globalAlpha = alpha * 0.35;
        ctx.strokeStyle = beam.color;
        ctx.lineWidth = beam.width * 2.4;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();

        ctx.globalAlpha = alpha;
        ctx.strokeStyle = '#F8FAFC';
        ctx.lineWidth = Math.max(1.2, beam.width * 0.65);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Draw Enemies
    for (const enemy of this.state.enemies) {
      const pos = worldToScreen(this.layout, enemy.x, enemy.y);
      drawEnemyGlyph(ctx, enemy, pos.x, pos.y, Math.max(8, enemy.radius * arenaScale), this.state.elapsedMs);
    }

    // Draw Particles
    for (const p of this.state.particles) {
      const pos = worldToScreen(this.layout, p.x, p.y);
      const alpha = clamp(p.ttlMs / p.maxTtlMs, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.fillRect(pos.x - p.size / 2, pos.y - p.size / 2, p.size, p.size);
      ctx.restore();
    }

    // Draw Floating Numbers (crisp dark outline + easeOutBack initial pop bounce!)
    for (const f of this.state.floatingNumbers) {
      const pos = worldToScreen(this.layout, f.x, f.y);
      const lifeRatio = clamp(f.ttlMs / f.maxTtlMs, 0, 1);
      const ageRatio = 1 - lifeRatio;
      const pop = ageRatio < 0.22 ? 0.7 + 0.35 * easeOutBack(ageRatio / 0.22) : 1;
      const alpha = lifeRatio < 0.3 ? lifeRatio / 0.3 : 1;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${Math.max(10, Math.round(13 * f.scale * pop))}px ui-monospace, monospace`;
      ctx.lineWidth = 3;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(8, 13, 26, 0.92)';
      const floatText = localizeRuntimeText(f.text, loc);
      ctx.strokeText(floatText, pos.x, pos.y);
      ctx.fillStyle = f.color;
      ctx.fillText(floatText, pos.x, pos.y);
      ctx.restore();
    }

    // Drop Preview Badge right above hovered target cell
    if (dropPreview && dropPreview.preview.action !== 'invalid') {
      const tRect = getCellRect(this.layout, dropPreview.col, dropPreview.row);
      const badgeLabel =
        dropPreview.preview.action === 'merge'
          ? t(loc, 'badgeMergeTier', { tier: dropPreview.preview.resultingTier ?? 2 })
          : dropPreview.preview.action === 'swap'
            ? t(loc, 'badgeSwap')
            : dropPreview.preview.previewLinks.length > 0
              ? dropPreview.preview.previewLinks
                  .map((l) => localizeLinkLabel(l.label, loc))
                  .slice(0, 2)
                  .join(' ')
              : t(loc, 'badgePlace');
      const badgeW = Math.max(76, Math.min(160, badgeLabel.length * 10 + 18));
      const bx = clamp(tRect.x + tRect.width / 2 - badgeW / 2, arenaRect.x + 8, arenaRect.x + arenaRect.width - badgeW - 8);
      const by = Math.max(arenaRect.y + 8, tRect.y - 28);
      fillRoundedRect(ctx, { x: bx, y: by, width: badgeW, height: 22 }, 6, 'rgba(8, 13, 26, 0.92)');
      strokeRoundedRect(
        ctx,
        { x: bx, y: by, width: badgeW, height: 22 },
        6,
        dropPreview.preview.action === 'merge' ? COLORS.amber : COLORS.cyan,
        1.4,
      );
      ctx.fillStyle = dropPreview.preview.action === 'merge' ? COLORS.amber : COLORS.textPrimary;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      drawFittedText(ctx, badgeLabel, bx + badgeW / 2, by + 11, badgeW - 10, 11, '700', 9);
    }

    // Boss HP Bar & Threat Vignette at top of arena (supports all 5 Bosses!)
    const activeBoss = this.state.enemies.find((e) => e.isBoss);
    if (activeBoss) {
      const bossDef = ENEMY_CATALOG[activeBoss.kind];
      const dangerPulse = 0.45 + 0.45 * Math.sin(this.state.elapsedMs * 0.008);
      drawDangerVignette(ctx, arenaRect, dangerPulse, bossDef.color);

      const bw = Math.min(360, arenaRect.width - 32);
      const bx = arenaCenterX - bw / 2;
      const by = arenaRect.y + 10;
      fillRoundedRect(ctx, { x: bx, y: by, width: bw, height: 24 }, 8, 'rgba(8, 13, 26, 0.92)');
      const totalMax = Math.max(1, activeBoss.maxHp + activeBoss.maxShield);
      const hpW = Math.max(0, (bw - 4) * clamp(activeBoss.hp / totalMax, 0, 1));
      const shieldW = Math.max(0, (bw - 4) * clamp(activeBoss.shield / totalMax, 0, 1));
      if (hpW > 1) {
        fillRoundedRect(ctx, { x: bx + 2, y: by + 2, width: hpW, height: 20 }, 6, bossDef.color);
      }
      if (shieldW > 1) {
        fillRoundedRect(ctx, { x: bx + 2 + hpW, y: by + 2, width: shieldW, height: 20 }, 4, COLORS.cyan);
      }
      strokeRoundedRect(ctx, { x: bx, y: by, width: bw, height: 24 }, 8, bossDef.color, 1.6);
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const bossLoc = getLocalizedEnemy(activeBoss.kind, loc);
      drawFittedText(
        ctx,
        `👑 ${bossLoc.name}  ${activeBoss.hp}${activeBoss.shield > 0 ? t(loc, 'bossShieldTag', { shield: activeBoss.shield }) : ''}`,
        arenaCenterX,
        by + 12,
        bw - 16,
        11,
        '700',
        9,
      );
    } else if (this.state.phase === 'combat' && shieldHpRatio < 0.35) {
      const lowHpPulse = 0.4 + 0.55 * Math.sin(this.state.elapsedMs * 0.01);
      drawDangerVignette(ctx, arenaRect, lowHpPulse, COLORS.coral);
    }

    // Achievement Unlock Toast Notification
    if (this.state.achievementToastMs > 0 && this.state.achievementToastText) {
      const alpha = clamp(this.state.achievementToastMs / 400, 0, 1);
      const tw = Math.min(340, arenaRect.width - 24);
      const tx = arenaCenterX - tw / 2;
      const ty = arenaRect.y + arenaRect.height - 68;
      ctx.save();
      ctx.globalAlpha = alpha;
      fillRoundedRect(ctx, { x: tx, y: ty, width: tw, height: 28 }, 8, 'rgba(8, 13, 26, 0.94)');
      strokeRoundedRect(ctx, { x: tx, y: ty, width: tw, height: 28 }, 8, COLORS.gold, 1.6);
      ctx.fillStyle = COLORS.gold;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      drawFittedText(
        ctx,
        `★ ${localizeRuntimeText(this.state.achievementToastText, loc)}`,
        arenaCenterX,
        ty + 14,
        tw - 16,
        11,
        '700',
        9,
      );
      ctx.restore();
    }

    // Live Coach Feedback Pill (shows merge/link praise or unlinked support warning)
    if (this.state.phase === 'prep' && this.state.coachTipMs > 0 && this.state.coachTipText) {
      const isWarning = this.state.coachTipText.startsWith('提示');
      const alpha = clamp(this.state.coachTipMs / 400, 0, 1);
      const hintW = Math.min(arenaRect.width - 20, 440);
      const hx = arenaCenterX - hintW / 2;
      const hy = arenaRect.y + arenaRect.height - 34;
      ctx.save();
      ctx.globalAlpha = alpha;
      fillRoundedRect(ctx, { x: hx, y: hy, width: hintW, height: 26 }, 8, 'rgba(8, 13, 26, 0.94)');
      strokeRoundedRect(
        ctx,
        { x: hx, y: hy, width: hintW, height: 26 },
        8,
        isWarning ? COLORS.amber : COLORS.emerald,
        1.5,
      );
      ctx.fillStyle = isWarning ? COLORS.amber : COLORS.emerald;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      drawFittedText(
        ctx,
        localizeRuntimeText(this.state.coachTipText, loc),
        arenaCenterX,
        hy + 13,
        hintW - 16,
        11,
        '700',
        9,
      );
      ctx.restore();
    }

    // Wave Banner notification
    if (this.state.waveBannerMs > 0 && this.state.waveBannerText) {
      const alpha = clamp(this.state.waveBannerMs / 350, 0, 1);
      const bw = Math.min(340, arenaRect.width - 28);
      const bx = arenaCenterX - bw / 2;
      const by = arenaRect.y + (activeBoss ? 42 : 14);
      ctx.save();
      ctx.globalAlpha = alpha;
      fillRoundedRect(ctx, { x: bx, y: by, width: bw, height: 30 }, 10, 'rgba(8, 13, 26, 0.9)');
      strokeRoundedRect(ctx, { x: bx, y: by, width: bw, height: 30 }, 10, COLORS.amber, 1.5);
      ctx.fillStyle = COLORS.textPrimary;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      drawFittedText(
        ctx,
        localizeRuntimeText(this.state.waveBannerText, loc),
        arenaCenterX,
        by + 15,
        bw - 16,
        13,
        '700',
        10,
      );
      ctx.restore();
    }

    ctx.restore();
  }

  private renderLeftInspector(
    ctx: Canvas2DContextLike,
    synergies: ReturnType<typeof computeBoardSynergies>,
  ): void {
    const panel = this.layout.leftPanel;
    if (!panel) return;
    const loc = this.prefs.locale;

    drawCanvasPanel(ctx, panel, { fill: COLORS.panel, border: COLORS.border, radius: 14 });

    const padX = panel.x + 14;
    const innerW = panel.width - 28;
    let cursorY = panel.y + 18;

    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    ctx.fillStyle = COLORS.textMuted;
    drawFittedText(ctx, t(loc, 'inspectorTitle'), padX, cursorY, innerW, 11, '700', 10);
    cursorY += 22;

    // Determine inspected item (selected cell, hovered cell, or selected shop card)
    const hoveredCell = hitTestGridCell(this.layout, this.pointerX, this.pointerY);
    const inspectedCell =
      this.selection.type === 'cell'
        ? getCell(this.state.grid, this.selection.col, this.selection.row)
        : hoveredCell
          ? getCell(this.state.grid, hoveredCell.col, hoveredCell.row)
          : undefined;
    const sel = this.selection;
    const inspectedOffer =
      sel.type === 'shop'
        ? this.state.shop.find((o) => o.offerId === sel.offerId)
        : undefined;

    if (inspectedCell?.module) {
      const mod = inspectedCell.module;
      const def = MODULE_CATALOG[mod.kind];
      const modLoc = getLocalizedModule(mod.kind, loc);
      const stats = synergies.statsByCell.get(cellIndex(mod.col, mod.row));

      ctx.fillStyle = def.color;
      drawFittedText(ctx, `${modLoc.name}  LV.${mod.tier}`, padX, cursorY, innerW, 17, '700', 12);
      cursorY += 24;

      ctx.fillStyle = COLORS.textMuted;
      drawFittedText(
        ctx,
        t(loc, 'inspSell', { role: modLoc.roleTag, val: getModuleSellValue(mod.kind, mod.tier) }),
        padX,
        cursorY,
        innerW,
        11,
        '600',
        9,
      );
      cursorY += 20;

      if (def.category === 'weapon' && stats) {
        ctx.fillStyle = COLORS.textPrimary;
        drawFittedText(
          ctx,
          t(loc, 'inspDmgRate', { dmg: Math.round(stats.damage), rate: stats.fireRate.toFixed(2) }),
          padX,
          cursorY,
          innerW,
          12,
          '600',
          9,
        );
        cursorY += 18;
        drawFittedText(
          ctx,
          t(loc, 'inspMultiCrit', { multi: stats.multiTargets, crit: Math.round(stats.critChance * 100) }),
          padX,
          cursorY,
          innerW,
          12,
          '600',
          9,
        );
        cursorY += 18;
        ctx.fillStyle = COLORS.emerald;
        drawFittedText(ctx, t(loc, 'inspEstDps', { dps: stats.estimatedDps }), padX, cursorY, innerW, 13, '700', 10);
        cursorY += 22;
      } else if (mod.kind === 'bank' && stats) {
        ctx.fillStyle = COLORS.gold;
        drawFittedText(ctx, t(loc, 'inspBankYield', { val: stats.bankYield }), padX, cursorY, innerW, 13, '700', 10);
        cursorY += 22;
      } else if (mod.kind === 'capacitor' && stats) {
        ctx.fillStyle = COLORS.violet;
        drawFittedText(
          ctx,
          t(loc, 'inspCapCharge', {
            cur: mod.chargeCount,
            max: stats.capacitorThreshold,
            dmg: Math.round(stats.capacitorNovaDamage),
          }),
          padX,
          cursorY,
          innerW,
          12,
          '700',
          9,
        );
        cursorY += 22;
      }

      if (stats && stats.incomingLinks.length > 0) {
        ctx.fillStyle = COLORS.amber;
        drawFittedText(
          ctx,
          t(loc, 'inspLinked', {
            links: stats.incomingLinks.map((l) => localizeLinkLabel(l.label, loc)).join(' / '),
          }),
          padX,
          cursorY,
          innerW,
          11,
          '600',
          9,
        );
        cursorY += 20;
      }
    } else if (inspectedOffer) {
      const def = MODULE_CATALOG[inspectedOffer.kind];
      const modLoc = getLocalizedModule(inspectedOffer.kind, loc);
      ctx.fillStyle = def.color;
      drawFittedText(
        ctx,
        `${modLoc.name} LV.${inspectedOffer.tier} (⚡${inspectedOffer.cost})`,
        padX,
        cursorY,
        innerW,
        16,
        '700',
        11,
      );
      cursorY += 24;
      ctx.fillStyle = COLORS.textPrimary;
      const descLines = wrapCanvasText(ctx, modLoc.description, innerW, 11, '400');
      for (const line of descLines.slice(0, 3)) {
        drawFittedText(ctx, line, padX, cursorY, innerW, 11, '400', 9);
        cursorY += 17;
      }
      ctx.fillStyle = COLORS.cyan;
      drawFittedText(ctx, t(loc, 'inspectorClickToPlace'), padX, cursorY + 4, innerW, 11, '600', 9);
      cursorY += 26;
    } else {
      ctx.fillStyle = COLORS.textPrimary;
      drawFittedText(ctx, t(loc, 'inspectorEmptyTitle'), padX, cursorY, innerW, 12, '600', 10);
      cursorY += 22;
      ctx.fillStyle = COLORS.textMuted;
      drawFittedText(ctx, t(loc, 'inspectorTip1'), padX, cursorY, innerW, 11, '400', 9);
      cursorY += 18;
      drawFittedText(ctx, t(loc, 'inspectorTip2'), padX, cursorY, innerW, 11, '400', 9);
      cursorY += 18;
      drawFittedText(ctx, t(loc, 'inspectorTip3'), padX, cursorY, innerW, 11, '400', 9);
      cursorY += 24;
    }

    // Divider
    const protoStartY = Math.max(cursorY + 12, panel.y + 185);
    ctx.strokeStyle = COLORS.border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padX, protoStartY);
    ctx.lineTo(padX + innerW, protoStartY);
    ctx.stroke();

    // Active Protocols List
    let py = protoStartY + 14;
    const entries = Object.entries(this.state.activeProtocols);
    ctx.fillStyle = COLORS.textMuted;
    drawFittedText(ctx, t(loc, 'inspectorActiveProtocols', { n: entries.length }), padX, py, innerW, 11, '700', 10);
    py += 22;

    if (entries.length === 0) {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
      drawFittedText(ctx, t(loc, 'inspectorNoProtocols'), padX, py, innerW, 11, '400', 9);
    } else {
      const maxY = panel.y + panel.height - 46;
      for (const [pid, stacks] of entries) {
        if (py > maxY) break;
        const pdef = getProtocolById(pid);
        if (!pdef) continue;
        const pLoc = getLocalizedProtocol(pid, loc);
        fillRoundedRect(ctx, { x: padX, y: py, width: innerW, height: 28 }, 7, COLORS.surface);
        strokeRoundedRect(ctx, { x: padX, y: py, width: innerW, height: 28 }, 7, pdef.accent, 1);
        ctx.fillStyle = pdef.accent;
        drawFittedText(ctx, `${pLoc.name}${stacks > 1 ? ` ×${stacks}` : ''}`, padX + 8, py + 7, innerW - 16, 11, '700', 9);
        py += 34;
      }
    }

    // Breaker status footer
    const footY = panel.y + panel.height - 28;
    ctx.fillStyle = this.state.breakerAvailable ? COLORS.emerald : COLORS.textMuted;
    drawFittedText(
      ctx,
      this.state.breakerAvailable ? t(loc, 'inspectorBreakerReady') : t(loc, 'inspectorBreakerUsed'),
      padX,
      footY,
      innerW,
      11,
      '600',
      9,
    );

    ctx.restore();
  }

  private renderRightShopPanel(ctx: Canvas2DContextLike): void {
    const panel = this.layout.rightPanel;
    if (!panel) return;
    const loc = this.prefs.locale;

    drawCanvasPanel(ctx, panel, { fill: COLORS.panel, border: COLORS.border, radius: 14 });
    const padX = panel.x + 12;
    const innerW = panel.width - 24;

    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = COLORS.textPrimary;
    drawFittedText(ctx, t(loc, 'shopTitle'), padX, panel.y + 14, innerW, 15, '700', 12);

    ctx.fillStyle = this.state.wave % 4 === 0 ? COLORS.coral : COLORS.textMuted;
    const waveHint =
      this.state.wave % 4 === 0
        ? t(loc, 'shopBossWarn', { w: this.state.wave })
        : t(loc, 'shopLaneHint', { w: this.state.wave, lanes: this.state.nextWaveLanes.length });
    drawFittedText(ctx, waveHint, padX, panel.y + 38, innerW, 11, '600', 9);

    if (this.state.nextWaveEnemyHpMult > 1) {
      ctx.fillStyle = COLORS.amber;
      drawFittedText(
        ctx,
        t(loc, 'shopContractWarn', { mult: this.state.nextWaveEnemyHpMult.toFixed(2) }),
        padX,
        panel.y + 56,
        innerW,
        10,
        '700',
        9,
      );
    }

    // 3 Shop Cards
    for (let i = 0; i < 3; i += 1) {
      this.renderShopCard(ctx, i, false);
    }

    // High-Voltage Expand (Steam/Web) or Platform Ad Expand (WeChat only via host.getAdLabel)
    const isEarlyGuide = this.state.phase === 'prep' && this.state.onboardingStep < 2;
    ctx.save();
    if (isEarlyGuide) ctx.globalAlpha = 0.28;
    const expandLabel =
      COMPILE_ALLOW_ADS && this.state.isAdEnabled
        ? (this.host.getAdLabel?.('expand', this.state.highVoltageUsesLeft, loc) ??
          t(loc, 'btnExpandShort', { n: this.state.highVoltageUsesLeft }))
        : t(loc, 'btnExpandSteam', { n: this.state.highVoltageUsesLeft });
    drawCanvasButton(
      ctx,
      {
        id: 'expand-contract',
        label: expandLabel,
        rect: this.layout.expandContractBtn,
        accent: this.state.highVoltageUsesLeft > 0 ? COLORS.violet : COLORS.border,
      },
      {
        hovered:
          this.state.phase === 'prep' &&
          this.state.highVoltageUsesLeft > 0 &&
          pointInRect(this.pointerX, this.pointerY, this.layout.expandContractBtn),
        pressed: false,
      },
    );

    // Reroll & Sell buttons
    const rerollCost = getRerollCost(this.state.rerollsThisWave);
    drawCanvasButton(
      ctx,
      {
        id: 'reroll',
        label:
          rerollCost === 0
            ? t(loc, 'btnRerollFree')
            : t(loc, 'btnRerollCost', { cost: rerollCost }),
        rect: this.layout.rerollBtn,
        accent: COLORS.amber,
      },
      {
        hovered:
          this.state.phase === 'prep' &&
          pointInRect(this.pointerX, this.pointerY, this.layout.rerollBtn),
        pressed: false,
      },
    );

    const canSell =
      this.selection.type === 'cell' || (this.drag?.active && this.drag.source.type === 'cell');
    const sellHover = canSell && pointInRect(this.pointerX, this.pointerY, this.layout.sellBtn);
    drawCanvasButton(
      ctx,
      {
        id: 'sell',
        label: canSell ? t(loc, 'btnSellActive') : t(loc, 'btnSellIdle'),
        rect: this.layout.sellBtn,
        accent: canSell ? COLORS.coral : COLORS.border,
      },
      { hovered: Boolean(sellHover), pressed: false },
    );
    ctx.restore();

    // Primary Start Wave button (Vibrant Arcade Gradient CTA!)
    const isPrep = this.state.phase === 'prep';
    const startWaveHover = isPrep && pointInRect(this.pointerX, this.pointerY, this.layout.startWaveBtn);
    drawCanvasButton(
      ctx,
      {
        id: 'start-wave',
        label: isPrep
          ? t(loc, 'btnStartWave', { w: this.state.wave })
          : t(loc, 'btnInCombat', { w: this.state.wave }),
        rect: this.layout.startWaveBtn,
        accent: isPrep ? COLORS.cyan : COLORS.emerald,
        glow: isPrep,
        variant: isPrep ? 'primary' : 'secondary',
      },
      {
        hovered: startWaveHover,
        pressed: startWaveHover && this.pointerDown,
        pulse: 0.5 + 0.5 * Math.sin(this.state.elapsedMs * 0.006),
      },
    );

    ctx.restore();
  }

  private renderShopCard(ctx: Canvas2DContextLike, idx: number, compact: boolean): void {
    const rect = this.layout.shopCards[idx]!;
    const lockRect = this.layout.shopLockBtns[idx]!;
    const offer = this.state.shop[idx];
    const loc = this.prefs.locale;
    const isGuiding = this.state.phase === 'prep' && this.state.onboardingStep < 3;
    const isDimmedByGuide =
      isGuiding &&
      ((this.state.onboardingStep === 0 && offer?.kind !== 'laser') ||
        (this.state.onboardingStep === 1 && offer?.kind !== 'prism'));

    if (!offer || offer.purchased) {
      fillRoundedRect(ctx, rect, 12, 'rgba(19, 31, 61, 0.45)');
      strokeRoundedRect(ctx, rect, 12, 'rgba(53, 77, 125, 0.35)', 1);
      ctx.fillStyle = 'rgba(165, 180, 212, 0.42)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      drawFittedText(ctx, t(loc, 'shopDeployed'), rect.x + rect.width / 2, rect.y + rect.height / 2, rect.width - 12, 12, '600', 9);
      return;
    }

    const def = MODULE_CATALOG[offer.kind];
    const modLoc = getLocalizedModule(offer.kind, loc);
    const affordable = this.state.credits >= offer.cost;
    const isSelected = this.selection.type === 'shop' && this.selection.offerId === offer.offerId;
    const hovered = pointInRect(this.pointerX, this.pointerY, rect);
    const mergeTargets = findMergeTargetsOnBoard(this.state, offer.kind, offer.tier);
    const canMerge = mergeTargets.length > 0;
    const catBg =
      def.category === 'weapon'
        ? 'rgba(56, 189, 248, 0.22)'
        : def.kind === 'bank'
          ? 'rgba(250, 204, 21, 0.24)'
          : 'rgba(245, 158, 11, 0.24)';
    const catFg =
      def.category === 'weapon'
        ? COLORS.cyan
        : def.kind === 'bank'
          ? COLORS.gold
          : COLORS.amber;

    ctx.save();
    if (isDimmedByGuide) {
      ctx.globalAlpha = 0.42;
    }

    fillRoundedRect(ctx, rect, 12, isSelected ? '#253C6B' : hovered ? '#223661' : COLORS.surface);
    strokeRoundedRect(
      ctx,
      rect,
      12,
      isSelected ? COLORS.cyan : offer.locked || canMerge ? COLORS.amber : hovered ? def.color : COLORS.border,
      isSelected ? 2.4 : offer.locked || canMerge ? 2.0 : 1.3,
    );

    if (!compact) {
      // Landscape card layout: icon on left, [Category] + Name + plain 1-line effect + Price & Merge badge
      const iconCx = rect.x + 30;
      const iconCy = rect.y + rect.height / 2;
      drawModuleGlyph(ctx, offer.kind, offer.tier, iconCx, iconCy, 19, {
        elapsedMs: this.state.elapsedMs,
        alpha: affordable ? 1 : 0.45,
        showPips: offer.tier > 1,
      });

      const tx = rect.x + 56;
      const maxTw = rect.width - 102;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';

      // Category pill [武器] / [WPN]
      const catW = 34;
      fillRoundedRect(ctx, { x: tx, y: rect.y + 10, width: catW, height: 17 }, 5, catBg);
      ctx.fillStyle = catFg;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      drawFittedText(ctx, modLoc.categoryLabel, tx + catW / 2, rect.y + 18.5, catW - 4, 10, '700', 7);

      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = affordable ? COLORS.textPrimary : COLORS.textMuted;
      drawFittedText(
        ctx,
        `${modLoc.name}${offer.tier > 1 ? ` L${offer.tier}` : ''}`,
        tx + catW + 6,
        rect.y + 11,
        Math.max(40, maxTw - catW - 6),
        14,
        '700',
        10,
      );

      // Plain-language 1-line summary
      ctx.fillStyle = COLORS.textMuted;
      drawFittedText(ctx, modLoc.plainSummary, tx, rect.y + 34, rect.width - 66, 11, '600', 8);

      // Bottom row: Cost + Live "★合体!" badge
      ctx.fillStyle = affordable ? COLORS.gold : COLORS.coral;
      drawFittedText(ctx, `⚡${offer.cost}`, tx, rect.y + rect.height - 23, 62, 13, '700', 10);

      if (canMerge) {
        const badgeRect: Rect = {
          x: rect.x + rect.width - 78,
          y: rect.y + rect.height - 26,
          width: 68,
          height: 19,
        };
        fillRoundedRect(ctx, badgeRect, 6, COLORS.amber);
        ctx.fillStyle = '#140B02';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        drawFittedText(ctx, t(loc, 'badgeMergeFull'), badgeRect.x + badgeRect.width / 2, badgeRect.y + 9.5, 62, 10, '700', 7);
      }
    } else {
      // Portrait compact card layout: clean big turret glyph + name + short role + gold price (zero badge clutter!)
      drawModuleGlyph(ctx, offer.kind, offer.tier, rect.x + rect.width / 2, rect.y + 27, 16, {
        elapsedMs: this.state.elapsedMs,
        alpha: affordable ? 1 : 0.45,
        showPips: false,
      });

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = affordable ? COLORS.textPrimary : COLORS.textMuted;
      drawFittedText(
        ctx,
        canMerge
          ? `${modLoc.shortName} ${t(loc, 'badgeMergeShort')}`
          : `${modLoc.shortName}${offer.tier > 1 ? ` L${offer.tier}` : ''}`,
        rect.x + rect.width / 2,
        rect.y + rect.height - 39,
        rect.width - 8,
        12,
        '700',
        8,
      );
      ctx.fillStyle = canMerge ? COLORS.amber : def.color;
      drawFittedText(
        ctx,
        modLoc.roleTag,
        rect.x + rect.width / 2,
        rect.y + rect.height - 25,
        rect.width - 8,
        10,
        '600',
        7,
      );
      ctx.fillStyle = affordable ? COLORS.gold : COLORS.coral;
      drawFittedText(
        ctx,
        `⚡${offer.cost}`,
        rect.x + rect.width / 2,
        rect.y + rect.height - 11,
        rect.width - 10,
        12,
        '700',
        9,
      );
    }

    // Lock mini badge (hidden during onboarding so beginners aren't confused!)
    if (!isGuiding) {
      fillRoundedRect(ctx, lockRect, 6, offer.locked ? COLORS.amber : 'rgba(12, 20, 43, 0.7)');
      strokeRoundedRect(ctx, lockRect, 6, offer.locked ? COLORS.amber : COLORS.border, 1);
      ctx.fillStyle = offer.locked ? '#140B02' : COLORS.textMuted;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      drawFittedText(
        ctx,
        offer.locked ? t(loc, 'shopLock') : t(loc, 'shopKeep'),
        lockRect.x + lockRect.width / 2,
        lockRect.y + lockRect.height / 2,
        lockRect.width - 4,
        10,
        '700',
        7,
      );
    }

    ctx.restore();
  }

  private renderMobileContextBar(
    ctx: Canvas2DContextLike,
    synergies: ReturnType<typeof computeBoardSynergies>,
  ): void {
    const bar = this.layout.contextBar;
    if (!bar) return;
    const loc = this.prefs.locale;
    const pCount = Object.values(this.state.activeProtocols).reduce((a, b) => a + b, 0);
    const canSell = this.selection.type === 'cell';

    drawCanvasPanel(ctx, bar, { fill: COLORS.panel, border: COLORS.border, radius: 11 });

    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const midY = bar.y + bar.height / 2;
    const rightBound =
      pCount > 0 && this.layout.protocolToggleBtn
        ? this.layout.protocolToggleBtn.x
        : canSell
          ? this.layout.sellBtn.x
          : bar.x + bar.width;
    const textMaxW = Math.max(80, rightBound - bar.x - 18);

    let summary = t(loc, 'ctxSummary', { dps: synergies.totalEstimatedDps, score: this.state.score });
    let color = COLORS.textPrimary;

    if (this.selection.type === 'cell') {
      const cell = getCell(this.state.grid, this.selection.col, this.selection.row);
      if (cell?.module) {
        const def = MODULE_CATALOG[cell.module.kind];
        const modLoc = getLocalizedModule(cell.module.kind, loc);
        const st = synergies.statsByCell.get(cellIndex(cell.col, cell.row));
        summary = `${modLoc.shortName} LV.${cell.module.tier} • ${st?.estimatedDps ? `${t(loc, 'topDps', { dps: st.estimatedDps })}` : modLoc.roleTag}`;
        color = def.color;
      }
    } else if (this.selection.type === 'shop') {
      const offerId = this.selection.offerId;
      const offer = this.state.shop.find((o) => o.offerId === offerId);
      if (offer) {
        const modLoc = getLocalizedModule(offer.kind, loc);
        summary = t(loc, 'ctxSelectedShop', { name: modLoc.name });
        color = COLORS.cyan;
      }
    }

    ctx.fillStyle = color;
    drawFittedText(ctx, summary, bar.x + 12, midY, textMaxW, 11, '700', 8);

    // Protocols toggle pill: ONLY visible once player actually owns at least 1 upgrade!
    if (pCount > 0 && this.layout.protocolToggleBtn) {
      const pr = this.layout.protocolToggleBtn;
      fillRoundedRect(ctx, pr, 8, COLORS.surface);
      strokeRoundedRect(ctx, pr, 8, COLORS.violet, 1.2);
      ctx.fillStyle = COLORS.violet;
      ctx.textAlign = 'center';
      drawFittedText(ctx, t(loc, 'btnProtocolsShort', { n: pCount }), pr.x + pr.width / 2, pr.y + pr.height / 2, pr.width - 6, 10, '700', 8);
    }

    // Sell pill: ONLY visible when a placed module is actually selected!
    if (canSell) {
      const sr = this.layout.sellBtn;
      fillRoundedRect(ctx, sr, 8, 'rgba(251, 113, 133, 0.25)');
      strokeRoundedRect(ctx, sr, 8, COLORS.coral, 1.3);
      ctx.fillStyle = COLORS.coral;
      ctx.textAlign = 'center';
      drawFittedText(ctx, t(loc, 'btnSellShort'), sr.x + sr.width / 2, sr.y + sr.height / 2, sr.width - 6, 11, '700', 8);
    }

    ctx.restore();
  }

  private renderMobileBottomDock(ctx: Canvas2DContextLike): void {
    const dock = this.layout.bottomDock;
    if (!dock) return;
    const loc = this.prefs.locale;
    const isEarlyGuide = this.state.phase === 'prep' && this.state.onboardingStep < 2;

    drawCanvasPanel(ctx, dock, { fill: COLORS.panel, border: COLORS.border, radius: 16 });
    for (let i = 0; i < 3; i += 1) {
      this.renderShopCard(ctx, i, true);
    }

    ctx.save();
    if (isEarlyGuide) ctx.globalAlpha = 0.26;
    const rerollCost = getRerollCost(this.state.rerollsThisWave);
    drawCanvasButton(
      ctx,
      {
        id: 'm-reroll',
        label:
          rerollCost === 0
            ? t(loc, 'btnRerollFreeShort')
            : t(loc, 'btnRerollCostShort', { cost: rerollCost }),
        rect: this.layout.rerollBtn,
        accent: COLORS.amber,
        variant: 'secondary',
      },
      { hovered: false, pressed: false },
    );

    const mobileExpandLabel =
      COMPILE_ALLOW_ADS && this.state.isAdEnabled
        ? (this.host.getAdLabel?.('expand', this.state.highVoltageUsesLeft, loc) ??
          t(loc, 'btnExpandShort', { n: this.state.highVoltageUsesLeft }))
        : t(loc, 'btnExpandShort', { n: this.state.highVoltageUsesLeft });
    drawCanvasButton(
      ctx,
      {
        id: 'm-expand',
        label: mobileExpandLabel,
        rect: this.layout.expandContractBtn,
        accent: this.state.highVoltageUsesLeft > 0 ? COLORS.violet : COLORS.border,
        variant: 'secondary',
      },
      { hovered: false, pressed: false },
    );
    ctx.restore();

    const isPrep = this.state.phase === 'prep';
    drawCanvasButton(
      ctx,
      {
        id: 'm-start',
        label: isPrep
          ? t(loc, 'btnStartWaveShort', { w: this.state.wave })
          : t(loc, 'btnInCombatShort'),
        rect: this.layout.startWaveBtn,
        accent: isPrep ? COLORS.cyan : COLORS.emerald,
        glow: isPrep && !isEarlyGuide,
        variant: isPrep ? 'primary' : 'secondary',
      },
      { hovered: false, pressed: false, pulse: 0.5 + 0.5 * Math.sin(this.state.elapsedMs * 0.006) },
    );
  }

  private renderDragGhost(ctx: Canvas2DContextLike): void {
    if (!this.drag?.active) return;

    let kind: ModuleKind | null = null;
    let tier: 1 | 2 | 3 | 4 = 1;
    const dragSource = this.drag.source;
    if (dragSource.type === 'shop') {
      const offerId = dragSource.offerId;
      const offer = this.state.shop.find((o) => o.offerId === offerId);
      if (offer) {
        kind = offer.kind;
        tier = offer.tier;
      }
    } else {
      const cell = getCell(this.state.grid, dragSource.col, dragSource.row);
      if (cell?.module) {
        kind = cell.module.kind;
        tier = cell.module.tier;
      }
    }

    if (!kind) return;
    drawModuleGlyph(ctx, kind, tier, this.drag.currentX, this.drag.currentY, this.layout.cellSize * 0.4, {
      elapsedMs: this.state.elapsedMs,
      alpha: 0.92,
    });
  }

  private getActiveSourceModule(): {
    readonly kind: ModuleKind;
    readonly tier: ModuleTier;
    readonly fromCol?: number;
    readonly fromRow?: number;
  } | null {
    if (this.drag?.active) {
      const s = this.drag.source;
      if (s.type === 'shop') {
        const offerId = s.offerId;
        const offer = this.state.shop.find((o) => o.offerId === offerId && !o.purchased);
        return offer ? { kind: offer.kind, tier: offer.tier } : null;
      }
      const cell = getCell(this.state.grid, s.col, s.row);
      return cell?.module
        ? { kind: cell.module.kind, tier: cell.module.tier, fromCol: s.col, fromRow: s.row }
        : null;
    }

    if (this.selection.type === 'shop') {
      const offerId = this.selection.offerId;
      const offer = this.state.shop.find((o) => o.offerId === offerId && !o.purchased);
      return offer ? { kind: offer.kind, tier: offer.tier } : null;
    }

    if (this.selection.type === 'cell') {
      const cell = getCell(this.state.grid, this.selection.col, this.selection.row);
      return cell?.module
        ? {
            kind: cell.module.kind,
            tier: cell.module.tier,
            fromCol: this.selection.col,
            fromRow: this.selection.row,
          }
        : null;
    }

    // Also highlight smart targets when simply hovering a shop card on PC!
    for (let i = 0; i < this.layout.shopCards.length; i += 1) {
      const rect = this.layout.shopCards[i]!;
      const offer = this.state.shop[i];
      if (offer && !offer.purchased && pointInRect(this.pointerX, this.pointerY, rect)) {
        return { kind: offer.kind, tier: offer.tier };
      }
    }

    return null;
  }

  private getOnboardingStep1TargetCell(): GridCell | undefined {
    const prismIdx = this.state.shop.findIndex((o) => !o.purchased && o.kind === 'prism');
    if (prismIdx < 0) return undefined;
    let adjEmpty = getCell(this.state.grid, 1, 1);
    if (adjEmpty && !adjEmpty.module && adjEmpty.unlocked) {
      return adjEmpty;
    }
    const weaponCell = this.state.grid.find(
      (c) => c.module && MODULE_CATALOG[c.module.kind].category === 'weapon',
    );
    if (!weaponCell) return undefined;
    for (const [dc, dr] of ORTHOGONAL_DIRS) {
      const cand = getCell(this.state.grid, weaponCell.col + dc, weaponCell.row + dr);
      if (cand && cand.unlocked && !cand.isCore && !cand.module) {
        return cand;
      }
    }
    return undefined;
  }

  private getOnboardingSkipRect(): Rect | null {
    if (this.state.phase !== 'prep' || this.state.onboardingStep >= 3) {
      return null;
    }
    const { arenaRect } = this.layout;
    const bw = Math.min(arenaRect.width - 20, 500);
    const bx = arenaRect.x + (arenaRect.width - bw) / 2;
    const by = arenaRect.y + 10;
    return { x: bx + bw - 48, y: by + 5, width: 42, height: 22 };
  }

  private renderOnboardingOverlay(ctx: Canvas2DContextLike, totalDps: number): void {
    if (this.state.phase !== 'prep' || this.state.onboardingStep >= 3) {
      return;
    }

    const { arenaRect } = this.layout;
    const loc = this.prefs.locale;
    const pulse = 0.55 + 0.45 * Math.sin(this.state.elapsedMs * 0.008);
    const step = this.state.onboardingStep;

    let stepTitle = '';
    let accent = COLORS.amber;

    ctx.save();

    if (step === 0) {
      const shopDir =
        this.layout.mode === 'landscape' ? t(loc, 'guideDirRight') : t(loc, 'guideDirBottom');
      stepTitle = t(loc, 'guideStep1', { dir: shopDir });
      const laserIdx = this.state.shop.findIndex((o) => !o.purchased && o.kind === 'laser');
      const laserCell = this.state.grid.find((c) => c.module?.kind === 'laser');
      if (laserIdx >= 0 && laserCell) {
        const cardRect = this.layout.shopCards[laserIdx]!;
        const targetRect = getCellRect(this.layout, laserCell.col, laserCell.row);
        strokeRoundedRect(ctx, cardRect, 10, COLORS.amber, 2.5 + pulse * 1.2);
        strokeRoundedRect(ctx, targetRect, 8, COLORS.amber, 2.5 + pulse * 1.2);

        const startX =
          this.layout.mode === 'landscape' ? cardRect.x : cardRect.x + cardRect.width / 2;
        const startY =
          this.layout.mode === 'landscape' ? cardRect.y + cardRect.height / 2 : cardRect.y;
        const endX =
          this.layout.mode === 'landscape'
            ? targetRect.x + targetRect.width
            : targetRect.x + targetRect.width / 2;
        const endY =
          this.layout.mode === 'landscape'
            ? targetRect.y + targetRect.height / 2
            : targetRect.y + targetRect.height;

        drawGuideArrow(ctx, startX, startY, endX, endY, COLORS.amber, this.state.elapsedMs);
      }
    } else if (step === 1) {
      stepTitle = t(loc, 'guideStep2');
      const prismIdx = this.state.shop.findIndex((o) => !o.purchased && o.kind === 'prism');
      const adjEmpty = this.getOnboardingStep1TargetCell();
      if (prismIdx >= 0 && adjEmpty) {
        const cardRect = this.layout.shopCards[prismIdx]!;
        const targetRect = getCellRect(this.layout, adjEmpty.col, adjEmpty.row);
        strokeRoundedRect(ctx, cardRect, 10, COLORS.amber, 2.5 + pulse * 1.2);
        fillRoundedRect(
          ctx,
          { x: targetRect.x + 3, y: targetRect.y + 3, width: targetRect.width - 6, height: targetRect.height - 6 },
          8,
          `rgba(245, 158, 11, ${(0.14 + pulse * 0.14).toFixed(2)})`,
        );
        strokeRoundedRect(ctx, targetRect, 8, COLORS.amber, 2.5 + pulse * 1.2);
        ctx.fillStyle = COLORS.amber;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        drawFittedText(
          ctx,
          t(loc, 'hintPutHere'),
          targetRect.x + targetRect.width / 2,
          targetRect.y + targetRect.height / 2,
          targetRect.width - 8,
          11,
          '700',
          8,
        );

        const startX =
          this.layout.mode === 'landscape' ? cardRect.x : cardRect.x + cardRect.width / 2;
        const startY =
          this.layout.mode === 'landscape' ? cardRect.y + cardRect.height / 2 : cardRect.y;
        const endX =
          this.layout.mode === 'landscape'
            ? targetRect.x + targetRect.width
            : targetRect.x + targetRect.width / 2;
        const endY =
          this.layout.mode === 'landscape'
            ? targetRect.y + targetRect.height / 2
            : targetRect.y + targetRect.height;

        drawGuideArrow(ctx, startX, startY, endX, endY, COLORS.amber, this.state.elapsedMs);
      }
    } else if (step === 2) {
      accent = COLORS.cyan;
      stepTitle = t(loc, 'guideStep3', { dps: totalDps });
      const btn = this.layout.startWaveBtn;
      strokeRoundedRect(
        ctx,
        { x: btn.x - 2, y: btn.y - 2, width: btn.width + 4, height: btn.height + 4 },
        14,
        COLORS.cyan,
        2.5 + pulse * 1.5,
      );
      if (this.layout.mode === 'landscape') {
        drawGuideArrow(
          ctx,
          arenaRect.x + arenaRect.width - 24,
          btn.y + btn.height / 2,
          btn.x - 6,
          btn.y + btn.height / 2,
          COLORS.cyan,
          this.state.elapsedMs,
        );
      } else {
        drawGuideArrow(
          ctx,
          btn.x + btn.width / 2,
          arenaRect.y + arenaRect.height - 20,
          btn.x + btn.width / 2,
          btn.y - 6,
          COLORS.cyan,
          this.state.elapsedMs,
        );
      }
    }

    // Crisp Mission Banner at top of Arena + Skip pill
    if (stepTitle) {
      const bw = Math.min(arenaRect.width - 20, 500);
      const bx = arenaRect.x + (arenaRect.width - bw) / 2;
      const by = arenaRect.y + 10;
      const bh = 32;
      fillRoundedRect(ctx, { x: bx, y: by, width: bw, height: bh }, 10, 'rgba(8, 13, 26, 0.94)');
      strokeRoundedRect(ctx, { x: bx, y: by, width: bw, height: bh }, 10, accent, 1.8);

      ctx.fillStyle = COLORS.textPrimary;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      drawFittedText(ctx, stepTitle, bx + 12, by + bh / 2, bw - 68, 12, '700', 8);

      const skipRect = this.getOnboardingSkipRect();
      if (skipRect) {
        fillRoundedRect(ctx, skipRect, 6, COLORS.surface);
        strokeRoundedRect(ctx, skipRect, 6, COLORS.border, 1);
        ctx.fillStyle = COLORS.textMuted;
        ctx.textAlign = 'center';
        drawFittedText(ctx, t(loc, 'guideSkip'), skipRect.x + skipRect.width / 2, skipRect.y + skipRect.height / 2, 36, 10, '600', 7);
      }
    }

    ctx.restore();
  }

  private renderMobileProtocolsModal(ctx: Canvas2DContextLike): void {
    const { width, height } = this.viewport;
    const loc = this.prefs.locale;
    ctx.save();
    ctx.fillStyle = 'rgba(4, 8, 18, 0.8)';
    ctx.fillRect(0, 0, width, height);

    const mw = Math.min(340, width - 32);
    const mh = Math.min(420, height - 120);
    const mx = (width - mw) / 2;
    const my = (height - mh) / 2;
    drawCanvasPanel(ctx, { x: mx, y: my, width: mw, height: mh }, { fill: COLORS.panel, border: COLORS.violet, radius: 14 });

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = COLORS.textPrimary;
    drawFittedText(ctx, t(loc, 'mobileProtocolsHeader'), mx + mw / 2, my + 16, mw - 24, 14, '700', 10);

    const entries = Object.entries(this.state.activeProtocols);
    let y = my + 48;
    ctx.textAlign = 'left';
    if (entries.length === 0) {
      ctx.fillStyle = COLORS.textMuted;
      drawFittedText(ctx, t(loc, 'mobileProtocolsEmpty'), mx + 18, y, mw - 36, 12, '400', 9);
    } else {
      for (const [pid, stacks] of entries) {
        if (y > my + mh - 42) break;
        const pdef = getProtocolById(pid);
        if (!pdef) continue;
        const pLoc = getLocalizedProtocol(pid, loc);
        fillRoundedRect(ctx, { x: mx + 14, y, width: mw - 28, height: 42 }, 8, COLORS.surface);
        strokeRoundedRect(ctx, { x: mx + 14, y, width: mw - 28, height: 42 }, 8, pdef.accent, 1);
        ctx.fillStyle = pdef.accent;
        drawFittedText(ctx, `${pLoc.name}${stacks > 1 ? ` ×${stacks}` : ''}`, mx + 24, y + 6, mw - 48, 12, '700', 9);
        ctx.fillStyle = COLORS.textMuted;
        drawFittedText(ctx, pLoc.description, mx + 24, y + 23, mw - 48, 10, '400', 8);
        y += 48;
      }
    }
    ctx.restore();
  }

  private renderDraftOverlay(ctx: Canvas2DContextLike): void {
    const { width, height } = this.viewport;
    const loc = this.prefs.locale;
    const anim = clamp(this.draftAnimMs / 300, 0, 1);
    ctx.save();
    ctx.fillStyle = `rgba(4, 8, 18, ${(0.84 * easeOutCubic(anim)).toFixed(2)})`;
    ctx.fillRect(0, 0, width, height);

    const firstCard = this.layout.draftCardRects[0]!;
    const isPortrait = this.layout.mode === 'portrait';
    ctx.globalAlpha = clamp(anim * 1.5, 0, 1);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = COLORS.emerald;
    drawFittedText(
      ctx,
      t(loc, 'draftTitle', { w: this.state.wave }),
      width / 2,
      firstCard.y - (isPortrait ? 14 : 26),
      width - 36,
      isPortrait ? 19 : 24,
      '700',
      13,
    );
    if (!isPortrait) {
      ctx.fillStyle = COLORS.textMuted;
      drawFittedText(
        ctx,
        t(loc, 'draftSubtitle'),
        width / 2,
        firstCard.y - 8,
        width - 36,
        12,
        '600',
        9,
      );
    }

    for (let i = 0; i < this.layout.draftCardRects.length; i += 1) {
      const baseRect = this.layout.draftCardRects[i]!;
      const pid = this.state.draftChoices[i];
      const pdef = pid ? getProtocolById(pid) : undefined;
      if (!pdef || !pid) continue;
      const pLoc = getLocalizedProtocol(pid, loc);

      const cardAnim = clamp((this.draftAnimMs - i * 45) / 220, 0, 1);
      const slideY = (1 - easeOutBack(cardAnim)) * 18;
      const hovered = pointInRect(this.pointerX, this.pointerY, baseRect);
      const liftY = hovered ? (this.pointerDown ? 1 : -3) : 0;
      const rect: Rect = {
        x: baseRect.x,
        y: baseRect.y + slideY + liftY,
        width: baseRect.width,
        height: baseRect.height,
      };

      ctx.save();
      ctx.globalAlpha = clamp(cardAnim * 1.4, 0, 1);
      fillRoundedRect(ctx, rect, 16, hovered ? '#243963' : COLORS.panel);
      strokeRoundedRect(ctx, rect, 16, hovered ? pdef.accent : COLORS.border, hovered ? 2.4 : 1.5);

      const isCompactCard = rect.height < 110;
      // Top accent strip
      fillRoundedRect(ctx, { x: rect.x + 12, y: rect.y + (isCompactCard ? 8 : 10), width: 64, height: isCompactCard ? 19 : 22 }, 7, pdef.accent);
      ctx.fillStyle = '#061526';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      drawFittedText(ctx, pLoc.tag, rect.x + 44, rect.y + (isCompactCard ? 17.5 : 21), 58, 10, '700', 7);

      // Hide desktop [1][2][3] shortcut hints on mobile touchscreens!
      if (!isPortrait) {
        ctx.fillStyle = COLORS.textMuted;
        ctx.textAlign = 'right';
        drawFittedText(ctx, `[${i + 1}]`, rect.x + rect.width - 14, rect.y + (isCompactCard ? 17.5 : 21), 30, 12, '700', 10);
      }

      ctx.textAlign = 'left';
      ctx.fillStyle = COLORS.textPrimary;
      drawFittedText(ctx, pLoc.name, rect.x + 14, rect.y + (isCompactCard ? 41 : 52), rect.width - 28, isCompactCard ? 15 : 17, '700', 11);

      // Pixel-width-aware clean text wrapping (zero orphan punctuation)
      ctx.fillStyle = COLORS.textMuted;
      const wrapped = wrapCanvasText(ctx, pLoc.description, rect.width - 28, isCompactCard ? 11 : 12, '400');
      const maxLines = rect.height > 140 ? 4 : 2;
      const lineStep = isCompactCard ? 16 : 20;
      const descStart = isCompactCard ? 62 : 82;
      for (let li = 0; li < Math.min(wrapped.length, maxLines); li += 1) {
        drawFittedText(ctx, wrapped[li]!, rect.x + 14, rect.y + descStart + li * lineStep, rect.width - 28, isCompactCard ? 11 : 12, '400', 8);
      }
      ctx.restore();
    }

    // Overload Take-All Contract (Steam) / Platform Ad Take-All (WeChat via host.getAdLabel)
    if (this.state.overloadContractUsesLeft > 0) {
      const canUse = (COMPILE_ALLOW_ADS && this.state.isAdEnabled) || this.state.coreMaxHp > 40;
      const label =
        COMPILE_ALLOW_ADS && this.state.isAdEnabled
          ? (this.host.getAdLabel?.('take_all', this.state.overloadContractUsesLeft, loc) ??
            t(loc, 'draftOverloadBtn', { n: this.state.overloadContractUsesLeft }))
          : t(loc, 'draftOverloadBtn', { n: this.state.overloadContractUsesLeft });
      const contractHover = canUse && pointInRect(this.pointerX, this.pointerY, this.layout.draftContractBtn);
      drawCanvasButton(
        ctx,
        {
          id: 'overload-all',
          label,
          rect: this.layout.draftContractBtn,
          accent: canUse ? COLORS.coral : COLORS.border,
        },
        {
          hovered: contractHover,
          pressed: contractHover && this.pointerDown,
        },
      );
    }

    ctx.restore();
  }

  private renderEndModal(ctx: Canvas2DContextLike): void {
    const { width, height } = this.viewport;
    const loc = this.prefs.locale;
    const isVictory = this.state.phase === 'victory';
    const isDemoVictory = isVictory && this.state.edition === 'steam_demo';
    const isCompactH = height < 690;
    const anim = clamp(this.endModalAnimMs / 360, 0, 1);
    const barProgress = easeOutCubic(clamp((this.endModalAnimMs - 80) / 460, 0, 1));

    // Aggregate per-module damage contribution for MVP horizontal bar chart!
    const dmgByKind = new Map<ModuleKind, { damage: number; maxTier: ModuleTier; count: number }>();
    for (const c of this.state.grid) {
      const m = c.module;
      if (!m || m.totalDamageDealt <= 0) continue;
      const prev = dmgByKind.get(m.kind);
      if (prev) {
        prev.damage += m.totalDamageDealt;
        if (m.tier > prev.maxTier) prev.maxTier = m.tier;
        prev.count += 1;
      } else {
        dmgByKind.set(m.kind, { damage: m.totalDamageDealt, maxTier: m.tier, count: 1 });
      }
    }
    const mvpRows = Array.from(dmgByKind.entries())
      .map(([kind, info]) => ({ kind, ...info }))
      .sort((a, b) => b.damage - a.damage)
      .slice(0, 4);
    const mvpTotalDmg = Math.max(1, mvpRows.reduce((a, b) => a + b.damage, 0));

    ctx.save();
    ctx.fillStyle = `rgba(4, 8, 18, ${(0.88 * easeOutCubic(anim)).toFixed(2)})`;
    ctx.fillRect(0, 0, width, height);

    const showAdDouble = COMPILE_ALLOW_ADS && this.hasDoubleChipsAdOffer();
    const topActionY = showAdDouble ? this.layout.modalAdDoubleBtn.y : this.layout.modalPrimaryBtn.y;
    const safeTopMin = 12 + Math.max(0, Math.round(this.viewport.safeTop ?? 0));
    const cardW = Math.min(440, width - 24);
    const cardX = Math.round((width - cardW) / 2);
    const chartBlockH = mvpRows.length > 0 ? 32 + mvpRows.length * (isCompactH ? 24 : 28) : 0;
    const demoTeaserH = isDemoVictory ? (isCompactH ? 24 : 28) : 0;
    const headerBlockH = (isCompactH ? 124 : 144) + demoTeaserH;
    const desiredTop = topActionY - headerBlockH - chartBlockH - 14;
    const cardTop = Math.max(safeTopMin, desiredTop);
    const cardBottom = this.layout.modalSecondaryBtn.y + this.layout.modalSecondaryBtn.height + 16;
    const cardH = cardBottom - cardTop;

    const pcx = cardX + cardW / 2;
    const pcy = cardTop + cardH / 2;
    const scale = 0.94 + 0.06 * easeOutBack(anim);
    ctx.translate(pcx, pcy);
    ctx.scale(scale, scale);
    ctx.translate(-pcx, -pcy);
    ctx.globalAlpha = clamp(anim * 1.5, 0, 1);

    drawCanvasPanel(
      ctx,
      { x: cardX, y: cardTop, width: cardW, height: cardH },
      {
        fill: COLORS.panel,
        border: isDemoVictory ? COLORS.amber : isVictory ? COLORS.emerald : COLORS.coral,
        radius: 16,
        lineWidth: 2,
      },
    );

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = isDemoVictory ? COLORS.amber : isVictory ? COLORS.emerald : COLORS.coral;
    drawFittedText(
      ctx,
      isDemoVictory
        ? t(loc, 'endDemoClearTitle')
        : isVictory
          ? t(loc, 'endVictoryTitle')
          : t(loc, 'endGameOverTitle'),
      width / 2,
      cardTop + (isCompactH ? 26 : 32),
      cardW - 32,
      isCompactH ? 19 : 23,
      '700',
      13,
    );

    // Run badges row
    const badges: string[] = [];
    if (isVictory && !this.state.breakerUsed) badges.push(t(loc, 'endBadgeFlawless'));
    if (this.state.maxMergeTierReached >= 4) badges.push(t(loc, 'endBadgeMythic'));
    if (this.state.isDailyChallenge) badges.push(t(loc, 'endBadgeDaily'));
    badges.push(t(loc, 'endBadgeChips', { n: this.state.chipsEarned }));

    ctx.fillStyle = COLORS.gold;
    drawFittedText(
      ctx,
      badges.join('  •  '),
      width / 2,
      cardTop + (isCompactH ? 50 : 60),
      cardW - 32,
      12,
      '700',
      9,
    );

    const lines = [
      t(loc, 'endStatWaveKills', { w: this.state.wave, kills: this.state.totalKills }),
      t(loc, 'endStatScoreDmg', { score: this.state.score, dmg: this.state.totalDamage }),
    ];

    ctx.fillStyle = COLORS.textPrimary;
    let ly = cardTop + (isCompactH ? 76 : 90);
    for (const line of lines) {
      drawFittedText(ctx, line, width / 2, ly, cardW - 36, isCompactH ? 12 : 14, '600', 9);
      ly += isCompactH ? 22 : 26;
    }

    if (isDemoVictory) {
      fillRoundedRect(
        ctx,
        { x: cardX + 16, y: ly - 6, width: cardW - 32, height: isCompactH ? 22 : 24 },
        6,
        'rgba(245, 158, 11, 0.14)',
      );
      ctx.fillStyle = COLORS.amber;
      drawFittedText(ctx, t(loc, 'endDemoTeaser'), width / 2, ly + (isCompactH ? 5 : 6), cardW - 44, 10, '700', 8);
      ly += isCompactH ? 24 : 28;
    }

    // MVP Per-Module Damage Breakdown Bar Chart
    if (mvpRows.length > 0) {
      const chartX = cardX + 16;
      const chartW = cardW - 32;
      const chartY = ly + 4;
      const rowStep = isCompactH ? 24 : 28;
      const boxH = 26 + mvpRows.length * rowStep;

      fillRoundedRect(ctx, { x: chartX, y: chartY, width: chartW, height: boxH }, 10, '#0B1120');
      strokeRoundedRect(ctx, { x: chartX, y: chartY, width: chartW, height: boxH }, 10, '#1E293B', 1.1);

      ctx.textAlign = 'left';
      ctx.fillStyle = COLORS.textMuted;
      drawFittedText(ctx, t(loc, 'endMvpTitle'), chartX + 10, chartY + 13, chartW - 20, 11, '700', 9);

      for (let i = 0; i < mvpRows.length; i += 1) {
        const row = mvpRows[i]!;
        const def = MODULE_CATALOG[row.kind];
        const modLoc = getLocalizedModule(row.kind, loc);
        const share = row.damage / mvpTotalDmg;
        const ry = chartY + 26 + i * rowStep;
        const labelW = 78;
        const valW = 86;
        const trackX = chartX + 10 + labelW;
        const trackW = Math.max(40, chartW - 20 - labelW - valW);
        const barH = isCompactH ? 12 : 14;

        ctx.textAlign = 'left';
        ctx.fillStyle = def.color;
        drawFittedText(ctx, `${modLoc.shortName} L${row.maxTier}`, chartX + 10, ry + barH / 2, labelW - 6, 11, '700', 8);

        fillRoundedRect(ctx, { x: trackX, y: ry, width: trackW, height: barH }, 4, '#162238');
        const fillW = Math.max(4, trackW * share * barProgress);
        fillRoundedRect(ctx, { x: trackX, y: ry, width: fillW, height: barH }, 4, def.color);

        ctx.textAlign = 'right';
        ctx.fillStyle = COLORS.textPrimary;
        drawFittedText(
          ctx,
          `${row.damage} (${Math.round(share * 100)}%)`,
          chartX + chartW - 10,
          ry + barH / 2,
          valW - 6,
          10,
          '600',
          8,
        );
      }
    }

    if (COMPILE_ALLOW_ADS && showAdDouble) {
      const adDoubleLabel =
        this.host.getAdLabel?.('double_chips', this.state.chipsEarned, loc) ?? '';
      const adHover = pointInRect(this.pointerX, this.pointerY, this.layout.modalAdDoubleBtn);
      drawCanvasButton(
        ctx,
        {
          id: 'end-ad-double',
          label: adDoubleLabel,
          rect: this.layout.modalAdDoubleBtn,
          accent: COLORS.gold,
          glow: true,
        },
        {
          hovered: adHover,
          pressed: adHover && this.pointerDown,
          pulse: 0.5 + 0.5 * Math.sin(this.state.elapsedMs * 0.008 + 1.2),
        },
      );
    }

    const primaryLabel = isDemoVictory
      ? t(loc, 'endBtnWishlist')
      : isVictory
        ? t(loc, 'endBtnEndless')
        : COMPILE_ALLOW_ADS && this.state.isAdEnabled && !this.state.wechatReviveUsed
          ? (this.host.getAdLabel?.('revive', 1, loc) ?? t(loc, 'endBtnPlayAgain'))
          : t(loc, 'endBtnPlayAgain');

    const primHover = pointInRect(this.pointerX, this.pointerY, this.layout.modalPrimaryBtn);
    drawCanvasButton(
      ctx,
      {
        id: 'end-primary',
        label: primaryLabel,
        rect: this.layout.modalPrimaryBtn,
        accent: isDemoVictory ? COLORS.amber : isVictory ? COLORS.emerald : COLORS.cyan,
        glow: true,
      },
      { hovered: primHover, pressed: primHover && this.pointerDown, pulse: 0.5 + 0.5 * Math.sin(this.state.elapsedMs * 0.006) },
    );

    const bottomRects = this.getEndBottomRects();
    const hubLabel = bottomRects.shareRect ? t(loc, 'endBtnTitleShort') : t(loc, 'endBtnTitle');
    const secHover = pointInRect(this.pointerX, this.pointerY, bottomRects.hubRect);
    drawCanvasButton(
      ctx,
      {
        id: 'end-secondary',
        label: hubLabel,
        rect: bottomRects.hubRect,
        accent: COLORS.amber,
      },
      { hovered: secHover, pressed: secHover && this.pointerDown },
    );

    if (bottomRects.shareRect) {
      const isMiniGameHost = this.host.supportsSaveSlots === false;
      const isCopied = !isMiniGameHost && this.copiedToastMs > 0;
      const shareLabel = isMiniGameHost
        ? t(loc, 'endBtnShareNative')
        : isCopied
          ? t(loc, 'endBtnCopied')
          : t(loc, 'endBtnCopyReport');
      const shareHover = pointInRect(this.pointerX, this.pointerY, bottomRects.shareRect);
      drawCanvasButton(
        ctx,
        {
          id: 'end-share',
          label: shareLabel,
          rect: bottomRects.shareRect,
          accent: isCopied ? COLORS.emerald : COLORS.cyan,
        },
        { hovered: shareHover, pressed: shareHover && this.pointerDown },
      );
    }

    if (bottomRects.feedbackRect) {
      const fbHover = pointInRect(this.pointerX, this.pointerY, bottomRects.feedbackRect);
      drawCanvasButton(
        ctx,
        {
          id: 'end-feedback',
          label: t(loc, 'endBtnFeedback'),
          rect: bottomRects.feedbackRect,
          accent: COLORS.violet,
        },
        { hovered: fbHover, pressed: fbHover && this.pointerDown },
      );
    }

    ctx.restore();
  }

  private renderRestartConfirmModal(ctx: Canvas2DContextLike): void {
    const { width, height } = this.viewport;
    const loc = this.prefs.locale;
    const panel = this.layout.restartConfirmPanel;
    const cancelBtn = this.layout.restartConfirmCancelBtn;
    const okBtn = this.layout.restartConfirmOkBtn;

    ctx.save();
    ctx.fillStyle = 'rgba(4, 8, 18, 0.82)';
    ctx.fillRect(0, 0, width, height);

    drawCanvasPanel(ctx, panel, {
      fill: COLORS.panel,
      border: COLORS.coral,
      radius: 16,
      lineWidth: 2,
    });

    // Prominent warning circular restart emblem + title
    drawRestartIcon(ctx, panel.x + panel.width / 2, panel.y + 34, 14, COLORS.coral);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = COLORS.textPrimary;
    drawFittedText(
      ctx,
      t(loc, 'restartConfirmTitle'),
      panel.x + panel.width / 2,
      panel.y + 68,
      panel.width - 36,
      19,
      '700',
      14,
    );

    ctx.fillStyle = COLORS.textMuted;
    const bodyLines = wrapCanvasText(ctx, t(loc, 'restartConfirmBody'), panel.width - 40, 12, '400');
    for (let i = 0; i < Math.min(2, bodyLines.length); i += 1) {
      drawFittedText(
        ctx,
        bodyLines[i]!,
        panel.x + panel.width / 2,
        panel.y + 94 + i * 18,
        panel.width - 40,
        12,
        '400',
        10,
      );
    }

    const cancelHover = pointInRect(this.pointerX, this.pointerY, cancelBtn);
    drawCanvasButton(
      ctx,
      {
        id: 'restart-cancel',
        label: t(loc, 'restartConfirmCancel'),
        rect: cancelBtn,
        accent: COLORS.cyan,
        variant: 'secondary',
      },
      { hovered: cancelHover, pressed: cancelHover && this.pointerDown },
    );

    const okHover = pointInRect(this.pointerX, this.pointerY, okBtn);
    drawCanvasButton(
      ctx,
      {
        id: 'restart-confirm',
        label: t(loc, 'restartConfirmOk'),
        rect: okBtn,
        accent: COLORS.coral,
        variant: 'primary',
      },
      { hovered: okHover, pressed: okHover && this.pointerDown, pulse: 0.45 },
    );

    ctx.restore();
  }
}
