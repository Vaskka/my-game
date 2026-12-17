import {
  ACHIEVEMENT_CATALOG,
  ENEMY_CATALOG,
  ENEMY_KINDS,
  getTechNode,
  MODULE_CATALOG,
  MODULE_KINDS,
  PROTOCOL_CATALOG,
  type Canvas2DContextLike,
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
import { drawCanvasButton, drawCanvasPanel } from '../ui.js';

export type MetaModalKind = 'none' | 'tech' | 'codex' | 'achievements';
export type CodexTab = 'modules' | 'protocols' | 'enemies';

export interface MetaModalState {
  readonly kind: MetaModalKind;
  readonly codexTab: CodexTab;
  readonly page: number;
}

export interface MetaModalHitTargets {
  readonly panelRect: Rect;
  readonly closeBtn: Rect;
  readonly techBuyBtns: readonly { readonly branch: TechBranch; readonly rect: Rect }[];
  readonly codexTabBtns: readonly { readonly tab: CodexTab; readonly rect: Rect }[];
  readonly prevPageBtn: Rect | null;
  readonly nextPageBtn: Rect | null;
}

const BRANCH_META: readonly { readonly branch: TechBranch; readonly label: string; readonly color: string }[] = [
  { branch: 'firepower', label: '火力分支', color: '#FB7185' },
  { branch: 'economy', label: '经济分支', color: '#FACC15' },
  { branch: 'shield', label: '护盾分支', color: '#38BDF8' },
  { branch: 'engineering', label: '工程分支', color: '#A78BFA' },
];

export function computeMetaModalLayout(
  viewport: ViewportInfo,
  modal: MetaModalState,
): MetaModalHitTargets {
  const isWide = viewport.width >= 760;
  const panelW = Math.min(isWide ? 760 : 374, viewport.width - 20);
  const panelH = Math.min(isWide ? 560 : 640, viewport.height - 28);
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
    const startY = panelRect.y + 72;
    const availH = panelRect.height - 92;
    const gap = 10;
    const rowH = Math.min(106, Math.floor((availH - gap * 3) / 4));
    for (let i = 0; i < BRANCH_META.length; i += 1) {
      const y = startY + i * (rowH + gap);
      const btnW = isWide ? 148 : 96;
      techBuyBtns.push({
        branch: BRANCH_META[i]!.branch,
        rect: {
          x: panelRect.x + panelRect.width - 24 - btnW,
          y: y + Math.round((rowH - 42) / 2),
          width: btnW,
          height: 42,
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
          y: panelRect.y + 52,
          width: tw,
          height: 30,
        },
      });
    }
  }

  let prevPageBtn: Rect | null = null;
  let nextPageBtn: Rect | null = null;
  if (modal.kind === 'codex' || modal.kind === 'achievements') {
    const py = panelRect.y + panelRect.height - 46;
    prevPageBtn = { x: panelRect.x + 14, y: py, width: 88, height: 32 };
    nextPageBtn = { x: panelRect.x + panelRect.width - 102, y: py, width: 88, height: 32 };
  }

  return {
    panelRect,
    closeBtn,
    techBuyBtns,
    codexTabBtns,
    prevPageBtn,
    nextPageBtn,
  };
}

