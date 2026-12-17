import {
  applyHelloWorldAction,
  assertValidPlatformAdapter,
  createHelloWorldState,
  stepHelloWorld,
  type Canvas2DContextLike,
  type HelloWorldState,
  type IPlatformHost,
  type KeyInputEvent,
  type PointerInputEvent,
  type Unsubscribe,
  type ViewportInfo,
} from '@my-game/core';
import {
  drawFittedText,
  pointInRect,
  syncCanvasResolution,
  traceRoundedRect,
  type Rect,
} from './canvas.js';
import { clamp, easeOutCubic } from './easing.js';
import { FixedTimestepLoop } from './loop.js';
import { drawCanvasButton, drawCanvasPanel, type CanvasButtonSpec } from './ui.js';

const PALETTE = {
  bg: '#0b1120',
  panel: '#131d33',
  panelBorder: '#283857',
  arenaBg: '#0f172a',
  gridLine: 'rgba(148, 163, 184, 0.08)',
  textPrimary: '#f8fafc',
  textMuted: '#94a3b8',
  accents: ['#38bdf8', '#34d399', '#f59e0b', '#fb7185'] as const,
};

export interface HelloWorldLayout {
  readonly headerRect: Rect;
  readonly arenaRect: Rect;
  readonly controlsRect: Rect;
  readonly buttons: readonly CanvasButtonSpec[];
}

export interface HelloWorldSnapshot {
  readonly edition: string;
  readonly isAdEnabled: boolean;
  readonly score: number;
  readonly combo: number;
  readonly interactions: number;
  readonly mode: string;
  readonly tick: number;
  readonly viewport: ViewportInfo;
  readonly arenaRect: Rect;
  readonly buttonRects: Record<string, Rect>;
}

export function computeHelloWorldLayout(
  viewport: ViewportInfo,
  modeLabel: string,
): HelloWorldLayout {
  const isCompact = viewport.width < 560;
  const pad = isCompact ? 14 : 24;
  const gap = isCompact ? 12 : 16;
  const maxContentWidth = Math.min(viewport.width - pad * 2, 1080);
  const contentX = Math.round((viewport.width - maxContentWidth) / 2);

  const headerHeight = isCompact ? 86 : 74;
  const controlsHeight = isCompact ? 62 : 58;

  const headerRect: Rect = {
    x: contentX,
    y: pad,
    width: maxContentWidth,
    height: headerHeight,
  };

  const controlsY = Math.max(headerRect.y + headerRect.height + gap + 120, viewport.height - pad - controlsHeight);
  const controlsRect: Rect = {
    x: contentX,
    y: controlsY,
    width: maxContentWidth,
    height: controlsHeight,
  };

  const arenaY = headerRect.y + headerRect.height + gap;
  const arenaHeight = Math.max(120, controlsRect.y - gap - arenaY);
  const arenaRect: Rect = {
    x: contentX,
    y: arenaY,
    width: maxContentWidth,
    height: arenaHeight,
  };

  const buttonGap = isCompact ? 8 : 14;
  const buttonWidth = (controlsRect.width - buttonGap * 2) / 3;

  const buttons: CanvasButtonSpec[] = [
    {
      id: 'pulse',
      label: isCompact ? 'PULSE' : 'PULSE BURST [SPACE]',
      rect: {
        x: controlsRect.x,
        y: controlsRect.y,
        width: buttonWidth,
        height: controlsRect.height,
      },
      accent: PALETTE.accents[0],
    },
    {
      id: 'mode',
      label: isCompact ? `MODE: ${modeLabel}` : `MODE: ${modeLabel} [M]`,
      rect: {
        x: controlsRect.x + buttonWidth + buttonGap,
        y: controlsRect.y,
        width: buttonWidth,
        height: controlsRect.height,
      },
      accent: PALETTE.accents[1],
    },
    {
      id: 'reset',
      label: isCompact ? 'RESET' : 'RESET [R]',
      rect: {
        x: controlsRect.x + (buttonWidth + buttonGap) * 2,
        y: controlsRect.y,
        width: buttonWidth,
        height: controlsRect.height,
      },
      accent: PALETTE.accents[3],
    },
  ];

  return {
    headerRect,
    arenaRect,
    controlsRect,
    buttons,
  };
}

