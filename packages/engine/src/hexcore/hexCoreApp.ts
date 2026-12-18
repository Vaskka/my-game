import {
  applyGameAction,
  assertValidPlatformAdapter,
  CAMPAIGN_WAVES,
  cellIndex,
  computeBoardSynergies,
  createGameState,
  deserializeSaveSlot,
  ENEMY_CATALOG,
  findMergeTargetsOnBoard,
  getAscensionDef,
  getCell,
  getExpandCellCost,
  getModuleSellValue,
  getProtocolById,
  getRerollCost,
  isCellExpandable,
  isSupportUnlinked,
  MODULE_CATALOG,
  ORBIT_RADIUS,
  ORTHOGONAL_DIRS,
  previewModuleDrop,
  SAVE_SLOTS,
  serializeSaveSlot,
  SHIELD_RADIUS,
  stepGame,
  type Canvas2DContextLike,
  type DropPreview,
  type GameState,
  type GridCell,
  type IPlatformHost,
  type KeyInputEvent,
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
  getMetaModalTotalPages,
  renderMetaModal,
  type MetaModalState,
} from './metaModals.js';
import {
  drawCircuitTrace,
  drawCoreGlyph,
  drawEnemyGlyph,
  drawGuideArrow,
  drawLightningBolt,
  drawModuleGlyph,
} from './shapes.js';

const LEGACY_STORAGE_KEY = 'hex_core_overclock_progress_v1';
function getSlotStorageKey(slotId: SaveSlotId): string {
  return `hex_core_save_v2_${slotId}`;
}