export function getMetaModalTotalPages(
  viewport: ViewportInfo,
  modal: MetaModalState,
): number {
  const isWide = viewport.width >= 760;
  const perPage = isWide ? 8 : 6;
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
): void {
  if (modal.kind === 'none') return;
  const targets = computeMetaModalLayout(viewport, modal);
  const { panelRect, closeBtn } = targets;
  const isWide = viewport.width >= 760;

  ctx.save();
  ctx.fillStyle = 'rgba(4, 8, 18, 0.86)';
  ctx.fillRect(0, 0, viewport.width, viewport.height);

  drawCanvasPanel(ctx, panelRect, {
    fill: '#0F172A',
    border: '#38BDF8',
    radius: 16,
    lineWidth: 2,
  });

  // Title + Chips header
  const headerTitle =
    modal.kind === 'tech'
      ? `局外永久科技树  •  可用研究芯片 ⚡${progress.totalChips}`
      : modal.kind === 'codex'
        ? `核心图鉴  (模块 ${progress.codex.modulesSeen.length}/${MODULE_KINDS.length} • 协议 ${progress.codex.protocolsSeen.length}/${PROTOCOL_CATALOG.length} • 敌军 ${progress.codex.enemiesDefeated.length}/${ENEMY_KINDS.length})`
        : `生涯成就  (${progress.achievements.length}/${ACHIEVEMENT_CATALOG.length})  •  芯片 ⚡${progress.totalChips}`;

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
  drawFittedText(ctx, '关闭', closeBtn.x + closeBtn.width / 2, closeBtn.y + closeBtn.height / 2, 50, 12, '700', 10);

  if (modal.kind === 'tech') {
    const startY = panelRect.y + 72;
    const availH = panelRect.height - 92;
    const gap = 10;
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
      const buyBtn = targets.techBuyBtns[i]!.rect;
      const textMaxW = buyBtn.x - rowRect.x - 20;

      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = bm.color;
      drawFittedText(ctx, `${bm.label}  (LV.${level}/4)`, rowRect.x + 14, y + 12, textMaxW, 15, '700', 11);

      // 4-step tier progress pips
      const pipW = Math.min(44, Math.floor((textMaxW - 24) / 4));
      for (let t = 0; t < 4; t += 1) {
        fillRoundedRect(
          ctx,
          { x: rowRect.x + 14 + t * (pipW + 6), y: y + 36, width: pipW, height: 7 },
          3,
          t < level ? bm.color : '#0B1120',
        );
      }

      ctx.fillStyle = '#CBD5E1';
      const descText = nextNode
        ? `下一阶【${nextNode.name}】：${nextNode.description}`
        : '已升至满级（全部永久增益生效）';
      drawFittedText(ctx, descText, rowRect.x + 14, y + 52, textMaxW, 12, '600', 9);

      const canAfford = Boolean(nextNode && progress.totalChips >= nextNode.cost);
      drawCanvasButton(
        ctx,
        {
          id: `tech-${bm.branch}`,
          label: nextNode ? `升级 ⚡${nextNode.cost}` : '已满级',
          rect: buyBtn,
          accent: nextNode ? (canAfford ? bm.color : '#475569') : '#34D399',
        },
        { hovered: canAfford && pointInRect(pointerX, pointerY, buyBtn), pressed: false },
      );
    }
  } else if (modal.kind === 'codex' || modal.kind === 'achievements') {
    if (modal.kind === 'codex') {
      const tabLabels: Record<CodexTab, string> = {
        modules: `模块 (${MODULE_KINDS.length})`,
        protocols: `协议 (${PROTOCOL_CATALOG.length})`,
        enemies: `敌军 (${ENEMY_KINDS.length})`,
      };
      for (const tb of targets.codexTabBtns) {
        const active = tb.tab === modal.codexTab;
        fillRoundedRect(ctx, tb.rect, 8, active ? '#38BDF8' : '#162238');
        strokeRoundedRect(ctx, tb.rect, 8, active ? '#38BDF8' : '#2A3B5C', 1.3);
        ctx.fillStyle = active ? '#080D1A' : '#F8FAFC';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        drawFittedText(ctx, tabLabels[tb.tab], tb.rect.x + tb.rect.width / 2, tb.rect.y + tb.rect.height / 2, tb.rect.width - 10, 12, '700', 9);
      }
    }

    const totalPages = getMetaModalTotalPages(viewport, modal);
    const page = Math.max(0, Math.min(totalPages - 1, modal.page));
    const perPage = isWide ? 8 : 6;
    const cols = isWide ? 2 : 1;
    const rows = Math.ceil(perPage / cols);
    const listTop = modal.kind === 'codex' ? panelRect.y + 92 : panelRect.y + 60;
    const listBottom = panelRect.y + panelRect.height - 56;
    const gap = 8;
    const cellW = Math.floor((panelRect.width - 28 - gap * (cols - 1)) / cols);
    const cellH = Math.floor((listBottom - listTop - gap * (rows - 1)) / rows);

    const items: { title: string; subtitle: string; desc: string; accent: string; unlocked: boolean }[] = [];

    if (modal.kind === 'achievements') {
      for (const a of ACHIEVEMENT_CATALOG) {
        const unlocked = progress.achievements.includes(a.id);
        items.push({
          title: `${unlocked ? '★ ' : '○ '}${a.name}`,
          subtitle: unlocked ? `已解锁 (+${a.rewardChips}芯片)` : `奖励 +${a.rewardChips}芯片`,
          desc: a.description,
          accent: unlocked ? a.accent : '#475569',
          unlocked,
        });
      }
    } else if (modal.codexTab === 'modules') {
      for (const mk of MODULE_KINDS) {
        const def = MODULE_CATALOG[mk];
        const seen = progress.codex.modulesSeen.includes(mk);
        items.push({
          title: `[${def.categoryLabel}] ${def.name}`,
          subtitle: `造价 ⚡${def.cost} • ${def.roleTag}${seen ? '' : ' • 未部署'}`,
          desc: def.plainSummary,
          accent: seen ? def.color : '#475569',
          unlocked: seen,
        });
      }
    } else if (modal.codexTab === 'protocols') {
      for (const p of PROTOCOL_CATALOG) {
        const seen = progress.codex.protocolsSeen.includes(p.id);
        items.push({
          title: `[${p.tag}] ${p.name}`,
          subtitle: seen ? `已收录 • 上限×${p.maxStacks}` : `未激活 • 上限×${p.maxStacks}`,
          desc: p.description,
          accent: seen ? p.accent : '#475569',
          unlocked: seen,
        });
      }
    } else {
      for (const ek of ENEMY_KINDS) {
        const def = ENEMY_CATALOG[ek];
        const seen = progress.codex.enemiesDefeated.includes(ek);
        items.push({
          title: `${def.isBoss ? '👑 ' : ''}${def.name}`,
          subtitle: `基础血 ${def.baseHp}${def.baseShield > 0 ? `+${def.baseShield}盾` : ''} • 赏金⚡${def.reward}`,
          desc: def.trait,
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

      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = it.unlocked ? it.accent : '#94A3B8';
      drawFittedText(ctx, it.title, r.x + 10, r.y + 8, r.width - 20, 13, '700', 10);

      ctx.fillStyle = '#94A3B8';
      drawFittedText(ctx, it.subtitle, r.x + 10, r.y + 27, r.width - 20, 10, '600', 8);

      ctx.fillStyle = it.unlocked ? '#E2E8F0' : '#64748B';
      drawFittedText(ctx, it.desc, r.x + 10, r.y + 44, r.width - 20, 11, '400', 8);
    }

    // Pagination footer
    if (targets.prevPageBtn && targets.nextPageBtn) {
      const drawPager = (rect: Rect, label: string, enabled: boolean): void => {
        fillRoundedRect(ctx, rect, 8, enabled ? '#162238' : '#0B1120');
        strokeRoundedRect(ctx, rect, 8, enabled ? '#38BDF8' : '#1E293B', 1.2);
        ctx.fillStyle = enabled ? '#F8FAFC' : '#475569';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        drawFittedText(ctx, label, rect.x + rect.width / 2, rect.y + rect.height / 2, rect.width - 8, 12, '700', 10);
      };
      drawPager(targets.prevPageBtn, '◀ 上一页', page > 0);
      drawPager(targets.nextPageBtn, '下一页 ▶', page < totalPages - 1);

      ctx.fillStyle = '#94A3B8';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      drawFittedText(
        ctx,
        `第 ${page + 1} / ${totalPages} 页`,
        panelRect.x + panelRect.width / 2,
        targets.prevPageBtn.y + targets.prevPageBtn.height / 2,
        120,
        12,
        '700',
        10,
      );
    }
  }

  ctx.restore();
}
