import { GRID_SIZE, MATRIX_HALF_EXTENT, type ViewportInfo } from '@my-game/core';
import type { Rect } from '../canvas.js';

export interface HexCoreLayout {
  readonly mode: 'landscape' | 'portrait';
  readonly viewport: ViewportInfo;
  readonly topBar: Rect;
  readonly speedBtn: Rect;
  readonly muteBtn: Rect;
  readonly restartBtn: Rect;
  readonly arenaRect: Rect;
  readonly arenaCenterX: number;
  readonly arenaCenterY: number;
  readonly arenaScale: number; // 1 world unit -> arenaScale pixels
  readonly matrixRect: Rect;
  readonly cellSize: number;
  readonly leftPanel: Rect | null;
  readonly rightPanel: Rect | null;
  readonly contextBar: Rect | null;
  readonly bottomDock: Rect | null;
  readonly shopCards: readonly Rect[];
  readonly shopLockBtns: readonly Rect[];
  readonly rerollBtn: Rect;
  readonly expandContractBtn: Rect;
  readonly startWaveBtn: Rect;
  readonly sellBtn: Rect;
  readonly protocolToggleBtn: Rect | null;
  readonly draftCardRects: readonly Rect[];
  readonly draftContractBtn: Rect;
  readonly titleSlotBtns: readonly Rect[];
  readonly titleAscPrevBtn: Rect;
  readonly titleAscNextBtn: Rect;
  readonly titleStartBtn: Rect;
  readonly titleContinueBtn: Rect;
  readonly titleDailyBtn: Rect;
  readonly titleTechBtn: Rect;
  readonly titleCodexBtn: Rect;
  readonly titleAchBtn: Rect;
  readonly modalPrimaryBtn: Rect;
  readonly modalSecondaryBtn: Rect;
}