const COLORS = {
  bg: '#080D1A',
  panel: '#0F172A',
  surface: '#162238',
  border: '#2A3B5C',
  textPrimary: '#F8FAFC',
  textMuted: '#94A3B8',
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
    readonly startWave: Rect;
    readonly reroll: Rect;
    readonly expandContract: Rect;
    readonly sell: Rect;
    readonly speed: Rect;
    readonly shopCards: readonly Rect[];
    readonly draftCards: readonly Rect[];
    readonly draftContract: Rect;
    readonly modalPrimary: Rect;
  };
  readonly activeSlot: SaveSlotId;
  readonly difficulty: number;
  readonly metaModal: MetaModalState['kind'];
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
  private muted = false;
  private showMobileProtocols = false;
  private activeSlot: SaveSlotId = 'slot-1';
  private savedActiveRun: GameState | null = null;
  private metaModal: MetaModalState = { kind: 'none', codexTab: 'modules', page: 0 };
  private lastSavedSignature = '';

  constructor(host: IPlatformHost, opts?: { readonly seed?: number; readonly startInTitle?: boolean }) {
    assertValidPlatformAdapter(host);
    this.host = host;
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
    this.render();
    this.loop.start();
  }

  public destroy(): void {
    this.loop.stop();
    while (this.unsubscribers.length > 0) {
      this.unsubscribers.pop()?.();
    }
  }

  public getSnapshot(): HexCoreSnapshot {
    const synergies = computeBoardSynergies(this.state);
    const moduleCount = this.state.grid.filter((c) => c.module !== null).length;
    const protocolsCount = Object.values(this.state.activeProtocols).reduce((a, b) => a + b, 0);

    return {
      edition: this.host.edition,
      isAdEnabled: this.host.isAdEnabled,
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
        titleDaily: this.layout.titleDailyBtn,
        startWave: this.layout.startWaveBtn,
        reroll: this.layout.rerollBtn,
        expandContract: this.layout.expandContractBtn,
        sell: this.layout.sellBtn,
        speed: this.layout.speedBtn,
        shopCards: this.layout.shopCards,
        draftCards: this.layout.draftCardRects,
        draftContract: this.layout.draftContractBtn,
        modalPrimary: this.layout.modalPrimaryBtn,
      },
      activeSlot: this.activeSlot,
      difficulty: this.state.difficulty,
      metaModal: this.metaModal.kind,
      matrixRect: this.layout.matrixRect,
      cellSize: this.layout.cellSize,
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

  private dispatch(action: Parameters<typeof applyGameAction>[1]): void {
    this.state = applyGameAction(this.state, action);
    this.drainAudio();
    this.drainAchievements();
    this.maybePersistProgress();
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
    if (!this.muted) {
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
    this.state = stepGame(this.state, dtMs);
    this.drainAudio();
    this.drainAchievements();
    this.maybePersistProgress();
  }

  private handleKey(event: KeyInputEvent): void {
    if (event.type !== 'down') return;

    if (event.code === 'Escape') {
      if (this.metaModal.kind !== 'none') {
        this.metaModal = { ...this.metaModal, kind: 'none' };
        return;
      }
      this.selection = { type: 'none' };
      this.drag = null;
      this.showMobileProtocols = false;
      return;
    }

    if (this.metaModal.kind !== 'none') {
      return;
    }

    if (event.code === 'KeyM') {
      this.muted = !this.muted;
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
    if (this.state.isAdEnabled) {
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
    if (this.state.isAdEnabled) {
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
      this.handlePointerDown(event.x, event.y);
      return;
    }

    if (event.type === 'up') {
      this.handlePointerUp(event.x, event.y);
    }
  }

  private handlePointerDown(x: number, y: number): void {
    // 0. Meta Modal (Tech Tree / Codex / Achievements)
    if (this.metaModal.kind !== 'none') {
      const targets = computeMetaModalLayout(this.viewport, this.metaModal);
      if (pointInRect(x, y, targets.closeBtn) || !pointInRect(x, y, targets.panelRect)) {
        this.metaModal = { ...this.metaModal, kind: 'none' };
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

    // 1. Title screen (Slots, Ascension, Start, Continue, Daily, Tech/Codex/Achievements)
    if (this.state.phase === 'title') {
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
      if (pointInRect(x, y, this.layout.titleAscPrevBtn)) {
        this.dispatch({ type: 'SET_DIFFICULTY', difficulty: Math.max(0, this.state.difficulty - 1) });
        return;
      }
      if (pointInRect(x, y, this.layout.titleAscNextBtn)) {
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
      if (pointInRect(x, y, this.layout.titleDailyBtn)) {
        this.dispatch({
          type: 'START_RUN',
          difficulty: 0,
          isDailyChallenge: true,
          dailyDateKey: this.getTodayDateKey(),
        });
        return;
      }
      if (pointInRect(x, y, this.layout.titleTechBtn)) {
        this.metaModal = { kind: 'tech', codexTab: 'modules', page: 0 };
        return;
      }
      if (pointInRect(x, y, this.layout.titleCodexBtn)) {
        this.metaModal = { kind: 'codex', codexTab: 'modules', page: 0 };
        return;
      }
      if (pointInRect(x, y, this.layout.titleAchBtn)) {
        this.metaModal = { kind: 'achievements', codexTab: 'modules', page: 0 };
      }
      return;
    }

    // 2. Top bar utility buttons (available in prep/combat/draft)
    if (pointInRect(x, y, this.layout.speedBtn)) {
      this.dispatch({ type: 'SET_SPEED', speed: this.state.speedMultiplier === 1 ? 2 : 1 });
      return;
    }
    if (pointInRect(x, y, this.layout.muteBtn)) {
      this.muted = !this.muted;
      return;
    }
    if (pointInRect(x, y, this.layout.restartBtn)) {
      this.selection = { type: 'none' };
      this.drag = null;
      this.dispatch({ type: 'START_RUN' });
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
    if (this.state.phase === 'victory') {
      if (pointInRect(x, y, this.layout.modalPrimaryBtn)) {
        this.dispatch({ type: 'CONTINUE_ENDLESS' });
        return;
      }
      if (pointInRect(x, y, this.layout.modalSecondaryBtn)) {
        this.dispatch({ type: 'RETURN_TO_TITLE' });
      }
      return;
    }
    if (this.state.phase === 'gameover') {
      if (
        this.state.isAdEnabled &&
        !this.state.wechatReviveUsed &&
        pointInRect(x, y, this.layout.modalPrimaryBtn)
      ) {
        void this.host.showRewardedAd('revive_core').then((res) => {
          if (res.completed) this.dispatch({ type: 'WECHAT_AD_REVIVE' });
        });
        return;
      }
      if (pointInRect(x, y, this.layout.modalPrimaryBtn)) {
        this.dispatch({ type: 'START_RUN', difficulty: this.state.difficulty });
        return;
      }
      if (pointInRect(x, y, this.layout.modalSecondaryBtn)) {
        this.dispatch({ type: 'RETURN_TO_TITLE' });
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

      // Check shop lock buttons first, then shop cards
      for (let i = 0; i < this.layout.shopCards.length; i += 1) {
        const offer = this.state.shop[i];
        const lockRect = this.layout.shopLockBtns[i]!;
        const cardRect = this.layout.shopCards[i]!;
        if (!offer || offer.purchased) continue;

        if (pointInRect(x, y, lockRect)) {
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
      );
    }
  }

  private renderTitleScreen(ctx: Canvas2DContextLike): void {
    const { width, height } = this.viewport;
    const cx = width / 2;
    const cy = Math.round(height * 0.27);

    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.1)';
    ctx.lineWidth = 1.2;
    for (let i = 1; i <= 4; i += 1) {
      ctx.beginPath();
      ctx.arc(cx, cy, Math.min(width, height) * (0.075 * i), 0, Math.PI * 2);
      ctx.stroke();
    }

    // 3 Save Slot selector pills at top
    for (let i = 0; i < this.layout.titleSlotBtns.length; i += 1) {
      const slotId = SAVE_SLOTS[i]!;
      const rect = this.layout.titleSlotBtns[i]!;
      const active = slotId === this.activeSlot;
      fillRoundedRect(ctx, rect, 8, active ? COLORS.cyan : COLORS.surface);
      strokeRoundedRect(ctx, rect, 8, active ? COLORS.cyan : COLORS.border, 1.3);
      ctx.fillStyle = active ? '#080D1A' : COLORS.textMuted;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      drawFittedText(
        ctx,
        `存档槽 ${i + 1}`,
        rect.x + rect.width / 2,
        rect.y + rect.height / 2,
        rect.width - 10,
        11,
        '700',
        9,
      );
    }

    // Animated miniature preview circuit icon with instant plain labels (trace behind Core!)
    drawCircuitTrace(ctx, cx - 78, cy - 22, cx + 78, cy - 22, COLORS.amber, this.state.elapsedMs, true);
    drawCoreGlyph(ctx, cx, cy - 22, 30, 1, '100', this.state.elapsedMs, true);
    drawModuleGlyph(ctx, 'prism', 2, cx - 78, cy - 22, 20, { elapsedMs: this.state.elapsedMs, showPips: false });
    drawModuleGlyph(ctx, 'laser', 3, cx + 78, cy - 22, 20, {
      elapsedMs: this.state.elapsedMs,
      aimAngle: 0,
      showPips: false,
    });
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = COLORS.amber;
    drawFittedText(ctx, '棱镜 [辅助]', cx - 78, cy + 10, 68, 10, '700', 8);
    ctx.fillStyle = COLORS.cyan;
    drawFittedText(ctx, '激光 [武器]', cx + 78, cy + 10, 68, 10, '700', 8);

    ctx.fillStyle = COLORS.textPrimary;
    drawFittedText(ctx, '九格核心：过载', cx, cy + 46, width - 48, width < 520 ? 28 : 38, '700', 20);

    ctx.fillStyle = COLORS.cyan;
    drawFittedText(
      ctx,
      'HEX-CORE: OVERCLOCK  •  12模块 × 36协议 × 16敌军 × 5阶过载',
      cx,
      cy + 78,
      width - 40,
      12,
      '600',
      9,
    );

    // Ascension difficulty selector bar
    const asc = getAscensionDef(this.state.difficulty);
    const prevBtn = this.layout.titleAscPrevBtn;
    const nextBtn = this.layout.titleAscNextBtn;
    const ascBox: Rect = {
      x: prevBtn.x + prevBtn.width + 6,
      y: prevBtn.y,
      width: nextBtn.x - (prevBtn.x + prevBtn.width + 12),
      height: prevBtn.height,
    };
    const drawAscArrow = (r: Rect, label: string, enabled: boolean): void => {
      fillRoundedRect(ctx, r, 8, enabled ? COLORS.surface : '#0B1120');
      strokeRoundedRect(ctx, r, 8, enabled ? COLORS.amber : COLORS.border, 1.2);
      ctx.fillStyle = enabled ? COLORS.textPrimary : '#475569';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      drawFittedText(ctx, label, r.x + r.width / 2, r.y + r.height / 2, 24, 13, '700', 10);
    };
    drawAscArrow(prevBtn, '◀', this.state.difficulty > 0);
    drawAscArrow(nextBtn, '▶', this.state.difficulty < this.state.progress.maxAscensionUnlocked);

    fillRoundedRect(ctx, ascBox, 8, COLORS.panel);
    strokeRoundedRect(ctx, ascBox, 8, this.state.difficulty > 0 ? COLORS.amber : COLORS.border, 1.2);
    ctx.fillStyle = this.state.difficulty > 0 ? COLORS.amber : COLORS.textPrimary;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    drawFittedText(
      ctx,
      `${asc.name} (已解锁 A0~A${this.state.progress.maxAscensionUnlocked})`,
      ascBox.x + ascBox.width / 2,
      ascBox.y + ascBox.height / 2,
      ascBox.width - 12,
      12,
      '700',
      9,
    );

    // Primary Start Run button
    drawCanvasButton(
      ctx,
      {
        id: 'title-start',
        label: '启动核心矩阵 [SPACE]',
        rect: this.layout.titleStartBtn,
        accent: COLORS.cyan,
      },
      { hovered: pointInRect(this.pointerX, this.pointerY, this.layout.titleStartBtn), pressed: false },
    );

    // Secondary row: Continue Saved Run + Daily Seed Challenge
    const hasContinue = this.savedActiveRun !== null;
    drawCanvasButton(
      ctx,
      {
        id: 'title-continue',
        label: hasContinue ? `继续第 ${this.savedActiveRun!.wave} 波` : '暂无中断进度',
        rect: this.layout.titleContinueBtn,
        accent: hasContinue ? COLORS.emerald : COLORS.border,
      },
      {
        hovered: hasContinue && pointInRect(this.pointerX, this.pointerY, this.layout.titleContinueBtn),
        pressed: false,
      },
    );

    drawCanvasButton(
      ctx,
      {
        id: 'title-daily',
        label: '每日同种子挑战',
        rect: this.layout.titleDailyBtn,
        accent: COLORS.amber,
      },
      { hovered: pointInRect(this.pointerX, this.pointerY, this.layout.titleDailyBtn), pressed: false },
    );

    // Meta Hub row: Tech Tree | Codex | Achievements
    const p = this.state.progress;
    const totalTech = Object.values(p.techLevels).reduce((a, b) => a + b, 0);
    drawCanvasButton(
      ctx,
      {
        id: 'title-tech',
        label: `科技树 (${totalTech}/16)`,
        rect: this.layout.titleTechBtn,
        accent: COLORS.violet,
      },
      { hovered: pointInRect(this.pointerX, this.pointerY, this.layout.titleTechBtn), pressed: false },
    );
    drawCanvasButton(
      ctx,
      {
        id: 'title-codex',
        label: `图鉴 (${p.codex.modulesSeen.length}/12)`,
        rect: this.layout.titleCodexBtn,
        accent: COLORS.cyan,
      },
      { hovered: pointInRect(this.pointerX, this.pointerY, this.layout.titleCodexBtn), pressed: false },
    );
    drawCanvasButton(
      ctx,
      {
        id: 'title-ach',
        label: `成就 (${p.achievements.length}/20)`,
        rect: this.layout.titleAchBtn,
        accent: COLORS.gold,
      },
      { hovered: pointInRect(this.pointerX, this.pointerY, this.layout.titleAchBtn), pressed: false },
    );

    const recordText = `芯片 ⚡${p.totalChips} • 最高第 ${p.bestWave} 波 • 最高分 ${p.bestScore} • 通关 ${p.runsCompleted} 次`;
    ctx.fillStyle = COLORS.textMuted;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    drawFittedText(
      ctx,
      recordText,
      cx,
      this.layout.titleTechBtn.y + this.layout.titleTechBtn.height + 20,
      width - 32,
      11,
      '600',
      9,
    );

    ctx.restore();
  }

  private renderTopBar(ctx: Canvas2DContextLike, totalDps: number): void {
    const { topBar, speedBtn, muteBtn, restartBtn } = this.layout;
    const compact = this.layout.mode === 'portrait';

    drawCanvasPanel(ctx, topBar, {
      fill: COLORS.panel,
      border: COLORS.border,
      radius: 12,
    });

    ctx.save();
    ctx.textBaseline = 'middle';
    const midY = topBar.y + topBar.height / 2;
    const leftX = topBar.x + 14;

    // Wave Badge
    ctx.textAlign = 'left';
    ctx.fillStyle = this.state.wave % 4 === 0 ? COLORS.coral : COLORS.textPrimary;
    const waveLabel = this.state.endless
      ? `无尽 W${this.state.wave}`
      : `波次 ${this.state.wave}/${CAMPAIGN_WAVES}`;
    drawFittedText(ctx, waveLabel, leftX, midY, compact ? 84 : 112, compact ? 13 : 16, '700', 11);

    // Core Shield HP
    const hpX = leftX + (compact ? 74 : 122);
    const hpColor =
      this.state.coreHp > this.state.coreMaxHp * 0.45
        ? COLORS.cyan
        : this.state.coreHp > this.state.coreMaxHp * 0.22
          ? COLORS.amber
          : COLORS.coral;
    ctx.fillStyle = hpColor;
    drawFittedText(
      ctx,
      compact ? `盾 ${this.state.coreHp}/${this.state.coreMaxHp}` : `护盾 ${this.state.coreHp}/${this.state.coreMaxHp}`,
      hpX,
      midY,
      compact ? 76 : 132,
      compact ? 12 : 15,
      '700',
      10,
    );

    // Credits
    const credX = hpX + (compact ? 82 : 138);
    ctx.fillStyle = COLORS.gold;
    drawFittedText(
      ctx,
      `⚡${this.state.credits}`,
      credX,
      midY,
      compact ? 54 : 80,
      compact ? 13 : 16,
      '700',
      11,
    );

    // Landscape-only DPS & Score stats
    if (!compact) {
      const dpsX = credX + 94;
      ctx.fillStyle = COLORS.emerald;
      drawFittedText(ctx, `预估DPS ${totalDps}`, dpsX, midY, 130, 14, '700', 11);

      const scoreX = dpsX + 136;
      ctx.fillStyle = COLORS.textMuted;
      drawFittedText(
        ctx,
        `积分 ${this.state.score}  •  击破 ${this.state.totalKills}`,
        scoreX,
        midY,
        Math.max(80, speedBtn.x - scoreX - 12),
        13,
        '600',
        10,
      );
    }

    // Compact utility buttons
    const drawMiniBtn = (rect: Rect, label: string, accent: string, active: boolean): void => {
      const hovered = pointInRect(this.pointerX, this.pointerY, rect);
      fillRoundedRect(ctx, rect, 8, active ? accent : hovered ? '#23324D' : COLORS.surface);
      strokeRoundedRect(ctx, rect, 8, hovered || active ? accent : COLORS.border, 1.3);
      ctx.fillStyle = active ? '#080D1A' : COLORS.textPrimary;
      ctx.textAlign = 'center';
      drawFittedText(ctx, label, rect.x + rect.width / 2, rect.y + rect.height / 2, rect.width - 8, 12, '700', 9);
    };

    drawMiniBtn(speedBtn, `${this.state.speedMultiplier}x`, COLORS.amber, this.state.speedMultiplier === 2);
    drawMiniBtn(muteBtn, this.muted ? '静音' : '音效', COLORS.cyan, !this.muted);
    drawMiniBtn(restartBtn, '重开', COLORS.coral, false);

    ctx.restore();
  }

  private renderArena(
    ctx: Canvas2DContextLike,
    synergies: ReturnType<typeof computeBoardSynergies>,
  ): void {
    const { arenaRect, arenaCenterX, arenaCenterY, arenaScale, matrixRect, cellSize } = this.layout;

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

    // Screen shake transform
    if (this.state.screenShakeMs > 0) {
      const intensity = (this.state.screenShakeMs / 300) * this.state.screenShakeMag;
      const sx = Math.sin(this.state.elapsedMs * 0.09) * intensity;
      const sy = Math.cos(this.state.elapsedMs * 0.11) * intensity;
      ctx.translate(sx, sy);
    }

    // Subtle radar coordinate grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
    ctx.lineWidth = 1;
    const step = 36;
    ctx.beginPath();
    for (let x = arenaRect.x + step; x < arenaRect.x + arenaRect.width; x += step) {
      ctx.moveTo(x, arenaRect.y);
      ctx.lineTo(x, arenaRect.y + arenaRect.height);
    }
    for (let y = arenaRect.y + step; y < arenaRect.y + arenaRect.height; y += step) {
      ctx.moveTo(arenaRect.x, y);
      ctx.lineTo(arenaRect.x + arenaRect.width, y);
    }
    ctx.stroke();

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

        if (lane === 2 || (lane === 0 && this.state.onboardingStep >= 3)) {
          ctx.save();
          ctx.fillStyle = `rgba(251, 113, 133, ${(pulse * 0.85).toFixed(2)})`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const labelY = lane === 0 ? pos.y - 14 : pos.y + 14;
          drawFittedText(ctx, '敌人来袭', pos.x, labelY, 64, 10, '700', 8);
          ctx.restore();
        }
      }
    }

    // Draw 5x5 Matrix container glow
    fillRoundedRect(
      ctx,
      {
        x: matrixRect.x - 4,
        y: matrixRect.y - 4,
        width: matrixRect.width + 8,
        height: matrixRect.height + 8,
      },
      12,
      'rgba(8, 13, 26, 0.78)',
    );
    strokeRoundedRect(
      ctx,
      {
        x: matrixRect.x - 4,
        y: matrixRect.y - 4,
        width: matrixRect.width + 8,
        height: matrixRect.height + 8,
      },
      12,
      'rgba(56, 189, 248, 0.24)',
      1.5,
    );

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
        );
        continue;
      }

      if (!cell.unlocked) {
        const isHoveredExpand =
          expandable && hoveredCell?.col === cell.col && hoveredCell.row === cell.row;
        const shouldShowPrice = expandable && (showOuterPrices || isHoveredExpand);
        fillRoundedRect(
          ctx,
          inset,
          7,
          shouldShowPrice ? 'rgba(22, 34, 56, 0.45)' : 'rgba(8, 13, 26, 0.24)',
        );
        strokeRoundedRect(
          ctx,
          inset,
          7,
          isHoveredExpand
            ? COLORS.cyan
            : shouldShowPrice
              ? 'rgba(56, 189, 248, 0.34)'
              : 'rgba(42, 59, 92, 0.2)',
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
            cellHintTag = { text: '可合体!', color: COLORS.amber };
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
              cellHintTag = { text: '连线位', color: COLORS.amber };
            } else if (srcDef.category === 'weapon' && adjCoreOrSupport) {
              bg = `rgba(52, 211, 153, ${(0.08 + pulseWave * 0.08).toFixed(2)})`;
              border = COLORS.emerald;
              lw = 1.8;
              cellHintTag = { text: '增幅位', color: COLORS.emerald };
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

      // Crisp bottom identity label right inside cell: e.g. "激光 L2" / "棱镜 L1"
      if (!beingDragged) {
        const tagText = mod.tier === 4 ? `${def.shortName}★4` : `${def.shortName}L${mod.tier}`;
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
        drawFittedText(ctx, tagText, cx, pillRect.y + pillH / 2, pillW - 4, 10, '700', 8);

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
          drawFittedText(ctx, '需邻武器', cx, warnRect.y + 6.5, pillW - 2, 9, '700', 7);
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
          link.kind === 'core' ? '+20%速' : link.label;
        const bw = Math.min(46, Math.max(30, shortLabel.length * 7 + 8));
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

    // Draw Floating Numbers
    for (const f of this.state.floatingNumbers) {
      const pos = worldToScreen(this.layout, f.x, f.y);
      const alpha = clamp(f.ttlMs / f.maxTtlMs, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = f.color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${Math.round(13 * f.scale)}px ui-monospace, monospace`;
      ctx.fillText(f.text, pos.x, pos.y);
      ctx.restore();
    }

    // Drop Preview Badge right above hovered target cell
    if (dropPreview && dropPreview.preview.action !== 'invalid') {
      const tRect = getCellRect(this.layout, dropPreview.col, dropPreview.row);
      const badgeLabel =
        dropPreview.preview.action === 'merge'
          ? `合体 LV.${dropPreview.preview.resultingTier}!`
          : dropPreview.preview.action === 'swap'
            ? '交换位置'
            : dropPreview.preview.previewLinks.length > 0
              ? dropPreview.preview.previewLinks.map((l) => l.label).slice(0, 2).join(' ')
              : '放置模块';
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

    // Boss HP Bar at top of arena (supports all 5 Bosses!)
    const activeBoss = this.state.enemies.find((e) => e.isBoss);
    if (activeBoss) {
      const bossDef = ENEMY_CATALOG[activeBoss.kind];
      const bw = Math.min(340, arenaRect.width - 36);
      const bx = arenaCenterX - bw / 2;
      const by = arenaRect.y + 12;
      fillRoundedRect(ctx, { x: bx, y: by, width: bw, height: 22 }, 8, 'rgba(8, 13, 26, 0.88)');
      const ratio = clamp((activeBoss.hp + activeBoss.shield) / Math.max(1, activeBoss.maxHp + activeBoss.maxShield), 0, 1);
      fillRoundedRect(ctx, { x: bx + 2, y: by + 2, width: Math.max(4, (bw - 4) * ratio), height: 18 }, 6, bossDef.color);
      strokeRoundedRect(ctx, { x: bx, y: by, width: bw, height: 22 }, 8, bossDef.color, 1.5);
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      drawFittedText(
        ctx,
        `${bossDef.name}  ${activeBoss.hp}${activeBoss.shield > 0 ? ` (+${activeBoss.shield}盾)` : ''}`,
        arenaCenterX,
        by + 11,
        bw - 16,
        11,
        '700',
        9,
      );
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
      drawFittedText(ctx, `★ ${this.state.achievementToastText}`, arenaCenterX, ty + 14, tw - 16, 11, '700', 9);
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
      drawFittedText(ctx, this.state.coachTipText, arenaCenterX, hy + 13, hintW - 16, 11, '700', 9);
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
      drawFittedText(ctx, this.state.waveBannerText, arenaCenterX, by + 15, bw - 16, 13, '700', 10);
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

    drawCanvasPanel(ctx, panel, { fill: COLORS.panel, border: COLORS.border, radius: 14 });

    const padX = panel.x + 14;
    const innerW = panel.width - 28;
    let cursorY = panel.y + 18;

    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    ctx.fillStyle = COLORS.textMuted;
    drawFittedText(ctx, '模块与电路监视器', padX, cursorY, innerW, 11, '700', 10);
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
      const stats = synergies.statsByCell.get(cellIndex(mod.col, mod.row));

      ctx.fillStyle = def.color;
      drawFittedText(ctx, `${def.name}  LV.${mod.tier}`, padX, cursorY, innerW, 17, '700', 13);
      cursorY += 24;

      ctx.fillStyle = COLORS.textMuted;
      drawFittedText(ctx, `${def.roleTag} • 售价 ⚡${getModuleSellValue(mod.kind, mod.tier)}`, padX, cursorY, innerW, 11, '600', 10);
      cursorY += 20;

      if (def.category === 'weapon' && stats) {
        ctx.fillStyle = COLORS.textPrimary;
        drawFittedText(
          ctx,
          `单发 ${Math.round(stats.damage)}  •  攻速 ${stats.fireRate.toFixed(2)}/s`,
          padX,
          cursorY,
          innerW,
          12,
          '600',
          10,
        );
        cursorY += 18;
        drawFittedText(
          ctx,
          `多目标 ×${stats.multiTargets}  •  暴击 ${Math.round(stats.critChance * 100)}%`,
          padX,
          cursorY,
          innerW,
          12,
          '600',
          10,
        );
        cursorY += 18;
        ctx.fillStyle = COLORS.emerald;
        drawFittedText(ctx, `实时预估 DPS: ${stats.estimatedDps}`, padX, cursorY, innerW, 13, '700', 11);
        cursorY += 22;
      } else if (mod.kind === 'bank' && stats) {
        ctx.fillStyle = COLORS.gold;
        drawFittedText(ctx, `波次预计生息: +${stats.bankYield}⚡`, padX, cursorY, innerW, 13, '700', 11);
        cursorY += 22;
      } else if (mod.kind === 'capacitor' && stats) {
        ctx.fillStyle = COLORS.violet;
        drawFittedText(
          ctx,
          `充能 ${mod.chargeCount}/${stats.capacitorThreshold} • 核爆 ${Math.round(stats.capacitorNovaDamage)}`,
          padX,
          cursorY,
          innerW,
          12,
          '700',
          10,
        );
        cursorY += 22;
      }

      if (stats && stats.incomingLinks.length > 0) {
        ctx.fillStyle = COLORS.amber;
        drawFittedText(
          ctx,
          `已连线: ${stats.incomingLinks.map((l) => l.label).join(' / ')}`,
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
      ctx.fillStyle = def.color;
      drawFittedText(ctx, `${def.name} LV.${inspectedOffer.tier} (⚡${inspectedOffer.cost})`, padX, cursorY, innerW, 16, '700', 12);
      cursorY += 24;
      ctx.fillStyle = COLORS.textPrimary;
      const descLines = wrapCanvasText(ctx, def.description, innerW, 11, '400');
      for (const line of descLines.slice(0, 3)) {
        drawFittedText(ctx, line, padX, cursorY, innerW, 11, '400', 9);
        cursorY += 17;
      }
      ctx.fillStyle = COLORS.cyan;
      drawFittedText(ctx, '点击或拖入右侧高亮格子即可部署/合体', padX, cursorY + 4, innerW, 11, '600', 9);
      cursorY += 26;
    } else {
      ctx.fillStyle = COLORS.textPrimary;
      drawFittedText(ctx, '悬停或点击任意模块查看连线', padX, cursorY, innerW, 12, '600', 10);
      cursorY += 22;
      ctx.fillStyle = COLORS.textMuted;
      drawFittedText(ctx, '• 中心主核四邻默认 +20% 攻速', padX, cursorY, innerW, 11, '400', 9);
      cursorY += 18;
      drawFittedText(ctx, '• 同名同阶拖拽重叠即可升阶', padX, cursorY, innerW, 11, '400', 9);
      cursorY += 18;
      drawFittedText(ctx, '• 棱镜/超频/电容放炮台旁叠乘', padX, cursorY, innerW, 11, '400', 9);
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
    drawFittedText(ctx, `已激活协议 (${entries.length})`, padX, py, innerW, 11, '700', 10);
    py += 22;

    if (entries.length === 0) {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
      drawFittedText(ctx, '清完每波后可三选一强力构筑协议', padX, py, innerW, 11, '400', 9);
    } else {
      const maxY = panel.y + panel.height - 46;
      for (const [pid, stacks] of entries) {
        if (py > maxY) break;
        const pdef = getProtocolById(pid);
        if (!pdef) continue;
        fillRoundedRect(ctx, { x: padX, y: py, width: innerW, height: 28 }, 7, COLORS.surface);
        strokeRoundedRect(ctx, { x: padX, y: py, width: innerW, height: 28 }, 7, pdef.accent, 1);
        ctx.fillStyle = pdef.accent;
        drawFittedText(ctx, `${pdef.name}${stacks > 1 ? ` ×${stacks}` : ''}`, padX + 8, py + 7, innerW - 16, 11, '700', 9);
        py += 34;
      }
    }

    // Breaker status footer
    const footY = panel.y + panel.height - 28;
    ctx.fillStyle = this.state.breakerAvailable ? COLORS.emerald : COLORS.textMuted;
    drawFittedText(
      ctx,
      this.state.breakerAvailable ? '● 紧急熔断保命：就绪（1次/局）' : '○ 紧急熔断保命：已触发',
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

    drawCanvasPanel(ctx, panel, { fill: COLORS.panel, border: COLORS.border, radius: 14 });
    const padX = panel.x + 12;
    const innerW = panel.width - 24;

    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = COLORS.textPrimary;
    drawFittedText(ctx, '模块补给站', padX, panel.y + 14, innerW, 15, '700', 12);

    ctx.fillStyle = this.state.wave % 4 === 0 ? COLORS.coral : COLORS.textMuted;
    const waveHint =
      this.state.wave % 4 === 0
        ? `警告：第 ${this.state.wave} 波包含过载母核 BOSS`
        : `第 ${this.state.wave} 波来袭方向：${this.state.nextWaveLanes.length} 面包夹`;
    drawFittedText(ctx, waveHint, padX, panel.y + 38, innerW, 11, '600', 9);

    if (this.state.nextWaveEnemyHpMult > 1) {
      ctx.fillStyle = COLORS.amber;
      drawFittedText(
        ctx,
        `高压扩容契约生效：下波敌血 ×${this.state.nextWaveEnemyHpMult.toFixed(2)}`,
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

    // High-Voltage Expand / WeChat Ad Expand button
    const expandLabel = this.state.isAdEnabled
      ? `看广告扩2格 (${this.state.highVoltageUsesLeft})`
      : `高压扩2格[E] 敌血+15% (${this.state.highVoltageUsesLeft})`;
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
        label: rerollCost === 0 ? '刷新 免费[F]' : `刷新 ⚡${rerollCost}[F]`,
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
        label: canSell ? '出售模块 (+75%)' : '拖至此处出售',
        rect: this.layout.sellBtn,
        accent: canSell ? COLORS.coral : COLORS.border,
      },
      { hovered: Boolean(sellHover), pressed: false },
    );

    // Primary Start Wave button
    const isPrep = this.state.phase === 'prep';
    drawCanvasButton(
      ctx,
      {
        id: 'start-wave',
        label: isPrep ? `启动第 ${this.state.wave} 波 [SPACE]` : `第 ${this.state.wave} 波激战中...`,
        rect: this.layout.startWaveBtn,
        accent: isPrep ? COLORS.cyan : COLORS.emerald,
      },
      {
        hovered: isPrep && pointInRect(this.pointerX, this.pointerY, this.layout.startWaveBtn),
        pressed: false,
      },
    );

    ctx.restore();
  }

  private renderShopCard(ctx: Canvas2DContextLike, idx: number, compact: boolean): void {
    const rect = this.layout.shopCards[idx]!;
    const lockRect = this.layout.shopLockBtns[idx]!;
    const offer = this.state.shop[idx];

    if (!offer || offer.purchased) {
      fillRoundedRect(ctx, rect, 10, 'rgba(15, 23, 42, 0.55)');
      strokeRoundedRect(ctx, rect, 10, 'rgba(42, 59, 92, 0.45)', 1);
      ctx.fillStyle = 'rgba(148, 163, 184, 0.5)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      drawFittedText(ctx, '已部署', rect.x + rect.width / 2, rect.y + rect.height / 2, rect.width - 12, 12, '600', 10);
      return;
    }

    const def = MODULE_CATALOG[offer.kind];
    const affordable = this.state.credits >= offer.cost;
    const isSelected = this.selection.type === 'shop' && this.selection.offerId === offer.offerId;
    const hovered = pointInRect(this.pointerX, this.pointerY, rect);
    const mergeTargets = findMergeTargetsOnBoard(this.state, offer.kind, offer.tier);
    const canMerge = mergeTargets.length > 0;
    const catBg =
      def.categoryLabel === '武器'
        ? 'rgba(56, 189, 248, 0.22)'
        : def.categoryLabel === '辅助'
          ? 'rgba(245, 158, 11, 0.24)'
          : 'rgba(250, 204, 21, 0.24)';
    const catFg =
      def.categoryLabel === '武器'
        ? COLORS.cyan
        : def.categoryLabel === '辅助'
          ? COLORS.amber
          : COLORS.gold;

    fillRoundedRect(ctx, rect, 10, isSelected ? '#1E314F' : hovered ? '#1B2A44' : COLORS.surface);
    strokeRoundedRect(
      ctx,
      rect,
      10,
      isSelected ? COLORS.cyan : canMerge ? COLORS.amber : hovered ? def.color : COLORS.border,
      isSelected ? 2.4 : canMerge ? 1.9 : 1.3,
    );

    ctx.save();
    if (!compact) {
      // Landscape card layout: icon on left, [Category] + Name + plain 1-line effect + Price & Merge badge
      const iconCx = rect.x + 30;
      const iconCy = rect.y + rect.height / 2;
      drawModuleGlyph(ctx, offer.kind, offer.tier, iconCx, iconCy, 18, {
        elapsedMs: this.state.elapsedMs,
        alpha: affordable ? 1 : 0.45,
        showPips: offer.tier > 1,
      });

      const tx = rect.x + 56;
      const maxTw = rect.width - 106;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';

      // Category pill [武器] / [辅助] / [经济]
      fillRoundedRect(ctx, { x: tx, y: rect.y + 10, width: 32, height: 17 }, 4, catBg);
      ctx.fillStyle = catFg;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      drawFittedText(ctx, def.categoryLabel, tx + 16, rect.y + 18.5, 28, 10, '700', 8);

      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = affordable ? COLORS.textPrimary : COLORS.textMuted;
      drawFittedText(
        ctx,
        `${def.name}${offer.tier > 1 ? ` L${offer.tier}` : ''}`,
        tx + 37,
        rect.y + 11,
        Math.max(40, maxTw - 37),
        14,
        '700',
        11,
      );

      // Plain-language 1-line summary so beginners understand immediately!
      ctx.fillStyle = COLORS.textMuted;
      drawFittedText(ctx, def.plainSummary, tx, rect.y + 34, rect.width - 66, 11, '600', 9);

      // Bottom row: Cost + Shortcut + Live "★可合体!" badge
      ctx.fillStyle = affordable ? COLORS.gold : COLORS.coral;
      drawFittedText(ctx, `⚡${offer.cost}  [${idx + 1}]`, tx, rect.y + rect.height - 23, 72, 12, '700', 10);

      if (canMerge) {
        const badgeRect: Rect = {
          x: rect.x + rect.width - 78,
          y: rect.y + rect.height - 26,
          width: 68,
          height: 19,
        };
        fillRoundedRect(ctx, badgeRect, 5, COLORS.amber);
        ctx.fillStyle = '#080D1A';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        drawFittedText(ctx, '★可合体!', badgeRect.x + badgeRect.width / 2, badgeRect.y + 9.5, 62, 10, '700', 8);
      }
    } else {
      // Portrait compact card layout: category badge top-left, merge sparkle top, icon, name + role + cost
      fillRoundedRect(ctx, { x: rect.x + 5, y: rect.y + 5, width: 22, height: 16 }, 4, catBg);
      ctx.fillStyle = catFg;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      drawFittedText(ctx, def.categoryLabel.slice(0, 1), rect.x + 16, rect.y + 13, 18, 9, '700', 8);

      drawModuleGlyph(ctx, offer.kind, offer.tier, rect.x + rect.width / 2, rect.y + 30, 14, {
        elapsedMs: this.state.elapsedMs,
        alpha: affordable ? 1 : 0.45,
        showPips: false,
      });

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = affordable ? COLORS.textPrimary : COLORS.textMuted;
      drawFittedText(
        ctx,
        canMerge ? `${def.shortName} ★合体` : `${def.shortName}${offer.tier > 1 ? ` L${offer.tier}` : ''}`,
        rect.x + rect.width / 2,
        rect.y + rect.height - 39,
        rect.width - 8,
        11,
        '700',
        9,
      );
      ctx.fillStyle = canMerge ? COLORS.amber : def.color;
      drawFittedText(
        ctx,
        def.roleTag,
        rect.x + rect.width / 2,
        rect.y + rect.height - 25,
        rect.width - 8,
        9,
        '600',
        8,
      );
      ctx.fillStyle = affordable ? COLORS.gold : COLORS.coral;
      drawFittedText(
        ctx,
        `⚡${offer.cost}`,
        rect.x + rect.width / 2,
        rect.y + rect.height - 11,
        rect.width - 10,
        11,
        '700',
        9,
      );
    }

    // Lock mini badge
    fillRoundedRect(ctx, lockRect, 5, offer.locked ? COLORS.amber : 'rgba(8, 13, 26, 0.72)');
    strokeRoundedRect(ctx, lockRect, 5, offer.locked ? COLORS.amber : COLORS.border, 1);
    ctx.fillStyle = offer.locked ? '#080D1A' : COLORS.textMuted;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    drawFittedText(
      ctx,
      offer.locked ? '锁' : '留',
      lockRect.x + lockRect.width / 2,
      lockRect.y + lockRect.height / 2,
      lockRect.width - 4,
      10,
      '700',
      8,
    );

    ctx.restore();
  }

  private renderMobileContextBar(
    ctx: Canvas2DContextLike,
    synergies: ReturnType<typeof computeBoardSynergies>,
  ): void {
    const bar = this.layout.contextBar;
    if (!bar) return;

    drawCanvasPanel(ctx, bar, { fill: COLORS.panel, border: COLORS.border, radius: 10 });

    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const midY = bar.y + bar.height / 2;
    const textMaxW = Math.max(80, (this.layout.protocolToggleBtn?.x ?? this.layout.sellBtn.x) - bar.x - 16);

    let summary = `DPS ${synergies.totalEstimatedDps} • 积分 ${this.state.score}`;
    let color = COLORS.textPrimary;

    if (this.selection.type === 'cell') {
      const cell = getCell(this.state.grid, this.selection.col, this.selection.row);
      if (cell?.module) {
        const def = MODULE_CATALOG[cell.module.kind];
        const st = synergies.statsByCell.get(cellIndex(cell.col, cell.row));
        summary = `${def.shortName} LV.${cell.module.tier} ${st?.estimatedDps ? `DPS:${st.estimatedDps}` : def.roleTag}`;
        color = def.color;
      }
    } else if (this.selection.type === 'shop') {
      const offerId = this.selection.offerId;
      const offer = this.state.shop.find((o) => o.offerId === offerId);
      if (offer) {
        const def = MODULE_CATALOG[offer.kind];
        summary = `已选 ${def.name}：点击棋盘空格/同名合体`;
        color = COLORS.cyan;
      }
    }

    ctx.fillStyle = color;
    drawFittedText(ctx, summary, bar.x + 10, midY, textMaxW, 11, '700', 9);

    // Protocols toggle pill
    if (this.layout.protocolToggleBtn) {
      const pCount = Object.values(this.state.activeProtocols).reduce((a, b) => a + b, 0);
      const pr = this.layout.protocolToggleBtn;
      fillRoundedRect(ctx, pr, 7, COLORS.surface);
      strokeRoundedRect(ctx, pr, 7, COLORS.violet, 1.2);
      ctx.fillStyle = COLORS.violet;
      ctx.textAlign = 'center';
      drawFittedText(ctx, `协议(${pCount})`, pr.x + pr.width / 2, pr.y + pr.height / 2, pr.width - 6, 10, '700', 9);
    }

    // Sell pill
    const canSell = this.selection.type === 'cell';
    const sr = this.layout.sellBtn;
    fillRoundedRect(ctx, sr, 7, canSell ? 'rgba(251, 113, 133, 0.25)' : COLORS.surface);
    strokeRoundedRect(ctx, sr, 7, canSell ? COLORS.coral : COLORS.border, 1.2);
    ctx.fillStyle = canSell ? COLORS.coral : COLORS.textMuted;
    ctx.textAlign = 'center';
    drawFittedText(ctx, '出售', sr.x + sr.width / 2, sr.y + sr.height / 2, sr.width - 6, 11, '700', 9);

    ctx.restore();
  }

  private renderMobileBottomDock(ctx: Canvas2DContextLike): void {
    const dock = this.layout.bottomDock;
    if (!dock) return;

    drawCanvasPanel(ctx, dock, { fill: COLORS.panel, border: COLORS.border, radius: 14 });
    for (let i = 0; i < 3; i += 1) {
      this.renderShopCard(ctx, i, true);
    }

    const rerollCost = getRerollCost(this.state.rerollsThisWave);
    drawCanvasButton(
      ctx,
      {
        id: 'm-reroll',
        label: rerollCost === 0 ? '免费刷新' : `刷新⚡${rerollCost}`,
        rect: this.layout.rerollBtn,
        accent: COLORS.amber,
      },
      { hovered: false, pressed: false },
    );

    drawCanvasButton(
      ctx,
      {
        id: 'm-start',
        label: this.state.phase === 'prep' ? `启动第${this.state.wave}波` : '激战中...',
        rect: this.layout.startWaveBtn,
        accent: this.state.phase === 'prep' ? COLORS.cyan : COLORS.emerald,
      },
      { hovered: false, pressed: false },
    );

    drawCanvasButton(
      ctx,
      {
        id: 'm-expand',
        label: `扩2格(${this.state.highVoltageUsesLeft})`,
        rect: this.layout.expandContractBtn,
        accent: this.state.highVoltageUsesLeft > 0 ? COLORS.violet : COLORS.border,
      },
      { hovered: false, pressed: false },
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
    const pulse = 0.55 + 0.45 * Math.sin(this.state.elapsedMs * 0.008);
    const step = this.state.onboardingStep;

    let stepTitle = '';
    let accent = COLORS.amber;

    ctx.save();

    if (step === 0) {
      const shopDir = this.layout.mode === 'landscape' ? '右侧' : '下方';
      stepTitle = `① 教程 1/3：点或拖${shopDir}【激光塔】到场上【激光L1】→ 合体变强！`;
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
      stepTitle = '② 教程 2/3：把【折射棱镜(辅助)】放到激光塔旁空位 → 激光变双道！';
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
          '放这里!',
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
      stepTitle = `③ 教程 3/3：连线已通（DPS ${totalDps}）！点击【启动第1波】自动开战！`;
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
      drawFittedText(ctx, stepTitle, bx + 12, by + bh / 2, bw - 68, 12, '700', 9);

      const skipRect = this.getOnboardingSkipRect();
      if (skipRect) {
        fillRoundedRect(ctx, skipRect, 6, COLORS.surface);
        strokeRoundedRect(ctx, skipRect, 6, COLORS.border, 1);
        ctx.fillStyle = COLORS.textMuted;
        ctx.textAlign = 'center';
        drawFittedText(ctx, '跳过', skipRect.x + skipRect.width / 2, skipRect.y + skipRect.height / 2, 34, 10, '600', 8);
      }
    }

    ctx.restore();
  }

  private renderMobileProtocolsModal(ctx: Canvas2DContextLike): void {
    const { width, height } = this.viewport;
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
    drawFittedText(ctx, '已激活过载协议（点击任意处关闭）', mx + mw / 2, my + 16, mw - 24, 14, '700', 11);

    const entries = Object.entries(this.state.activeProtocols);
    let y = my + 48;
    ctx.textAlign = 'left';
    if (entries.length === 0) {
      ctx.fillStyle = COLORS.textMuted;
      drawFittedText(ctx, '尚未获取协议，完成第 1 波后可三选一。', mx + 18, y, mw - 36, 12, '400', 10);
    } else {
      for (const [pid, stacks] of entries) {
        if (y > my + mh - 42) break;
        const pdef = getProtocolById(pid);
        if (!pdef) continue;
        fillRoundedRect(ctx, { x: mx + 14, y, width: mw - 28, height: 42 }, 8, COLORS.surface);
        strokeRoundedRect(ctx, { x: mx + 14, y, width: mw - 28, height: 42 }, 8, pdef.accent, 1);
        ctx.fillStyle = pdef.accent;
        drawFittedText(ctx, `${pdef.name}${stacks > 1 ? ` ×${stacks}` : ''}`, mx + 24, y + 6, mw - 48, 12, '700', 10);
        ctx.fillStyle = COLORS.textMuted;
        drawFittedText(ctx, pdef.description, mx + 24, y + 23, mw - 48, 10, '400', 8);
        y += 48;
      }
    }
    ctx.restore();
  }

  private renderDraftOverlay(ctx: Canvas2DContextLike): void {
    const { width, height } = this.viewport;
    ctx.save();
    ctx.fillStyle = 'rgba(4, 8, 18, 0.84)';
    ctx.fillRect(0, 0, width, height);

    const firstCard = this.layout.draftCardRects[0]!;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = COLORS.emerald;
    drawFittedText(
      ctx,
      `第 ${this.state.wave} 波肃清! 选择 1 项过载协议`,
      width / 2,
      firstCard.y - 26,
      width - 36,
      this.layout.mode === 'landscape' ? 24 : 18,
      '700',
      14,
    );
    ctx.fillStyle = COLORS.textMuted;
    drawFittedText(
      ctx,
      '点击卡片或按键盘 [1] [2] [3] 激活强力协同',
      width / 2,
      firstCard.y - 8,
      width - 36,
      12,
      '600',
      10,
    );

    for (let i = 0; i < this.layout.draftCardRects.length; i += 1) {
      const rect = this.layout.draftCardRects[i]!;
      const pid = this.state.draftChoices[i];
      const pdef = pid ? getProtocolById(pid) : undefined;
      if (!pdef) continue;

      const hovered = pointInRect(this.pointerX, this.pointerY, rect);
      fillRoundedRect(ctx, rect, 14, hovered ? '#1D2E4D' : COLORS.panel);
      strokeRoundedRect(ctx, rect, 14, hovered ? pdef.accent : COLORS.border, hovered ? 2.4 : 1.5);

      // Top accent strip
      fillRoundedRect(ctx, { x: rect.x + 12, y: rect.y + 10, width: 58, height: 22 }, 6, pdef.accent);
      ctx.fillStyle = '#080D1A';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      drawFittedText(ctx, pdef.tag, rect.x + 41, rect.y + 21, 50, 11, '700', 9);

      ctx.fillStyle = COLORS.textMuted;
      ctx.textAlign = 'right';
      drawFittedText(ctx, `[${i + 1}]`, rect.x + rect.width - 14, rect.y + 21, 30, 12, '700', 10);

      ctx.textAlign = 'left';
      ctx.fillStyle = COLORS.textPrimary;
      drawFittedText(ctx, pdef.name, rect.x + 14, rect.y + 52, rect.width - 28, 17, '700', 13);

      // Pixel-width-aware clean text wrapping (zero orphan punctuation)
      ctx.fillStyle = COLORS.textMuted;
      const wrapped = wrapCanvasText(ctx, pdef.description, rect.width - 28, 12, '400');
      const maxLines = rect.height > 140 ? 4 : 2;
      for (let li = 0; li < Math.min(wrapped.length, maxLines); li += 1) {
        drawFittedText(ctx, wrapped[li]!, rect.x + 14, rect.y + 82 + li * 20, rect.width - 28, 12, '400', 10);
      }
    }

    // Overload Take-All Contract (Steam) / Ad Take-All (WeChat)
    if (this.state.overloadContractUsesLeft > 0) {
      const canUse = this.state.isAdEnabled || this.state.coreMaxHp > 40;
      const label = this.state.isAdEnabled
        ? `观看激励视频：3 条协议全都要！(余 ${this.state.overloadContractUsesLeft} 次)`
        : `过载契约：-25% 最大护盾 → 3 条协议全都要！(余 ${this.state.overloadContractUsesLeft} 次)`;
      drawCanvasButton(
        ctx,
        {
          id: 'overload-all',
          label,
          rect: this.layout.draftContractBtn,
          accent: canUse ? COLORS.coral : COLORS.border,
        },
        {
          hovered: canUse && pointInRect(this.pointerX, this.pointerY, this.layout.draftContractBtn),
          pressed: false,
        },
      );
    }

    ctx.restore();
  }

  private renderEndModal(ctx: Canvas2DContextLike): void {
    const { width, height } = this.viewport;
    const isVictory = this.state.phase === 'victory';

    ctx.save();
    ctx.fillStyle = 'rgba(4, 8, 18, 0.86)';
    ctx.fillRect(0, 0, width, height);

    const cardW = Math.min(420, width - 32);
    const cardX = (width - cardW) / 2;
    const cardTop = Math.max(24, this.layout.modalPrimaryBtn.y - 180);
    const cardBottom = this.layout.modalSecondaryBtn.y + this.layout.modalSecondaryBtn.height + 20;
    const cardH = cardBottom - cardTop;

    drawCanvasPanel(
      ctx,
      { x: cardX, y: cardTop, width: cardW, height: cardH },
      { fill: COLORS.panel, border: isVictory ? COLORS.emerald : COLORS.coral, radius: 16, lineWidth: 2 },
    );

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = isVictory ? COLORS.emerald : COLORS.coral;
    drawFittedText(
      ctx,
      isVictory ? '核心净化 • 战役通关!' : '护盾击穿 • 矩阵过载失守',
      width / 2,
      cardTop + 38,
      cardW - 32,
      24,
      '700',
      16,
    );

    const lines = [
      `抵达波次：第 ${this.state.wave} 波${isVictory && !this.state.breakerUsed ? '  ★ 无伤熔断徽章' : ''}`,
      `最终积分：${this.state.score}  •  击破敌军：${this.state.totalKills}`,
      `累计伤害：${this.state.totalDamage}  •  获得研究芯片：+${this.state.chipsEarned}`,
    ];

    ctx.fillStyle = COLORS.textPrimary;
    let ly = cardTop + 86;
    for (const line of lines) {
      drawFittedText(ctx, line, width / 2, ly, cardW - 36, 14, '600', 11);
      ly += 28;
    }

    const primaryLabel = isVictory
      ? '挑战无尽过载模式（Wave 13+）'
      : this.state.isAdEnabled && !this.state.wechatReviveUsed
        ? '看激励视频满血复活再战'
        : '再来一局 [SPACE]';

    drawCanvasButton(
      ctx,
      {
        id: 'end-primary',
        label: primaryLabel,
        rect: this.layout.modalPrimaryBtn,
        accent: isVictory ? COLORS.emerald : COLORS.cyan,
      },
      { hovered: pointInRect(this.pointerX, this.pointerY, this.layout.modalPrimaryBtn), pressed: false },
    );

    drawCanvasButton(
      ctx,
      {
        id: 'end-secondary',
        label: '返回主页（升级科技树 / 图鉴）',
        rect: this.layout.modalSecondaryBtn,
        accent: COLORS.amber,
      },
      { hovered: pointInRect(this.pointerX, this.pointerY, this.layout.modalSecondaryBtn), pressed: false },
    );

    ctx.restore();
  }
}
