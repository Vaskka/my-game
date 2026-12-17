import type { Canvas2DContextLike } from '@my-game/core';
import { drawFittedText, fillRoundedRect, strokeRoundedRect, type Rect } from './canvas.js';

export interface CanvasButtonSpec {
  readonly id: string;
  readonly label: string;
  readonly rect: Rect;
  readonly accent: string;
  readonly textColor?: string;
}

export interface CanvasButtonVisualState {
  readonly hovered: boolean;
  readonly pressed: boolean;
}

export function drawCanvasPanel(
  ctx: Canvas2DContextLike,
  rect: Rect,
  opts: {
    readonly fill: string;
    readonly border: string;
    readonly radius?: number;
    readonly lineWidth?: number;
  },
): void {
  const radius = opts.radius ?? 14;
  fillRoundedRect(ctx, rect, radius, opts.fill);
  strokeRoundedRect(ctx, rect, radius, opts.border, opts.lineWidth ?? 1.5);
}

export function drawCanvasButton(
  ctx: Canvas2DContextLike,
  spec: CanvasButtonSpec,
  visual: CanvasButtonVisualState,
): void {
  const { rect, accent, label } = spec;
  const pressOffset = visual.pressed ? 2 : 0;
  const activeRect: Rect = {
    x: rect.x,
    y: rect.y + pressOffset,
    width: rect.width,
    height: rect.height,
  };

  ctx.save();

  // Soft elevation shadow
  if (!visual.pressed) {
    fillRoundedRect(
      ctx,
      { x: rect.x, y: rect.y + 4, width: rect.width, height: rect.height },
      12,
      'rgba(2, 6, 23, 0.55)',
    );
  }

  const fill = visual.pressed ? accent : visual.hovered ? '#273549' : '#1e293b';
  const border = visual.hovered || visual.pressed ? accent : '#475569';
  const labelColor = visual.pressed ? '#0f172a' : (spec.textColor ?? '#f8fafc');

  fillRoundedRect(ctx, activeRect, 12, fill);
  strokeRoundedRect(ctx, activeRect, 12, border, visual.hovered ? 2 : 1.5);

  // Subtle accent bar on left edge
  if (!visual.pressed) {
    fillRoundedRect(
      ctx,
      { x: activeRect.x + 6, y: activeRect.y + 10, width: 4, height: Math.max(8, activeRect.height - 20) },
      2,
      accent,
    );
  }

  ctx.fillStyle = labelColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  drawFittedText(
    ctx,
    label,
    activeRect.x + activeRect.width / 2,
    activeRect.y + activeRect.height / 2,
    Math.max(40, activeRect.width - 28),
    15,
    '700',
    11,
  );

  ctx.restore();
}
