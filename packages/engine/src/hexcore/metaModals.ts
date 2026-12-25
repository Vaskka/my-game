import {
  ACHIEVEMENT_CATALOG,
  DEMO_MODULE_KINDS,
  ENEMY_CATALOG,
  ENEMY_KINDS,
  getLocalizedAchievement,
  getLocalizedBranchLabel,
  getLocalizedEditionLabel,
  getLocalizedEnemy,
  getLocalizedModule,
  getLocalizedProtocol,
  getLocalizedTechNode,
  getTechNode,
  LOCALE_LABELS,
  MODULE_CATALOG,
  MODULE_KINDS,
  PROTOCOL_CATALOG,
  SUPPORTED_LOCALES,
  t,
  type Canvas2DContextLike,
  type EditionType,
  type LocaleCode,
  type PersistentProgress,
  type TechBranch,
  type ViewportInfo,
} from '@my-game/core';
import {
  drawFittedText,
  fillRoundedRect,
  pointInRect,
  strokeRoundedRect,
  type Rect,
} from '../canvas.js';
import { clamp, easeOutBack, easeOutCubic } from '../easing.js';
import { drawCanvasButton, drawCanvasPanel } from '../ui.js';

export type MetaModalKind = 'none' | 'tech' | 'codex' | 'achievements' | 'settings';
export type CodexTab = 'modules' | 'protocols' | 'enemies';

export interface MetaModalState {
  readonly kind: MetaModalKind;
  readonly codexTab: CodexTab;
  readonly page: number;
}

export interface UserPrefs {
  readonly muted: boolean;
  readonly sfxVolume: number; // 0, 0.25, 0.5, 0.75, 1
  readonly bgmVolume: number; // 0, 0.25, 0.5, 0.75, 1
  readonly shakeScale: number; // 0, 0.5, 1
  readonly locale: LocaleCode;
}

export const DEFAULT_USER_PREFS: UserPrefs = {
  muted: false,
  sfxVolume: 0.75,
  bgmVolume: 0.5,
  shakeScale: 1,
  locale: 'zh-CN',
};

export interface MetaModalHitTargets {
  readonly panelRect: Rect;
  readonly closeBtn: Rect;
  readonly techBuyBtns: readonly { readonly branch: TechBranch; readonly rect: Rect }[];
  readonly codexTabBtns: readonly { readonly tab: CodexTab; readonly rect: Rect }[];
  readonly prevPageBtn: Rect | null;
  readonly nextPageBtn: Rect | null;
  readonly settingsMuteBtn: Rect | null;
  readonly settingsBgmBtns: readonly { readonly value: number; readonly rect: Rect }[];
  readonly settingsSfxBtns: readonly { readonly value: number; readonly rect: Rect }[];
  readonly settingsShakeBtns: readonly { readonly value: number; readonly rect: Rect }[];
  readonly settingsLangBtns: readonly { readonly locale: LocaleCode; readonly rect: Rect }[];
}

const BRANCH_META: readonly { readonly branch: TechBranch; readonly color: string }[] = [
  { branch: 'firepower', color: '#FB7185' },
  { branch: 'economy', color: '#FACC15' },
  { branch: 'shield', color: '#38BDF8' },
  { branch: 'engineering', color: '#A78BFA' },
];

const VOL_VALUES: readonly number[] = [0, 0.25, 0.5, 0.75, 1];
const SHAKE_VALUES: readonly number[] = [0, 0.5, 1];

function getItemsPerPage(viewport: ViewportInfo): number {
  if (viewport.width >= 760) return 8;
  return viewport.height < 690 ? 5 : 6;
}

