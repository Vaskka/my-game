import { describe, expect, it } from 'vitest';
import type { BgmMode, Canvas2DContextLike, CanvasLike, IPlatformHost, ViewportInfo } from '@my-game/core';
import {
  computeHexCoreLayout,
  computeMetaModalLayout,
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

    // Clicking Restart opens confirmation modal & pauses without resetting progress!
    const beforeRestart = app.getSnapshot();
    expect(beforeRestart.phase).toBe('combat');
    expect(beforeRestart.buttons.restartBtn.x + beforeRestart.buttons.restartBtn.width).toBeLessThan(
      beforeRestart.viewport.width * 0.45,
    );
    const rb = beforeRestart.buttons.restartBtn;
    hooks.pointer?.({ type: 'down', x: rb.x + rb.width / 2, y: rb.y + rb.height / 2, pointerId: 2 });
    hooks.pointer?.({ type: 'up', x: rb.x + rb.width / 2, y: rb.y + rb.height / 2, pointerId: 2 });
    const pausedSnap = app.getSnapshot();
    expect(pausedSnap.restartConfirmOpen).toBe(true);
    expect(pausedSnap.phase).toBe('combat');
    expect(pausedSnap.moduleCount).toBe(2);

    // Clicking Cancel resumes safely without losing state
    const cb = pausedSnap.buttons.restartConfirmCancel;
    hooks.pointer?.({ type: 'down', x: cb.x + cb.width / 2, y: cb.y + cb.height / 2, pointerId: 3 });
    hooks.pointer?.({ type: 'up', x: cb.x + cb.width / 2, y: cb.y + cb.height / 2, pointerId: 3 });
    expect(app.getSnapshot().restartConfirmOpen).toBe(false);
    expect(app.getSnapshot().moduleCount).toBe(2);

    // Clicking Restart -> Confirm resets cleanly to Wave 1 Prep
    hooks.pointer?.({ type: 'down', x: rb.x + rb.width / 2, y: rb.y + rb.height / 2, pointerId: 4 });
    hooks.pointer?.({ type: 'up', x: rb.x + rb.width / 2, y: rb.y + rb.height / 2, pointerId: 4 });
    const ob = app.getSnapshot().buttons.restartConfirmOk;
    hooks.pointer?.({ type: 'down', x: ob.x + ob.width / 2, y: ob.y + ob.height / 2, pointerId: 5 });
    hooks.pointer?.({ type: 'up', x: ob.x + ob.width / 2, y: ob.y + ob.height / 2, pointerId: 5 });
    expect(app.getSnapshot().restartConfirmOpen).toBe(false);
    expect(app.getSnapshot().phase).toBe('prep');
    expect(app.getSnapshot().wave).toBe(1);

    app.destroy();
  });

  it('validates Title Hub & Settings modal bounds across all 4 resolutions and drives adaptive BGM modes', () => {
    for (const vp of targetViewports) {
      const layout = computeHexCoreLayout(vp);
      const titleBtns = [
        ...layout.titleSlotBtns,
        layout.titleAscPrevBtn,
        layout.titleAscNextBtn,
        layout.titleStartBtn,
        layout.titleContinueBtn,
        layout.titleDailyBtn,
        layout.titleTechBtn,
        layout.titleCodexBtn,
        layout.titleAchBtn,
        layout.titleSettingsBtn,
      ];
      for (const b of titleBtns) {
        expect(b.x).toBeGreaterThanOrEqual(0);
        expect(b.y).toBeGreaterThanOrEqual(0);
        expect(b.x + b.width).toBeLessThanOrEqual(vp.width + 0.5);
        expect(b.y + b.height).toBeLessThanOrEqual(vp.height + 0.5);
      }
      for (let i = 0; i < titleBtns.length; i += 1) {
        for (let j = i + 1; j < titleBtns.length; j += 1) {
          expect(rectsOverlap(titleBtns[i]!, titleBtns[j]!)).toBe(false);
        }
      }

      const settingsLayout = computeMetaModalLayout(vp, { kind: 'settings', codexTab: 'modules', page: 0 });
      expect(settingsLayout.panelRect.x).toBeGreaterThanOrEqual(0);
      expect(settingsLayout.panelRect.y).toBeGreaterThanOrEqual(0);
      expect(settingsLayout.panelRect.x + settingsLayout.panelRect.width).toBeLessThanOrEqual(vp.width + 0.5);
      expect(settingsLayout.panelRect.y + settingsLayout.panelRect.height).toBeLessThanOrEqual(vp.height + 0.5);
      expect(settingsLayout.settingsBgmBtns.length).toBe(5);
      expect(settingsLayout.settingsSfxBtns.length).toBe(5);
      expect(settingsLayout.settingsShakeBtns.length).toBe(3);
    }

    const ctx = createMockContext();
    const canvas: CanvasLike = { width: 0, height: 0, getContext: () => ctx };
    const bgmTransitions: BgmMode[] = [];
    const hooks: {
      pointer: ((e: { type: 'down' | 'move' | 'up' | 'cancel'; x: number; y: number; pointerId: number }) => void) | null;
      key: ((e: { type: 'down' | 'up'; code: string; key: string }) => void) | null;
    } = { pointer: null, key: null };

    const host: IPlatformHost = {
      edition: 'steam_premium',
      isAdEnabled: false,
      getCanvas: () => canvas,
      getViewport: () => ({ width: 1280, height: 800, dpr: 1, orientation: 'landscape' }),
      storageGet: async () => null,
      storageSet: async () => undefined,
      playAudio: () => undefined,
      setBgmMode: (mode) => bgmTransitions.push(mode),
      setAudioSettings: () => undefined,
      showRewardedAd: async () => ({ completed: false }),
      unlockAchievement: async () => undefined,
      now: () => 0,
      requestFrame: () => 1,
      cancelFrame: () => undefined,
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

    const app = new HexCoreApp(host, { seed: 42, startInTitle: true });
    app.start();
    expect(bgmTransitions[bgmTransitions.length - 1]).toBe('title');

    // Open Settings modal from Title Hub
    const setBtn = app.getSnapshot().buttons.titleSettings;
    hooks.pointer?.({ type: 'down', x: setBtn.x + 10, y: setBtn.y + 10, pointerId: 1 });
    expect(app.getSnapshot().metaModal).toBe('settings');
    hooks.key?.({ type: 'down', code: 'Escape', key: 'Escape' });
    expect(app.getSnapshot().metaModal).toBe('none');

    // Start run -> prep -> combat -> destroy (off)
    hooks.key?.({ type: 'down', code: 'Space', key: ' ' });
    expect(bgmTransitions[bgmTransitions.length - 1]).toBe('prep');
    hooks.key?.({ type: 'down', code: 'Space', key: ' ' });
    expect(bgmTransitions[bgmTransitions.length - 1]).toBe('combat');
    app.destroy();
    expect(bgmTransitions[bgmTransitions.length - 1]).toBe('off');
  });
});