export function computeHexCoreLayout(viewport: ViewportInfo): HexCoreLayout {
  const isLandscape = viewport.width >= 820 && viewport.width > viewport.height;
  const pad = isLandscape ? 16 : 8;
  const gap = isLandscape ? 12 : 8;

  const topHeight = isLandscape ? 54 : 56;
  const topBar: Rect = {
    x: pad,
    y: pad,
    width: viewport.width - pad * 2,
    height: topHeight,
  };

  const topBtnH = isLandscape ? 34 : 32;
  const topBtnY = topBar.y + Math.round((topBar.height - topBtnH) / 2);
  const restartW = isLandscape ? 64 : 52;
  const muteW = isLandscape ? 56 : 44;
  const speedW = isLandscape ? 56 : 44;
  const restartBtn: Rect = {
    x: topBar.x + topBar.width - 10 - restartW,
    y: topBtnY,
    width: restartW,
    height: topBtnH,
  };
  const muteBtn: Rect = {
    x: restartBtn.x - 6 - muteW,
    y: topBtnY,
    width: muteW,
    height: topBtnH,
  };
  const speedBtn: Rect = {
    x: muteBtn.x - 6 - speedW,
    y: topBtnY,
    width: speedW,
    height: topBtnH,
  };

  let arenaRect: Rect;
  let leftPanel: Rect | null = null;
  let rightPanel: Rect | null = null;
  let contextBar: Rect | null = null;
  let bottomDock: Rect | null = null;
  const shopCards: Rect[] = [];
  const shopLockBtns: Rect[] = [];
  let rerollBtn: Rect;
  let expandContractBtn: Rect;
  let startWaveBtn: Rect;
  let sellBtn: Rect;
  let protocolToggleBtn: Rect | null = null;

  if (isLandscape) {
    const bodyY = topBar.y + topBar.height + gap;
    const bodyH = Math.max(360, viewport.height - bodyY - pad);
    const leftW = Math.min(256, Math.max(204, Math.round(viewport.width * 0.2)));
    const rightW = Math.min(284, Math.max(232, Math.round(viewport.width * 0.22)));
    const arenaX = pad + leftW + gap;
    const arenaW = Math.max(320, viewport.width - pad * 2 - leftW - rightW - gap * 2);

    leftPanel = { x: pad, y: bodyY, width: leftW, height: bodyH };
    arenaRect = { x: arenaX, y: bodyY, width: arenaW, height: bodyH };
    rightPanel = { x: arenaX + arenaW + gap, y: bodyY, width: rightW, height: bodyH };

    const rpInnerX = rightPanel.x + 12;
    const rpInnerW = rightPanel.width - 24;
    const headerReserve = 78;
    const bottomButtonsH = 152;
    const cardsAreaH = Math.max(180, rightPanel.height - headerReserve - bottomButtonsH - 18);
    const cardGap = 8;
    const cardH = Math.min(104, Math.floor((cardsAreaH - cardGap * 2) / 3));
    const cardsStartY = rightPanel.y + headerReserve;

    for (let i = 0; i < 3; i += 1) {
      const cy = cardsStartY + i * (cardH + cardGap);
      shopCards.push({ x: rpInnerX, y: cy, width: rpInnerW, height: cardH });
      shopLockBtns.push({ x: rpInnerX + rpInnerW - 44, y: cy + 8, width: 36, height: 24 });
    }

    const actionsBottom = rightPanel.y + rightPanel.height - 12;
    const startH = 48;
    startWaveBtn = {
      x: rpInnerX,
      y: actionsBottom - startH,
      width: rpInnerW,
      height: startH,
    };

    const row2H = 38;
    const row2Y = startWaveBtn.y - 8 - row2H;
    const halfW = Math.floor((rpInnerW - 8) / 2);
    rerollBtn = { x: rpInnerX, y: row2Y, width: halfW, height: row2H };
    sellBtn = { x: rpInnerX + halfW + 8, y: row2Y, width: rpInnerW - halfW - 8, height: row2H };

    const row3H = 36;
    expandContractBtn = {
      x: rpInnerX,
      y: row2Y - 8 - row3H,
      width: rpInnerW,
      height: row3H,
    };
  } else {
    const isTiny = viewport.height < 700;
    const dockH = isTiny ? 156 : 178;
    const ctxH = isTiny ? 32 : 36;
    const arenaY = topBar.y + topBar.height + gap;
    const dockY = viewport.height - pad - dockH;
    const ctxY = dockY - gap - ctxH;
    const arenaH = Math.max(220, ctxY - gap - arenaY);

    arenaRect = {
      x: pad,
      y: arenaY,
      width: viewport.width - pad * 2,
      height: arenaH,
    };
    contextBar = {
      x: pad,
      y: ctxY,
      width: viewport.width - pad * 2,
      height: ctxH,
    };
    bottomDock = {
      x: pad,
      y: dockY,
      width: viewport.width - pad * 2,
      height: dockH,
    };

    const innerX = bottomDock.x + 8;
    const innerW = bottomDock.width - 16;
    const cardGap = 6;
    const cardW = (innerW - cardGap * 2) / 3;
    const cardH = isTiny ? 84 : 98;
    const cardY = bottomDock.y + 8;

    for (let i = 0; i < 3; i += 1) {
      const cx = innerX + i * (cardW + cardGap);
      shopCards.push({ x: cx, y: cardY, width: cardW, height: cardH });
      shopLockBtns.push({ x: cx + cardW - 30, y: cardY + 5, width: 25, height: 20 });
    }

    const btnY = cardY + cardH + 8;
    const btnH = Math.max(42, bottomDock.y + bottomDock.height - 8 - btnY);
    const rerollW = Math.round(innerW * 0.24);
    const expandW = Math.round(innerW * 0.24);
    const startW = innerW - rerollW - expandW - 12;

    rerollBtn = { x: innerX, y: btnY, width: rerollW, height: btnH };
    startWaveBtn = { x: rerollBtn.x + rerollW + 6, y: btnY, width: startW, height: btnH };
    expandContractBtn = {
      x: startWaveBtn.x + startW + 6,
      y: btnY,
      width: expandW,
      height: btnH,
    };

    // Context bar right-side Sell / Protocols button
    sellBtn = {
      x: contextBar.x + contextBar.width - 74,
      y: contextBar.y + 3,
      width: 68,
      height: contextBar.height - 6,
    };
    protocolToggleBtn = {
      x: contextBar.x + contextBar.width - 148,
      y: contextBar.y + 3,
      width: 68,
      height: contextBar.height - 6,
    };
  }

  const arenaCenterX = arenaRect.x + arenaRect.width / 2;
  const arenaCenterY = arenaRect.y + arenaRect.height / 2;
  const arenaScale = Math.min(arenaRect.width, arenaRect.height) * 0.49;
  const matrixPx = arenaScale * MATRIX_HALF_EXTENT * 2;
  const matrixRect: Rect = {
    x: arenaCenterX - matrixPx / 2,
    y: arenaCenterY - matrixPx / 2,
    width: matrixPx,
    height: matrixPx,
  };
  const cellSize = matrixPx / GRID_SIZE;

  // Draft Overlay Card Rects
  const draftCardRects: Rect[] = [];
  let draftContractBtn: Rect;
  if (isLandscape) {
    const totalW = Math.min(820, viewport.width - 80);
    const cGap = 16;
    const cw = (totalW - cGap * 2) / 3;
    const ch = 220;
    const startX = (viewport.width - totalW) / 2;
    const startY = Math.round(viewport.height * 0.5 - ch * 0.52);
    for (let i = 0; i < 3; i += 1) {
      draftCardRects.push({ x: startX + i * (cw + cGap), y: startY, width: cw, height: ch });
    }
    draftContractBtn = {
      x: (viewport.width - 360) / 2,
      y: startY + ch + 22,
      width: 360,
      height: 48,
    };
  } else {
    const cw = Math.min(340, viewport.width - 32);
    const ch = Math.min(116, Math.floor((viewport.height - 250) / 3));
    const cGap = 10;
    const startX = (viewport.width - cw) / 2;
    const startY = Math.round(viewport.height * 0.5 - (ch * 3 + cGap * 2) * 0.52);
    for (let i = 0; i < 3; i += 1) {
      draftCardRects.push({ x: startX, y: startY + i * (ch + cGap), width: cw, height: ch });
    }
    draftContractBtn = {
      x: startX,
      y: startY + (ch + cGap) * 3 + 6,
      width: cw,
      height: 48,
    };
  }

  // Title screen hub layout (cleanly balanced for both desktop 1280x720 and mobile 360x640 / 390x844)
  const titleW = Math.min(360, viewport.width - 32);
  const titleX = Math.round((viewport.width - titleW) / 2);
  const slotGap = 8;
  const slotW = Math.floor((titleW - slotGap * 2) / 3);
  const slotY = Math.max(16, Math.round(viewport.height * 0.04));
  const titleSlotBtns: Rect[] = [0, 1, 2].map((i) => ({
    x: titleX + i * (slotW + slotGap),
    y: slotY,
    width: slotW,
    height: 32,
  }));

  const ascY = Math.round(viewport.height * 0.52);
  const titleAscPrevBtn: Rect = { x: titleX, y: ascY, width: 40, height: 34 };
  const titleAscNextBtn: Rect = { x: titleX + titleW - 40, y: ascY, width: 40, height: 34 };

  const startY = ascY + 44;
  const titleStartBtn: Rect = {
    x: titleX,
    y: startY,
    width: titleW,
    height: 48,
  };

  const row2Y = startY + 56;
  const halfTitleW = Math.floor((titleW - 8) / 2);
  const titleContinueBtn: Rect = { x: titleX, y: row2Y, width: halfTitleW, height: 40 };
  const titleDailyBtn: Rect = { x: titleX + halfTitleW + 8, y: row2Y, width: titleW - halfTitleW - 8, height: 40 };

  const hubY = row2Y + 48;
  const hubGap = 8;
  const hubW = Math.floor((titleW - hubGap * 2) / 3);
  const titleTechBtn: Rect = { x: titleX, y: hubY, width: hubW, height: 38 };
  const titleCodexBtn: Rect = { x: titleX + hubW + hubGap, y: hubY, width: hubW, height: 38 };
  const titleAchBtn: Rect = { x: titleX + (hubW + hubGap) * 2, y: hubY, width: titleW - (hubW + hubGap) * 2, height: 38 };

  const modalW = Math.min(360, viewport.width - 40);
  const modalPrimaryBtn: Rect = {
    x: (viewport.width - modalW) / 2,
    y: Math.round(viewport.height * 0.62),
    width: modalW,
    height: 50,
  };
  const modalSecondaryBtn: Rect = {
    x: (viewport.width - modalW) / 2,
    y: modalPrimaryBtn.y + 62,
    width: modalW,
    height: 46,
  };

  return {
    mode: isLandscape ? 'landscape' : 'portrait',
    viewport,
    topBar,
    speedBtn,
    muteBtn,
    restartBtn,
    arenaRect,
    arenaCenterX,
    arenaCenterY,
    arenaScale,
    matrixRect,
    cellSize,
    leftPanel,
    rightPanel,
    contextBar,
    bottomDock,
    shopCards,
    shopLockBtns,
    rerollBtn,
    expandContractBtn,
    startWaveBtn,
    sellBtn,
    protocolToggleBtn,
    draftCardRects,
    draftContractBtn,
    titleSlotBtns,
    titleAscPrevBtn,
    titleAscNextBtn,
    titleStartBtn,
    titleContinueBtn,
    titleDailyBtn,
    titleTechBtn,
    titleCodexBtn,
    titleAchBtn,
    modalPrimaryBtn,
    modalSecondaryBtn,
  };
}

export function worldToScreen(
  layout: HexCoreLayout,
  wx: number,
  wy: number,
): { readonly x: number; readonly y: number } {
  return {
    x: layout.arenaCenterX + wx * layout.arenaScale,
    y: layout.arenaCenterY + wy * layout.arenaScale,
  };
}

export function getCellRect(layout: HexCoreLayout, col: number, row: number): Rect {
  return {
    x: layout.matrixRect.x + col * layout.cellSize,
    y: layout.matrixRect.y + row * layout.cellSize,
    width: layout.cellSize,
    height: layout.cellSize,
  };
}

export function hitTestGridCell(
  layout: HexCoreLayout,
  px: number,
  py: number,
): { readonly col: number; readonly row: number } | null {
  const rx = px - layout.matrixRect.x;
  const ry = py - layout.matrixRect.y;
  if (rx < 0 || ry < 0 || rx >= layout.matrixRect.width || ry >= layout.matrixRect.height) {
    return null;
  }
  const col = Math.floor(rx / layout.cellSize);
  const row = Math.floor(ry / layout.cellSize);
  if (col < 0 || col >= GRID_SIZE || row < 0 || row >= GRID_SIZE) {
    return null;
  }
  return { col, row };
}
