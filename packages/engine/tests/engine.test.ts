import { describe, expect, it } from 'vitest';
import type { Canvas2DContextLike, CanvasLike, IPlatformHost, ViewportInfo } from '@my-game/core';
import {
  computeHexCoreLayout,
  getCellRect,
  HexCoreApp,
  pointInRect,
  type Rect,
} from '../src/index.js';

function rectsOverlap(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.width - 0.5 &&
    a.x + a.width > b.x + 0.5 &&
    a.y < b.y + b.height - 0.5 &&
    a.y + a.height > b.y + 0.5
  );
}

function createMockContext(): Canvas2DContextLike {
  const gradient = { addColorStop: () => undefined };
  return {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
    font: '14px sans-serif',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    shadowColor: 'transparent',
    shadowBlur: 0,
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    save: () => undefined,
    restore: () => undefined,
    setTransform: () => undefined,
    scale: () => undefined,
    translate: () => undefined,
    rotate: () => undefined,
    clearRect: () => undefined,
    fillRect: () => undefined,
    strokeRect: () => undefined,
    beginPath: () => undefined,
    closePath: () => undefined,
    moveTo: () => undefined,
    lineTo: () => undefined,
    arc: () => undefined,
    arcTo: () => undefined,
    fill: () => undefined,
    stroke: () => undefined,
    clip: () => undefined,
    fillText: () => undefined,
    strokeText: () => undefined,
    measureText: (text: string) => ({ width: text.length * 8 }),
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
  };
}

describe('@my-game/engine Hex-Core Pure Canvas 2D layouts & interactions', () => {
  const targetViewports: readonly ViewportInfo[] = [
    { width: 390, height: 844, dpr: 2, orientation: 'portrait' },
    { width: 360, height: 640, dpr: 2, orientation: 'portrait' },
    { width: 1920, height: 1080, dpr: 1, orientation: 'landscape' },
    { width: 1280, height: 800, dpr: 2, orientation: 'landscape' },
  ];

  it('computes non-overlapping, in-bounds layouts across all 4 required screen sizes', () => {
    for (const vp of targetViewports) {
      const layout = computeHexCoreLayout(vp);
      const majorPanels = [
        layout.topBar,
        layout.arenaRect,
        ...(layout.leftPanel ? [layout.leftPanel] : []),
        ...(layout.rightPanel ? [layout.rightPanel] : []),
        ...(layout.contextBar ? [layout.contextBar] : []),
        ...(layout.bottomDock ? [layout.bottomDock] : []),
      ];

      for (const panel of majorPanels) {
        expect(panel.x).toBeGreaterThanOrEqual(0);
        expect(panel.y).toBeGreaterThanOrEqual(0);
        expect(panel.x + panel.width).toBeLessThanOrEqual(vp.width + 0.5);
        expect(panel.y + panel.height).toBeLessThanOrEqual(vp.height + 0.5);
      }

      for (let i = 0; i < majorPanels.length; i += 1) {
        for (let j = i + 1; j < majorPanels.length; j += 1) {
          expect(rectsOverlap(majorPanels[i]!, majorPanels[j]!)).toBe(false);
        }
      }

      // Matrix must fit cleanly inside arenaRect with usable cell dimensions
      expect(layout.matrixRect.x).toBeGreaterThanOrEqual(layout.arenaRect.x);
      expect(layout.matrixRect.y).toBeGreaterThanOrEqual(layout.arenaRect.y);
      expect(layout.cellSize).toBeGreaterThanOrEqual(34);

      // Shop cards must not overlap
      for (let i = 0; i < layout.shopCards.length; i += 1) {
        for (let j = i + 1; j < layout.shopCards.length; j += 1) {
          expect(rectsOverlap(layout.shopCards[i]!, layout.shopCards[j]!)).toBe(false);
        }
      }
    }
  });

  it('pointInRect works accurately', () => {
    const r: Rect = { x: 10, y: 20, width: 100, height: 50 };
    expect(pointInRect(10, 20, r)).toBe(true);
    expect(pointInRect(110, 70, r)).toBe(true);
    expect(pointInRect(9.9, 20, r)).toBe(false);
  });

  it('HexCoreApp handles Title -> Prep -> Buy/Merge -> Wave Combat via IPlatformHost', () => {
    const ctx = createMockContext();
    const canvas: CanvasLike = { width: 0, height: 0, getContext: () => ctx };
    const hooks: {
      pointer: ((e: { type: 'down' | 'move' | 'up' | 'cancel'; x: number; y: number; pointerId: number }) => void) | null;
      key: ((e: { type: 'down' | 'up'; code: string; key: string }) => void) | null;
      frame: ((ts: number) => void) | null;
    } = { pointer: null, key: null, frame: null };

    const host: IPlatformHost = {
      edition: 'web_playtest',
      isAdEnabled: false,
      getCanvas: () => canvas,
      getViewport: () => ({ width: 1280, height: 720, dpr: 1, orientation: 'landscape' }),
      storageGet: async () => null,
      storageSet: async () => undefined,
      playAudio: () => undefined,
      showRewardedAd: async () => ({ completed: false }),
      unlockAchievement: async () => undefined,
      now: () => 100,
      requestFrame: (cb) => {
        hooks.frame = cb;
        return 1;
      },
      cancelFrame: () => {
        hooks.frame = null;
      },
      onPointer: (l) => {
        hooks.pointer = l;
        return () => {
          hooks.pointer = null;
        };
      },
      onKey: (l) => {
        hooks.key = l;
        return () => {
          hooks.key = null;
        };
      },
      onResize: () => () => undefined,
    };

    const app = new HexCoreApp(host, { seed: 2026, startInTitle: true });
    app.start();
    expect(app.getSnapshot().phase).toBe('title');

    // Click Start on Title screen
    const titleBtn = app.getSnapshot().buttons.titleStart;
    hooks.pointer?.({ type: 'down', x: titleBtn.x + 20, y: titleBtn.y + 20, pointerId: 1 });
    hooks.pointer?.({ type: 'up', x: titleBtn.x + 20, y: titleBtn.y + 20, pointerId: 1 });
    expect(app.getSnapshot().phase).toBe('prep');

    // Select shop card #2 (Prism) via keyboard [2] and click cell (1,1)
    hooks.key?.({ type: 'down', code: 'Digit2', key: '2' });
    const layout = computeHexCoreLayout(host.getViewport());
    const cell11 = getCellRect(layout, 1, 1);
    hooks.pointer?.({
      type: 'down',
      x: cell11.x + cell11.width / 2,
      y: cell11.y + cell11.height / 2,
      pointerId: 1,
    });
    hooks.pointer?.({
      type: 'up',
      x: cell11.x + cell11.width / 2,
      y: cell11.y + cell11.height / 2,
      pointerId: 1,
    });

    const afterPlace = app.getSnapshot();
    expect(afterPlace.moduleCount).toBe(2);
    expect(afterPlace.estimatedDps).toBeGreaterThan(50);

    // Start Wave via Spacebar
    hooks.key?.({ type: 'down', code: 'Space', key: ' ' });
    expect(app.getSnapshot().phase).toBe('combat');

    hooks.frame?.(100);
    hooks.frame?.(140);
    app.destroy();
  });
});