export class HelloWorldApp {
  private readonly host: IPlatformHost;
  private readonly loop: FixedTimestepLoop;
  private readonly unsubscribers: Unsubscribe[] = [];
  private state: HelloWorldState;
  private viewport: ViewportInfo;
  private layout: HelloWorldLayout;
  private hoveredButtonId: string | null = null;
  private pressedButtonId: string | null = null;
  private pointerX = -1;
  private pointerY = -1;
  private flashAlpha = 0;

  constructor(host: IPlatformHost, seed?: number) {
    assertValidPlatformAdapter(host);
    this.host = host;
    this.state = createHelloWorldState(seed);
    this.viewport = host.getViewport();
    this.layout = computeHelloWorldLayout(this.viewport, this.state.mode.toUpperCase());

    this.loop = new FixedTimestepLoop(host, {
      fixedStepMs: 1000 / 60,
      onUpdate: (dtMs) => this.update(dtMs),
      onRender: (fps) => this.render(fps),
    });
  }

  public start(): void {
    this.unsubscribers.push(
      this.host.onPointer((event) => this.handlePointer(event)),
      this.host.onKey((event) => this.handleKey(event)),
      this.host.onResize((viewport) => {
        this.viewport = viewport;
        this.refreshLayout();
      }),
    );

    this.render(60);
    this.loop.start();
  }

  public destroy(): void {
    this.loop.stop();
    while (this.unsubscribers.length > 0) {
      const unsub = this.unsubscribers.pop();
      unsub?.();
    }
  }

  public getSnapshot(): HelloWorldSnapshot {
    const buttonRects: Record<string, Rect> = {};
    for (const btn of this.layout.buttons) {
      buttonRects[btn.id] = btn.rect;
    }

    return {
      edition: this.host.edition,
      isAdEnabled: this.host.isAdEnabled,
      score: this.state.score,
      combo: this.state.combo,
      interactions: this.state.interactions,
      mode: this.state.mode,
      tick: this.state.tick,
      viewport: this.viewport,
      arenaRect: this.layout.arenaRect,
      buttonRects,
    };
  }

  private refreshLayout(): void {
    this.layout = computeHelloWorldLayout(this.viewport, this.state.mode.toUpperCase());
  }

  private update(dtMs: number): void {
    this.state = stepHelloWorld(this.state, dtMs);
    if (this.flashAlpha > 0) {
      this.flashAlpha = Math.max(0, this.flashAlpha - dtMs / 300);
    }
  }

  private handleKey(event: KeyInputEvent): void {
    if (event.type !== 'down') {
      return;
    }
    if (event.code === 'Space') {
      this.triggerAction('pulse');
    } else if (event.code === 'KeyM') {
      this.triggerAction('mode');
    } else if (event.code === 'KeyR') {
      this.triggerAction('reset');
    }
  }

  private handlePointer(event: PointerInputEvent): void {
    this.pointerX = event.x;
    this.pointerY = event.y;

    const hitButton = this.layout.buttons.find((btn) => pointInRect(event.x, event.y, btn.rect));

    if (event.type === 'move') {
      this.hoveredButtonId = hitButton?.id ?? null;
      return;
    }

    if (event.type === 'down') {
      if (hitButton) {
        this.pressedButtonId = hitButton.id;
        return;
      }

      if (pointInRect(event.x, event.y, this.layout.arenaRect)) {
        const nx = (event.x - this.layout.arenaRect.x) / this.layout.arenaRect.width;
        const ny = (event.y - this.layout.arenaRect.y) / this.layout.arenaRect.height;
        this.state = applyHelloWorldAction(this.state, { type: 'TAP', x: nx, y: ny });
        this.flashAlpha = 0.25;
        this.host.playAudio('tap', { volume: 0.35, pitch: 1 + Math.min(this.state.combo, 12) * 0.04 });
      }
      return;
    }

    if (event.type === 'up') {
      const activeId = this.pressedButtonId;
      this.pressedButtonId = null;
      if (activeId && hitButton && hitButton.id === activeId) {
        this.triggerAction(activeId);
      }
      return;
    }

    if (event.type === 'cancel') {
      this.pressedButtonId = null;
      this.hoveredButtonId = null;
    }
  }

