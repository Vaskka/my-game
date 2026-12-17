import type { Canvas2DContextLike, CanvasLike, ViewportInfo } from '@my-game/core';

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export function pointInRect(x: number, y: number, rect: Rect): boolean {
  return x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height;
}

export function syncCanvasResolution(
  canvas: CanvasLike,
  ctx: Canvas2DContextLike,
  viewport: ViewportInfo,
): void {
  const safeDpr = Math.max(1, Math.min(3, viewport.dpr || 1));
  const pixelWidth = Math.max(1, Math.round(viewport.width * safeDpr));
  const pixelHeight = Math.max(1, Math.round(viewport.height * safeDpr));

  if (canvas.width !== pixelWidth) {
    canvas.width = pixelWidth;
  }
  if (canvas.height !== pixelHeight) {
    canvas.height = pixelHeight;
  }

  ctx.setTransform(safeDpr, 0, 0, safeDpr, 0, 0);
}

export function traceRoundedRect(
  ctx: Canvas2DContextLike,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

export function fillRoundedRect(
  ctx: Canvas2DContextLike,
  rect: Rect,
  radius: number,
  fillStyle: string,
): void {
  traceRoundedRect(ctx, rect.x, rect.y, rect.width, rect.height, radius);
  ctx.fillStyle = fillStyle;
  ctx.fill();
}

export function strokeRoundedRect(
  ctx: Canvas2DContextLike,
  rect: Rect,
  radius: number,
  strokeStyle: string,
  lineWidth: number = 1,
): void {
  traceRoundedRect(ctx, rect.x, rect.y, rect.width, rect.height, radius);
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
}

export function drawFittedText(
  ctx: Canvas2DContextLike,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  fontSize: number,
  fontWeight: '400' | '600' | '700' = '600',
  minFontSize: number = 10,
): void {
  let currentSize = fontSize;
  const family = 'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, sans-serif';

  while (currentSize > minFontSize) {
    ctx.font = `${fontWeight} ${currentSize}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth) {
      break;
    }
    currentSize -= 1;
  }

  ctx.font = `${fontWeight} ${currentSize}px ${family}`;
  ctx.fillText(text, x, y, maxWidth);
}

export function wrapCanvasText(
  ctx: Canvas2DContextLike,
  text: string,
  maxWidth: number,
  fontSize: number,
  fontWeight: '400' | '600' | '700' = '400',
): readonly string[] {
  const family = 'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.font = `${fontWeight} ${fontSize}px ${family}`;
  const lines: string[] = [];
  const noLineStart = new Set(['。', '，', '、', '）', ')', '！', '!', '%', '：', ':']);
  let current = '';

  for (const ch of text) {
    const candidate = current + ch;
    if (current.length > 0 && ctx.measureText(candidate).width > maxWidth && !noLineStart.has(ch)) {
      lines.push(current.trimEnd());
      current = ch === ' ' ? '' : ch;
    } else {
      current = candidate;
    }
  }
  if (current.length > 0) {
    lines.push(current.trimEnd());
  }
  return lines;
}