export function computeMetaModalLayout(
  viewport: ViewportInfo,
  modal: MetaModalState,
): MetaModalHitTargets {
  const isWide = viewport.width >= 760;
  const isCompactH = viewport.height < 690;

  let panelW: number;
  let panelH: number;
  if (modal.kind === 'settings') {
    panelW = Math.min(isWide ? 500 : 344, viewport.width - 16);
    panelH = Math.min(isCompactH ? 464 : 504, viewport.height - 20);
  } else {
    panelW = Math.min(isWide ? 760 : 374, viewport.width - 16);
    panelH = Math.min(isWide ? 560 : isCompactH ? 596 : 640, viewport.height - 24);
  }

  const panelRect: Rect = {
    x: Math.round((viewport.width - panelW) / 2),
    y: Math.round((viewport.height - panelH) / 2),
    width: panelW,
    height: panelH,
  };

  const closeBtn: Rect = {
    x: panelRect.x + panelRect.width - 74,
    y: panelRect.y + 12,
    width: 62,
    height: 30,
  };

  const techBuyBtns: { branch: TechBranch; rect: Rect }[] = [];
  if (modal.kind === 'tech') {
    const startY = panelRect.y + 64;
    const availH = panelRect.height - 80;
    const gap = isCompactH ? 8 : 10;
    const rowH = Math.min(106, Math.floor((availH - gap * 3) / 4));
    for (let i = 0; i < BRANCH_META.length; i += 1) {
      const y = startY + i * (rowH + gap);
      const btnW = isWide ? 148 : 92;
      const btnH = Math.min(42, rowH - 16);
      techBuyBtns.push({
        branch: BRANCH_META[i]!.branch,
        rect: {
          x: panelRect.x + panelRect.width - 24 - btnW,
          y: y + Math.round((rowH - btnH) / 2),
          width: btnW,
          height: btnH,
        },
      });
    }
  }

  const codexTabBtns: { tab: CodexTab; rect: Rect }[] = [];
  if (modal.kind === 'codex') {
    const tabs: readonly CodexTab[] = ['modules', 'protocols', 'enemies'];
    const tw = Math.floor((panelRect.width - 28 - 16) / 3);
    for (let i = 0; i < tabs.length; i += 1) {
      codexTabBtns.push({
        tab: tabs[i]!,
        rect: {
          x: panelRect.x + 14 + i * (tw + 8),
          y: panelRect.y + 50,
          width: tw,
          height: 30,
        },
      });
    }
  }

  let prevPageBtn: Rect | null = null;
  let nextPageBtn: Rect | null = null;
  if (modal.kind === 'codex' || modal.kind === 'achievements') {
    const py = panelRect.y + panelRect.height - 44;
    prevPageBtn = { x: panelRect.x + 14, y: py, width: 88, height: 32 };
    nextPageBtn = { x: panelRect.x + panelRect.width - 102, y: py, width: 88, height: 32 };
  }

  let settingsMuteBtn: Rect | null = null;
  const settingsBgmBtns: { value: number; rect: Rect }[] = [];
  const settingsSfxBtns: { value: number; rect: Rect }[] = [];
  const settingsShakeBtns: { value: number; rect: Rect }[] = [];
  const settingsLangBtns: { locale: LocaleCode; rect: Rect }[] = [];

  if (modal.kind === 'settings') {
    const innerX = panelRect.x + 14;
    const innerW = panelRect.width - 28;
    const rowGap = isCompactH ? 8 : 11;
    const row1Y = panelRect.y + 54;
    const row1H = isCompactH ? 40 : 44;
    const segRowH = isCompactH ? 60 : 66;
    const btnH = isCompactH ? 26 : 28;
    const btnOffsetY = isCompactH ? 27 : 30;

    settingsMuteBtn = {
      x: innerX + innerW - 114,
      y: row1Y + Math.round((row1H - 30) / 2),
      width: 102,
      height: 30,
    };

    const row2Y = row1Y + row1H + rowGap;
    const volGap = 6;
    const volW = Math.floor((innerW - 20 - volGap * (VOL_VALUES.length - 1)) / VOL_VALUES.length);
    for (let i = 0; i < VOL_VALUES.length; i += 1) {
      settingsBgmBtns.push({
        value: VOL_VALUES[i]!,
        rect: {
          x: innerX + 10 + i * (volW + volGap),
          y: row2Y + btnOffsetY,
          width: volW,
          height: btnH,
        },
      });
    }

    const row3Y = row2Y + segRowH + rowGap;
    for (let i = 0; i < VOL_VALUES.length; i += 1) {
      settingsSfxBtns.push({
        value: VOL_VALUES[i]!,
        rect: {
          x: innerX + 10 + i * (volW + volGap),
          y: row3Y + btnOffsetY,
          width: volW,
          height: btnH,
        },
      });
    }

    const row4Y = row3Y + segRowH + rowGap;
    const shakeGap = 8;
    const shakeW = Math.floor((innerW - 20 - shakeGap * (SHAKE_VALUES.length - 1)) / SHAKE_VALUES.length);
    for (let i = 0; i < SHAKE_VALUES.length; i += 1) {
      settingsShakeBtns.push({
        value: SHAKE_VALUES[i]!,
        rect: {
          x: innerX + 10 + i * (shakeW + shakeGap),
          y: row4Y + btnOffsetY,
          width: shakeW,
          height: btnH,
        },
      });
    }

    const row5Y = row4Y + segRowH + rowGap;
    const langGap = 6;
    const langW = Math.floor((innerW - 20 - langGap * (SUPPORTED_LOCALES.length - 1)) / SUPPORTED_LOCALES.length);
    for (let i = 0; i < SUPPORTED_LOCALES.length; i += 1) {
      settingsLangBtns.push({
        locale: SUPPORTED_LOCALES[i]!,
        rect: {
          x: innerX + 10 + i * (langW + langGap),
          y: row5Y + btnOffsetY,
          width: langW,
          height: btnH,
        },
      });
    }
  }

  return {
    panelRect,
    closeBtn,
    techBuyBtns,
    codexTabBtns,
    prevPageBtn,
    nextPageBtn,
    settingsMuteBtn,
    settingsBgmBtns,
    settingsSfxBtns,
    settingsShakeBtns,
    settingsLangBtns,
  };
}