  private triggerAction(buttonId: string): void {
    if (buttonId === 'pulse') {
      this.state = applyHelloWorldAction(this.state, { type: 'PULSE_BURST' });
      this.flashAlpha = 0.45;
      this.host.playAudio('burst', { volume: 0.45, pitch: 1.0 });
      return;
    }
    if (buttonId === 'mode') {
      this.state = applyHelloWorldAction(this.state, { type: 'TOGGLE_MODE' });
      this.refreshLayout();
      this.host.playAudio('toggle', { volume: 0.3, pitch: 1.2 });
      return;
    }
    if (buttonId === 'reset') {
      this.state = applyHelloWorldAction(this.state, { type: 'RESET' });
      this.refreshLayout();
      this.flashAlpha = 0.2;
      this.host.playAudio('reset', { volume: 0.3, pitch: 0.85 });
    }
  }

  private render(fps: number): void {
    const canvas = this.host.getCanvas();
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }

    syncCanvasResolution(canvas, ctx, this.viewport);

    ctx.fillStyle = PALETTE.bg;
    ctx.fillRect(0, 0, this.viewport.width, this.viewport.height);

    this.renderHeader(ctx, fps);
    this.renderArena(ctx);
    this.renderControls(ctx);
  }

  private renderHeader(ctx: Canvas2DContextLike, fps: number): void {
    const { headerRect } = this.layout;
    drawCanvasPanel(ctx, headerRect, {
      fill: PALETTE.panel,
      border: PALETTE.panelBorder,
      radius: 14,
    });

    const isCompact = this.viewport.width < 560;
    const padX = isCompact ? 14 : 20;

    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.textPrimary;
    drawFittedText(
      ctx,
      'PULSE CORE',
      headerRect.x + padX,
      headerRect.y + (isCompact ? 26 : 26),
      headerRect.width * 0.45,
      isCompact ? 18 : 20,
      '700',
      13,
    );

    ctx.fillStyle = PALETTE.textMuted;
    drawFittedText(
      ctx,
      `PHASE 0 CANVAS 2D • ${this.host.edition.toUpperCase()} • ${fps} FPS`,
      headerRect.x + padX,
      headerRect.y + (isCompact ? 56 : 52),
      headerRect.width * (isCompact ? 0.54 : 0.5),
      11,
      '600',
      9,
    );

    // Score & Combo on right side
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.accents[0];
    drawFittedText(
      ctx,
      `SCORE ${this.state.score}`,
      headerRect.x + headerRect.width - padX,
      headerRect.y + (isCompact ? 26 : 26),
      headerRect.width * 0.42,
      isCompact ? 18 : 22,
      '700',
      13,
    );

    ctx.fillStyle = this.state.combo > 0 ? PALETTE.accents[2] : PALETTE.textMuted;
    drawFittedText(
      ctx,
      `COMBO x${this.state.combo} • ${this.state.mode.toUpperCase()}`,
      headerRect.x + headerRect.width - padX,
      headerRect.y + (isCompact ? 56 : 52),
      headerRect.width * 0.42,
      12,
      '600',
      10,
    );

    ctx.restore();
  }

  private renderArena(ctx: Canvas2DContextLike): void {
    const { arenaRect } = this.layout;
    drawCanvasPanel(ctx, arenaRect, {
      fill: PALETTE.arenaBg,
      border: PALETTE.panelBorder,
      radius: 16,
    });

    ctx.save();
    traceRoundedRect(ctx, arenaRect.x + 1, arenaRect.y + 1, arenaRect.width - 2, arenaRect.height - 2, 15);
    ctx.clip();

    // Subtle geometric grid
    const gridSpacing = 40;
    ctx.strokeStyle = PALETTE.gridLine;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let gx = arenaRect.x + gridSpacing; gx < arenaRect.x + arenaRect.width; gx += gridSpacing) {
      ctx.moveTo(gx, arenaRect.y);
      ctx.lineTo(gx, arenaRect.y + arenaRect.height);
    }
    for (let gy = arenaRect.y + gridSpacing; gy < arenaRect.y + arenaRect.height; gy += gridSpacing) {
      ctx.moveTo(arenaRect.x, gy);
      ctx.lineTo(arenaRect.x + arenaRect.width, gy);
    }
    ctx.stroke();

    // Orbit mode reticle in center
    const centerX = arenaRect.x + arenaRect.width / 2;
    const centerY = arenaRect.y + arenaRect.height / 2;
    const minDim = Math.min(arenaRect.width, arenaRect.height);

    if (this.state.mode === 'orbit') {
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.24)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(centerX, centerY, minDim * 0.24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(centerX, centerY, minDim * 0.12, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Pulse rings
    for (const pulse of this.state.pulses) {
      const px = arenaRect.x + pulse.x * arenaRect.width;
      const py = arenaRect.y + pulse.y * arenaRect.height;
      const radiusPx = pulse.radius * minDim;
      const color = PALETTE.accents[pulse.hueIndex % PALETTE.accents.length] ?? PALETTE.accents[0];
      ctx.save();
      ctx.globalAlpha = easeOutCubic(clamp(pulse.alpha, 0, 1));
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(px, py, Math.max(2, radiusPx), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Energy orbs
    for (const orb of this.state.orbs) {
      const ox = arenaRect.x + orb.x * arenaRect.width;
      const oy = arenaRect.y + orb.y * arenaRect.height;
      const r = Math.max(8, orb.radius * minDim);
      const color = PALETTE.accents[orb.hueIndex % PALETTE.accents.length] ?? PALETTE.accents[0];

      const aura = ctx.createRadialGradient(ox, oy, r * 0.2, ox, oy, r * (1.7 + orb.energy * 0.8));
      aura.addColorStop(0, color);
      aura.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.save();
      ctx.globalAlpha = 0.28 + orb.energy * 0.25;
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(ox, oy, r * (1.7 + orb.energy * 0.8), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(ox, oy, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f8fafc';
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.arc(ox - r * 0.25, oy - r * 0.25, Math.max(2, r * 0.28), 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Subtle flash feedback overlay on burst
    if (this.flashAlpha > 0.01) {
      ctx.fillStyle = `rgba(56, 189, 248, ${(this.flashAlpha * 0.18).toFixed(3)})`;
      ctx.fillRect(arenaRect.x, arenaRect.y, arenaRect.width, arenaRect.height);
    }

    // Bottom arena hint
    ctx.fillStyle = 'rgba(148, 163, 184, 0.72)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    drawFittedText(
      ctx,
      'TAP OR CLICK ANYWHERE IN ARENA TO EMIT PULSE',
      arenaRect.x + arenaRect.width / 2,
      arenaRect.y + arenaRect.height - 14,
      arenaRect.width - 32,
      12,
      '600',
      9,
    );

    // Subtle hover cursor ring inside arena
    if (pointInRect(this.pointerX, this.pointerY, arenaRect)) {
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(this.pointerX, this.pointerY, 12, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  private renderControls(ctx: Canvas2DContextLike): void {
    for (const btn of this.layout.buttons) {
      drawCanvasButton(ctx, btn, {
        hovered: this.hoveredButtonId === btn.id,
        pressed: this.pressedButtonId === btn.id,
      });
    }
  }
}
