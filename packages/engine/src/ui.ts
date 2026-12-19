import type { Canvas2DContextLike } from '@my-game/core';
import { drawFittedText, fillRoundedRect, strokeRoundedRect, type Rect } from './canvas.js';

export interface CanvasButtonSpec {
  readonly id: string;
  readonly label: string;
  readonly rect: Rect;
  readonly accent: string;
  readonly textColor?: string;
  readonly glow?: boolean;
  readonly variant?: 'primary' | 'secondary' | 'subtle';
}

export interface CanvasButtonVisualState {
  readonly hovered: boolean;
  readonly pressed: boolean;
  readonly pulse?: number; // 0..1 animated pulse for primary CTA glow
}

export function drawCanvasPanel(
  ctx: Canvas2DContextLike,
  rect: Rect,
  opts: {
    readonly fill: string;
    readonly border: string;
    readonly radius?: number;
    readonly lineWidth?: number;
    readonly topSheen?: boolean;
  },
): void {
  const radius = opts.radius ?? 16;
  fillRoundedRect(ctx, rect, radius, opts.fill);
  if (opts.topSheen !== false && rect.height >= 40) {
    ctx.save();
    const grad = ctx.createLinearGradient(rect.x, rect.y, rect.x, rect.y + Math.min(36, rect.height * 0.35));
    grad.addColorStop(0, 'rgba(226, 232, 240, 0.09)');
    grad.addColorStop(1, 'rgba(226, 232, 240, 0)');
    fillRoundedRect(
      ctx,
      {
        x: rect.x + 1,
        y: rect.y + 1,
        width: rect.width - 2,
        height: Math.min(36, rect.height * 0.35),
      },
      Math.max(4, radius - 1),
      grad,
    );
    ctx.restore();
  }
  strokeRoundedRect(ctx, rect, radius, opts.border, opts.lineWidth ?? 1.4);
}

function getPrimaryGradientStops(accent: string): readonly [string, string, string] {
  const up = accent.toUpperCase();
  if (up === '#38BDF8') return ['#5EEAD4', '#0EA5E9', '#061526'];
  if (up === '#34D399') return ['#6EE7B7', '#059669', '#051F18'];
  if (up === '#F59E0B' || up === '#FACC15') return ['#FDE047', '#EA580C', '#1F1104'];
  if (up === '#FB7185') return ['#FDA4AF', '#E11D48', '#FFFFFF'];
  if (up === '#A78BFA') return ['#C4B5FD', '#7C3AED', '#FFFFFF'];
  return [accent, accent, '#080D1A'];
}