export function getMetaModalTotalPages(
  viewport: ViewportInfo,
  modal: MetaModalState,
): number {
  const perPage = getItemsPerPage(viewport);
  if (modal.kind === 'achievements') {
    return Math.max(1, Math.ceil(ACHIEVEMENT_CATALOG.length / perPage));
  }
  if (modal.kind === 'codex') {
    const total =
      modal.codexTab === 'modules'
        ? MODULE_KINDS.length
        : modal.codexTab === 'protocols'
          ? PROTOCOL_CATALOG.length
          : ENEMY_KINDS.length;
    return Math.max(1, Math.ceil(total / perPage));
  }
  return 1;
}

export function renderMetaModal(
  ctx: Canvas2DContextLike,
  viewport: ViewportInfo,
  modal: MetaModalState,
  progress: PersistentProgress,
  pointerX: number,
  pointerY: number,
  opts?: {
    readonly prefs?: UserPrefs;
    readonly animProgress?: number;
    readonly edition?: EditionType;
    readonly editionLabel?: string | undefined;
    readonly pointerDown?: boolean;
  },
): void {
  if (modal.kind === 'none') return;
  const targets = computeMetaModalLayout(viewport, modal);
  const { panelRect, closeBtn } = targets;
  const isWide = viewport.width >= 760;
  const isCompactH = viewport.height < 690;
  const anim = clamp(opts?.animProgress ?? 1, 0, 1);
  const backdropAlpha = 0.86 * easeOutCubic(anim);
  const panelScale = 0.94 + 0.06 * easeOutBack(anim);
  const prefs = opts?.prefs ?? DEFAULT_USER_PREFS;
  const locale = prefs.locale;
  const pointerDown = Boolean(opts?.pointerDown);
  const edition = opts?.edition ?? 'web_playtest';

  ctx.save();
  ctx.fillStyle = `rgba(4, 8, 18, ${backdropAlpha.toFixed(2)})`;
  ctx.fillRect(0, 0, viewport.width, viewport.height);

  const pcx = panelRect.x + panelRect.width / 2;
  const pcy = panelRect.y + panelRect.height / 2;
  ctx.translate(pcx, pcy);
  ctx.scale(panelScale, panelScale);
  ctx.translate(-pcx, -pcy);
  ctx.globalAlpha = clamp(anim * 1.4, 0, 1);

  drawCanvasPanel(ctx, panelRect, {
    fill: '#0F172A',
    border: modal.kind === 'settings' ? '#A78BFA' : '#38BDF8',
    radius: 16,
    lineWidth: 2,
  });

  // Title + Chips header
  const headerTitle =
    modal.kind === 'tech'
      ? t(locale, 'techHeader', { chips: progress.totalChips })
      : modal.kind === 'codex'
        ? t(locale, 'codexHeader', {
            m: progress.codex.modulesSeen.length,
            p: progress.codex.protocolsSeen.length,
            e: progress.codex.enemiesDefeated.length,
          })
        : modal.kind === 'settings'
          ? t(locale, 'settingsTitle')
          : t(locale, 'achHeader', { cur: progress.achievements.length, chips: progress.totalChips });

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#F8FAFC';
  drawFittedText(
    ctx,
    headerTitle,
    panelRect.x + 16,
    panelRect.y + 27,
    panelRect.width - 102,
    isWide ? 16 : 13,
    '700',
    10,
  );

  // Close pill
  const closeHover = pointInRect(pointerX, pointerY, closeBtn);
  fillRoundedRect(ctx, closeBtn, 8, closeHover ? '#334155' : '#162238');
  strokeRoundedRect(ctx, closeBtn, 8, closeHover ? '#FB7185' : '#2A3B5C', 1.4);
  ctx.fillStyle = '#F8FAFC';
  ctx.textAlign = 'center';
  drawFittedText(ctx, t(locale, 'modalClose'), closeBtn.x + closeBtn.width / 2, closeBtn.y + closeBtn.height / 2, 50, 12, '700', 9);

  if (modal.kind === 'settings') {
    const innerX = panelRect.x + 14;
    const innerW = panelRect.width - 28;
    const rowGap = isCompactH ? 8 : 11;
    const row1Y = panelRect.y + 54;
    const row1H = isCompactH ? 40 : 44;
    const segRowH = isCompactH ? 60 : 66;
    const titleOffsetY = isCompactH ? 13 : 15;

    // Row 1: Master Mute Toggle
    fillRoundedRect(ctx, { x: innerX, y: row1Y, width: innerW, height: row1H }, 12, '#162238');
    strokeRoundedRect(ctx, { x: innerX, y: row1Y, width: innerW, height: row1H }, 12, '#2A3B5C', 1.2);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#F8FAFC';
    drawFittedText(ctx, t(locale, 'settingsMasterAudio'), innerX + 12, row1Y + row1H / 2, innerW - 140, 13, '700', 10);

    if (targets.settingsMuteBtn) {
      const mBtn = targets.settingsMuteBtn;
      const hovered = pointInRect(pointerX, pointerY, mBtn);
      fillRoundedRect(ctx, mBtn, 8, prefs.muted ? '#334155' : '#38BDF8');
      strokeRoundedRect(ctx, mBtn, 8, hovered ? '#F8FAFC' : prefs.muted ? '#FB7185' : '#38BDF8', 1.4);
      ctx.fillStyle = prefs.muted ? '#FB7185' : '#080D1A';
      ctx.textAlign = 'center';
      drawFittedText(
        ctx,
        prefs.muted ? t(locale, 'settingsSoundOff') : t(locale, 'settingsSoundOn'),
        mBtn.x + mBtn.width / 2,
        mBtn.y + mBtn.height / 2,
        mBtn.width - 10,
        11,
        '700',
        9,
      );
    }

    const drawSegRow = (
      y: number,
      title: string,
      subtitle: string,
      accent: string,
      btns: readonly { readonly rect: Rect; readonly active: boolean; readonly label: string }[],
    ): void => {
      fillRoundedRect(ctx, { x: innerX, y, width: innerW, height: segRowH }, 12, '#162238');
      strokeRoundedRect(ctx, { x: innerX, y, width: innerW, height: segRowH }, 12, '#2A3B5C', 1.2);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#F8FAFC';
      drawFittedText(ctx, title, innerX + 12, y + titleOffsetY, innerW * 0.56, 12, '700', 10);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#94A3B8';
      drawFittedText(ctx, subtitle, innerX + innerW - 12, y + titleOffsetY, innerW * 0.42, 10, '600', 8);

      for (const b of btns) {
        const hovered = pointInRect(pointerX, pointerY, b.rect);
        fillRoundedRect(ctx, b.rect, 7, b.active ? accent : hovered ? '#25354D' : '#0B1120');
        strokeRoundedRect(ctx, b.rect, 7, b.active || hovered ? accent : '#2A3B5C', 1.2);
        ctx.fillStyle = b.active ? '#080D1A' : '#CBD5E1';
        ctx.textAlign = 'center';
        drawFittedText(ctx, b.label, b.rect.x + b.rect.width / 2, b.rect.y + b.rect.height / 2, b.rect.width - 6, 11, '700', 8);
      }
    };

    const volLabels = [t(locale, 'volOff'), '25%', '50%', '75%', '100%'];
    const row2Y = row1Y + row1H + rowGap;
    drawSegRow(
      row2Y,
      t(locale, 'settingsBgmTitle'),
      prefs.muted ? t(locale, 'settingsSoundOff') : t(locale, 'settingsBgmSub', { pct: Math.round(prefs.bgmVolume * 100) }),
      '#A78BFA',
      targets.settingsBgmBtns.map((b, i) => ({
        rect: b.rect,
        active: Math.abs(prefs.bgmVolume - b.value) < 0.05,
        label: volLabels[i]!,
      })),
    );

    const row3Y = row2Y + segRowH + rowGap;
    drawSegRow(
      row3Y,
      t(locale, 'settingsSfxTitle'),
      prefs.muted ? t(locale, 'settingsSoundOff') : t(locale, 'settingsSfxSub', { pct: Math.round(prefs.sfxVolume * 100) }),
      '#38BDF8',
      targets.settingsSfxBtns.map((b, i) => ({
        rect: b.rect,
        active: Math.abs(prefs.sfxVolume - b.value) < 0.05,
        label: volLabels[i]!,
      })),
    );

    const shakeLabels = [
      t(locale, 'settingsShakeOff'),
      t(locale, 'settingsShakeLow'),
      t(locale, 'settingsShakeStd'),
    ];
    const row4Y = row3Y + segRowH + rowGap;
    drawSegRow(
      row4Y,
      t(locale, 'settingsShakeTitle'),
      prefs.shakeScale === 0 ? shakeLabels[0]! : prefs.shakeScale < 1 ? shakeLabels[1]! : shakeLabels[2]!,
      '#F59E0B',
      targets.settingsShakeBtns.map((b, i) => ({
        rect: b.rect,
        active: Math.abs(prefs.shakeScale - b.value) < 0.05,
        label: shakeLabels[i]!,
      })),
    );

    const row5Y = row4Y + segRowH + rowGap;
    drawSegRow(
      row5Y,
      t(locale, 'settingsLangTitle'),
      t(locale, 'settingsLangSub'),
      '#34D399',
      targets.settingsLangBtns.map((b) => ({
        rect: b.rect,
        active: prefs.locale === b.locale,
        label: LOCALE_LABELS[b.locale],
      })),
    );

    // Clean compliance & version footer
    const editionLabel = opts?.editionLabel ?? getLocalizedEditionLabel(edition, locale);
    ctx.fillStyle = '#64748B';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    drawFittedText(
      ctx,
      t(locale, 'settingsFooter', { edition: editionLabel }),
      panelRect.x + panelRect.width / 2,
      panelRect.y + panelRect.height - 16,
      panelRect.width - 28,
      10,
      '600',
      8,
    );
  } else if (modal.kind === 'tech') {
    const startY = panelRect.y + 64;
    const availH = panelRect.height - 80;
    const gap = isCompactH ? 8 : 10;
    const rowH = Math.min(106, Math.floor((availH - gap * 3) / 4));

    for (let i = 0; i < BRANCH_META.length; i += 1) {
      const bm = BRANCH_META[i]!;
      const y = startY + i * (rowH + gap);
      const rowRect: Rect = {
        x: panelRect.x + 14,
        y,
        width: panelRect.width - 28,
        height: rowH,
      };
      fillRoundedRect(ctx, rowRect, 12, '#162238');
      strokeRoundedRect(ctx, rowRect, 12, '#2A3B5C', 1.2);

      const level = progress.techLevels[bm.branch] ?? 0;
      const nextNode = level < 4 ? getTechNode(bm.branch, level + 1) : undefined;
      const nextLoc = nextNode ? getLocalizedTechNode(bm.branch, level + 1, locale) : undefined;
      const buyBtn = targets.techBuyBtns[i]!.rect;
      const textMaxW = buyBtn.x - rowRect.x - 18;

      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = bm.color;
      drawFittedText(
        ctx,
        `${getLocalizedBranchLabel(bm.branch, locale)}  (LV.${level}/4)`,
        rowRect.x + 12,
        y + 10,
        textMaxW,
        15,
        '700',
        10,
      );

      // 4-step tier progress pips
      const pipW = Math.min(44, Math.floor((textMaxW - 24) / 4));
      for (let tIdx = 0; tIdx < 4; tIdx += 1) {
        fillRoundedRect(
          ctx,
          { x: rowRect.x + 12 + tIdx * (pipW + 6), y: y + 33, width: pipW, height: 7 },
          3,
          tIdx < level ? bm.color : '#0B1120',
        );
      }

      ctx.fillStyle = '#CBD5E1';
      const descText =
        nextNode && nextLoc
          ? t(locale, 'techNextNode', { name: nextLoc.name, desc: nextLoc.description })
          : t(locale, 'techMaxed');
      drawFittedText(ctx, descText, rowRect.x + 12, y + 48, textMaxW, 12, '600', 8);

      const canAfford = Boolean(nextNode && progress.totalChips >= nextNode.cost);
      const btnHover = canAfford && pointInRect(pointerX, pointerY, buyBtn);
      drawCanvasButton(
        ctx,
        {
          id: `tech-${bm.branch}`,
          label: nextNode ? t(locale, 'techBtnUpgrade', { cost: nextNode.cost }) : t(locale, 'techBtnMaxed'),
          rect: buyBtn,
          accent: nextNode ? (canAfford ? bm.color : '#475569') : '#34D399',
        },
        { hovered: btnHover, pressed: btnHover && pointerDown },
      );
    }
  } else if (modal.kind === 'codex' || modal.kind === 'achievements') {
    if (modal.kind === 'codex') {
      const tabLabels: Record<CodexTab, string> = {
        modules: t(locale, 'codexTabModules'),
        protocols: t(locale, 'codexTabProtocols'),
        enemies: t(locale, 'codexTabEnemies'),
      };
      for (const tb of targets.codexTabBtns) {
        const active = tb.tab === modal.codexTab;
        fillRoundedRect(ctx, tb.rect, 8, active ? '#38BDF8' : '#162238');
        strokeRoundedRect(ctx, tb.rect, 8, active ? '#38BDF8' : '#2A3B5C', 1.3);
        ctx.fillStyle = active ? '#080D1A' : '#F8FAFC';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        drawFittedText(ctx, tabLabels[tb.tab], tb.rect.x + tb.rect.width / 2, tb.rect.y + tb.rect.height / 2, tb.rect.width - 10, 12, '700', 8);
      }
    }

    const totalPages = getMetaModalTotalPages(viewport, modal);
    const page = Math.max(0, Math.min(totalPages - 1, modal.page));
    const perPage = getItemsPerPage(viewport);
    const cols = isWide ? 2 : 1;
    const rows = Math.ceil(perPage / cols);
    const listTop = modal.kind === 'codex' ? panelRect.y + 88 : panelRect.y + 58;
    const listBottom = panelRect.y + panelRect.height - 54;
    const gap = isCompactH ? 6 : 8;
    const cellW = Math.floor((panelRect.width - 28 - gap * (cols - 1)) / cols);
    const cellH = Math.floor((listBottom - listTop - gap * (rows - 1)) / rows);

    const items: { title: string; subtitle: string; desc: string; accent: string; unlocked: boolean }[] = [];

    if (modal.kind === 'achievements') {
      for (const a of ACHIEVEMENT_CATALOG) {
        const unlocked = progress.achievements.includes(a.id);
        const loc = getLocalizedAchievement(a.id, locale);
        items.push({
          title: `${unlocked ? '★ ' : '○ '}${loc.name}`,
          subtitle: unlocked
            ? t(locale, 'achUnlocked', { n: a.rewardChips })
            : t(locale, 'achReward', { n: a.rewardChips }),
          desc: loc.description,
          accent: unlocked ? a.accent : '#475569',
          unlocked,
        });
      }
    } else if (modal.codexTab === 'modules') {
      for (const mk of MODULE_KINDS) {
        const def = MODULE_CATALOG[mk];
        const loc = getLocalizedModule(mk, locale);
        const seen = progress.codex.modulesSeen.includes(mk);
        const demoLocked = edition === 'steam_demo' && !DEMO_MODULE_KINDS.includes(mk);
        items.push({
          title: `[${loc.categoryLabel}] ${loc.name}`,
          subtitle: `${t(locale, 'codexCostTag', { cost: def.cost, role: loc.roleTag })}${
            demoLocked ? t(locale, 'codexDemoLocked') : seen ? '' : t(locale, 'codexUnseen')
          }`,
          desc: loc.plainSummary,
          accent: demoLocked ? '#475569' : seen ? def.color : '#475569',
          unlocked: seen && !demoLocked,
        });
      }
    } else if (modal.codexTab === 'protocols') {
      for (const p of PROTOCOL_CATALOG) {
        const seen = progress.codex.protocolsSeen.includes(p.id);
        const loc = getLocalizedProtocol(p.id, locale);
        items.push({
          title: `[${loc.tag}] ${loc.name}`,
          subtitle: seen
            ? t(locale, 'codexProtoSeen', { max: p.maxStacks })
            : t(locale, 'codexProtoUnseen', { max: p.maxStacks }),
          desc: loc.description,
          accent: seen ? p.accent : '#475569',
          unlocked: seen,
        });
      }
    } else {
      for (const ek of ENEMY_KINDS) {
        const def = ENEMY_CATALOG[ek];
        const loc = getLocalizedEnemy(ek, locale);
        const seen = progress.codex.enemiesDefeated.includes(ek);
        items.push({
          title: `${def.isBoss ? '👑 ' : ''}${loc.name}`,
          subtitle: t(locale, 'codexEnemyStat', {
            hp: def.baseHp,
            shield: def.baseShield > 0 ? `+${def.baseShield}` : '',
            reward: def.reward,
          }),
          desc: loc.trait,
          accent: seen ? def.color : '#475569',
          unlocked: seen,
        });
      }
    }

    const slice = items.slice(page * perPage, (page + 1) * perPage);
    for (let i = 0; i < slice.length; i += 1) {
      const it = slice[i]!;
      const col = i % cols;
      const row = Math.floor(i / cols);
      const r: Rect = {
        x: panelRect.x + 14 + col * (cellW + gap),
        y: listTop + row * (cellH + gap),
        width: cellW,
        height: cellH,
      };
      fillRoundedRect(ctx, r, 10, it.unlocked ? '#162238' : '#101829');
      strokeRoundedRect(ctx, r, 10, it.accent, it.unlocked ? 1.4 : 1);

      const padTop = Math.max(6, Math.round(cellH * 0.1));
      const subY = Math.round(r.y + padTop + Math.min(19, cellH * 0.27));
      const descY = Math.round(subY + Math.min(17, cellH * 0.26));

      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = it.unlocked ? it.accent : '#94A3B8';
      drawFittedText(ctx, it.title, r.x + 10, r.y + padTop, r.width - 20, 13, '700', 9);

      ctx.fillStyle = '#94A3B8';
      drawFittedText(ctx, it.subtitle, r.x + 10, subY, r.width - 20, 10, '600', 8);

      ctx.fillStyle = it.unlocked ? '#E2E8F0' : '#64748B';
      drawFittedText(ctx, it.desc, r.x + 10, descY, r.width - 20, 11, '400', 8);
    }

    // Pagination footer
    if (targets.prevPageBtn && targets.nextPageBtn) {
      const drawPager = (rect: Rect, label: string, enabled: boolean): void => {
        const hover = enabled && pointInRect(pointerX, pointerY, rect);
        fillRoundedRect(ctx, rect, 8, hover ? '#25354D' : enabled ? '#162238' : '#0B1120');
        strokeRoundedRect(ctx, rect, 8, enabled ? '#38BDF8' : '#1E293B', 1.2);
        ctx.fillStyle = enabled ? '#F8FAFC' : '#475569';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        drawFittedText(ctx, label, rect.x + rect.width / 2, rect.y + rect.height / 2, rect.width - 8, 12, '700', 9);
      };
      drawPager(targets.prevPageBtn, t(locale, 'modalPrev'), page > 0);
      drawPager(targets.nextPageBtn, t(locale, 'modalNext'), page < totalPages - 1);

      ctx.fillStyle = '#94A3B8';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      drawFittedText(
        ctx,
        t(locale, 'modalPage', { cur: page + 1, total: totalPages }),
        panelRect.x + panelRect.width / 2,
        targets.prevPageBtn.y + targets.prevPageBtn.height / 2,
        120,
        12,
        '700',
        9,
      );
    }
  }

  ctx.restore();
}