export function drawCanvasButton(
  ctx: Canvas2DContextLike,
  spec: CanvasButtonSpec,
  visual: CanvasButtonVisualState,
): void {
  const { rect, accent, label } = spec;
  const variant = spec.variant ?? (spec.glow ? 'primary' : 'secondary');
  const cx = rect.x + rect.width / 2;
  const cy = rect.y + rect.height / 2;
  const pressOffset = visual.pressed ? 2.5 : 0;
  const scale = visual.pressed ? 0.968 : visual.hovered ? 1.018 : 1;
  const radius = variant === 'primary' ? 15 : 12;

  ctx.save();
  ctx.translate(cx, cy + pressOffset);
  if (scale !== 1) {
    ctx.scale(scale, scale);
  }
  const localRect: Rect = {
    x: -rect.width / 2,
    y: -rect.height / 2,
    width: rect.width,
    height: rect.height,
  };

  if (variant === 'primary') {
    const [topColor, botColor, defaultText] = getPrimaryGradientStops(accent);
    const pulse = visual.pulse ?? 0.5;

    // Lively soft neon aura behind primary CTA
    if (!visual.pressed) {
      ctx.save();
      ctx.globalAlpha = 0.22 + pulse * 0.16;
      strokeRoundedRect(
        ctx,
        {
          x: localRect.x - 3,
          y: localRect.y - 3,
          width: localRect.width + 6,
          height: localRect.height + 6,
        },
        radius + 3,
        topColor,
        5,
      );
      ctx.restore();

      // Tactile 3D arcade bottom lip
      fillRoundedRect(
        ctx,
        { x: localRect.x, y: localRect.y + 4, width: localRect.width, height: localRect.height },
        radius,
        'rgba(4, 10, 24, 0.65)',
      );
    }

    const grad = ctx.createLinearGradient(0, localRect.y, 0, localRect.y + localRect.height);
    grad.addColorStop(0, topColor);
    grad.addColorStop(1, botColor);
    fillRoundedRect(ctx, localRect, radius, grad);

    // Glossy arcade top highlight band
    if (!visual.pressed) {
      const gloss = ctx.createLinearGradient(0, localRect.y, 0, localRect.y + localRect.height * 0.48);
      gloss.addColorStop(0, 'rgba(255, 255, 255, 0.34)');
      gloss.addColorStop(1, 'rgba(255, 255, 255, 0)');
      fillRoundedRect(
        ctx,
        {
          x: localRect.x + 2,
          y: localRect.y + 2,
          width: localRect.width - 4,
          height: Math.max(10, localRect.height * 0.44),
        },
        Math.max(4, radius - 2),
        gloss,
      );
    }

    strokeRoundedRect(ctx, localRect, radius, 'rgba(255, 255, 255, 0.45)', 1.5);

    ctx.fillStyle = spec.textColor ?? defaultText;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    drawFittedText(
      ctx,
      label,
      0,
      0.5,
      Math.max(40, localRect.width - 24),
      rect.height >= 48 ? 18 : rect.height <= 36 ? 14 : 16,
      '700',
      11,
    );
    ctx.restore();
    return;
  }

  // Secondary / Subtle warm indigo-slate pill buttons
  if (visual.hovered && !visual.pressed) {
    ctx.save();
    ctx.globalAlpha = 0.14;
    strokeRoundedRect(
      ctx,
      {
        x: localRect.x - 2,
        y: localRect.y - 2,
        width: localRect.width + 4,
        height: localRect.height + 4,
      },
      radius + 2,
      accent,
      3.5,
    );
    ctx.restore();
  }

  if (!visual.pressed && variant === 'secondary') {
    fillRoundedRect(
      ctx,
      { x: localRect.x, y: localRect.y + 3, width: localRect.width, height: localRect.height },
      radius,
      'rgba(4, 10, 26, 0.48)',
    );
  }

  const fill = visual.pressed
    ? accent
    : variant === 'subtle'
      ? visual.hovered
        ? 'rgba(38, 56, 94, 0.92)'
        : 'rgba(24, 37, 66, 0.78)'
      : visual.hovered
        ? '#263B63'
        : '#1B2B4B';
  const border = visual.hovered || visual.pressed ? accent : variant === 'subtle' ? 'rgba(99, 127, 179, 0.35)' : '#39507A';
  const labelColor = visual.pressed ? '#080D1A' : (spec.textColor ?? '#F8FAFC');

  fillRoundedRect(ctx, localRect, radius, fill);

  if (!visual.pressed) {
    const grad = ctx.createLinearGradient(0, localRect.y, 0, localRect.y + localRect.height * 0.48);
    grad.addColorStop(0, visual.hovered ? 'rgba(255, 255, 255, 0.12)' : 'rgba(255, 255, 255, 0.06)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    fillRoundedRect(
      ctx,
      {
        x: localRect.x + 1,
        y: localRect.y + 1,
        width: localRect.width - 2,
        height: Math.max(8, localRect.height * 0.48),
      },
      Math.max(4, radius - 1),
      grad,
    );
  }

  strokeRoundedRect(ctx, localRect, radius, border, visual.hovered ? 1.8 : 1.3);

  // Clean small color dot on secondary buttons (gentler than sharp industrial bar)
  if (!visual.pressed && variant === 'secondary' && localRect.width >= 82) {
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(localRect.x + 12, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = labelColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  drawFittedText(
    ctx,
    label,
    variant === 'secondary' && localRect.width >= 82 ? 4 : 0,
    0.5,
    Math.max(36, localRect.width - (variant === 'secondary' && localRect.width >= 82 ? 28 : 16)),
    rect.height <= 34 ? 12 : 14,
    '700',
    10,
  );

  ctx.restore();
}
