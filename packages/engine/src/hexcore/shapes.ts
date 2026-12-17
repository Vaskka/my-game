import {
  ENEMY_CATALOG,
  MODULE_CATALOG,
  type Canvas2DContextLike,
  type EnemyEntity,
  type ModuleKind,
  type ModuleTier,
} from '@my-game/core';

function traceRegularPolygon(
  ctx: Canvas2DContextLike,
  cx: number,
  cy: number,
  radius: number,
  sides: number,
  rotation: number,
): void {
  ctx.beginPath();
  for (let i = 0; i < sides; i += 1) {
    const a = rotation + (i * Math.PI * 2) / sides;
    const x = cx + Math.cos(a) * radius;
    const y = cy + Math.sin(a) * radius;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

export function drawCoreGlyph(
  ctx: Canvas2DContextLike,
  cx: number,
  cy: number,
  radius: number,
  hpRatio: number,
  hpText: string,
  elapsedMs: number,
  breakerAvailable: boolean,
): void {
  const pulse = 0.5 + 0.5 * Math.sin(elapsedMs * 0.004);
  const safeRatio = Math.max(0, Math.min(1, hpRatio));
  const coreColor = safeRatio > 0.45 ? '#38BDF8' : safeRatio > 0.22 ? '#F59E0B' : '#FB7185';

  ctx.save();

  // Outer rotating hex frame
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
  ctx.lineWidth = 2;
  traceRegularPolygon(ctx, cx, cy, radius * 0.94, 6, elapsedMs * 0.0005);
  ctx.stroke();

  // Core interior fill
  traceRegularPolygon(ctx, cx, cy, radius * 0.8, 6, -elapsedMs * 0.0003);
  ctx.fillStyle = '#0B162C';
  ctx.fill();
  ctx.strokeStyle = coreColor;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Circular Shield HP Arc
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.64, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * safeRatio);
  ctx.strokeStyle = coreColor;
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.stroke();

  // Subtle breaker dot indicator
  if (breakerAvailable) {
    ctx.fillStyle = `rgba(52, 211, 153, ${(0.55 + pulse * 0.45).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(cx, cy - radius * 0.82, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Center "基地" caption + HP number (crisp vertical separation even on 360px mobile)
  ctx.fillStyle = '#94A3B8';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.max(8, Math.round(radius * 0.25))}px ui-sans-serif, system-ui, sans-serif`;
  ctx.fillText('基地', cx, cy - radius * 0.32);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = `700 ${Math.max(9, Math.round(radius * 0.38))}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillText(hpText, cx, cy + radius * 0.2);

  ctx.restore();
}

export function drawModuleGlyph(
  ctx: Canvas2DContextLike,
  kind: ModuleKind,
  tier: ModuleTier,
  cx: number,
  cy: number,
  radius: number,
  opts?: {
    readonly aimAngle?: number;
    readonly elapsedMs?: number;
    readonly chargeRatio?: number;
    readonly alpha?: number;
    readonly showPips?: boolean;
  },
): void {
  const def = MODULE_CATALOG[kind];
  const color = def.color;
  const elapsedMs = opts?.elapsedMs ?? 0;
  const aimAngle = opts?.aimAngle ?? -Math.PI / 2;

  ctx.save();
  if (opts?.alpha !== undefined) {
    ctx.globalAlpha = opts.alpha;
  }

  // Tier 4 Mythic rotating outer aura ring (no shadowBlur!)
  if (tier >= 4) {
    ctx.strokeStyle = 'rgba(167, 139, 250, 0.72)';
    ctx.lineWidth = 2;
    traceRegularPolygon(ctx, cx, cy, radius * 1.12, 8, elapsedMs * 0.0014);
    ctx.stroke();
  } else if (tier >= 3) {
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.48)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 1.04, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Soft outer glow layer (fast double-stroke, zero shadowBlur)
  ctx.strokeStyle = color;
  ctx.fillStyle = color;

  if (kind === 'laser') {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(aimAngle + Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, -radius * 0.88);
    ctx.lineTo(radius * 0.72, radius * 0.65);
    ctx.lineTo(0, radius * 0.34);
    ctx.lineTo(-radius * 0.72, radius * 0.65);
    ctx.closePath();
    ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
    ctx.fill();
    ctx.lineWidth = tier >= 2 ? 2.6 : 2;
    ctx.strokeStyle = color;
    ctx.stroke();

    // Inner core
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.arc(0, 0, radius * (0.18 + tier * 0.04), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (kind === 'arc') {
    traceRegularPolygon(ctx, cx, cy, radius * 0.84, 4, 0);
    ctx.fillStyle = 'rgba(52, 211, 153, 0.24)';
    ctx.fill();
    ctx.lineWidth = tier >= 2 ? 2.6 : 2;
    ctx.stroke();

    // Inner lightning zig-zag
    ctx.beginPath();
    ctx.moveTo(cx + radius * 0.12, cy - radius * 0.44);
    ctx.lineTo(cx - radius * 0.2, cy + radius * 0.02);
    ctx.lineTo(cx + radius * 0.06, cy + radius * 0.02);
    ctx.lineTo(cx - radius * 0.14, cy + radius * 0.46);
    ctx.strokeStyle = '#F8FAFC';
    ctx.lineWidth = 2;
    ctx.stroke();
  } else if (kind === 'frost') {
    traceRegularPolygon(ctx, cx, cy, radius * 0.82, 6, Math.PI / 6);
    ctx.fillStyle = 'rgba(96, 165, 250, 0.24)';
    ctx.fill();
    ctx.lineWidth = tier >= 2 ? 2.6 : 2;
    ctx.stroke();

    // Inner snowflake spokes
    ctx.strokeStyle = '#E0F2FE';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 3; i += 1) {
      const a = (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(cx - Math.cos(a) * radius * 0.42, cy - Math.sin(a) * radius * 0.42);
      ctx.lineTo(cx + Math.cos(a) * radius * 0.42, cy + Math.sin(a) * radius * 0.42);
      ctx.stroke();
    }
  } else if (kind === 'orbit') {
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.72, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(251, 113, 133, 0.2)';
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.stroke();

    const spin = elapsedMs * 0.003;
    for (let i = 0; i < 3; i += 1) {
      const a = spin + (i * Math.PI * 2) / 3;
      ctx.fillStyle = '#FB7185';
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * radius * 0.72, cy + Math.sin(a) * radius * 0.72, radius * 0.18, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.24, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'prism') {
    // Hollow refraction triangle
    traceRegularPolygon(ctx, cx, cy, radius * 0.86, 3, -Math.PI / 2);
    ctx.fillStyle = 'rgba(245, 158, 11, 0.16)';
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.stroke();

    traceRegularPolygon(ctx, cx, cy, radius * 0.44, 3, Math.PI / 2);
    ctx.strokeStyle = '#FEF3C7';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  } else if (kind === 'overclock') {
    const breathe = 1 + 0.07 * Math.sin(elapsedMs * 0.008);
    traceRegularPolygon(ctx, cx, cy, radius * 0.82 * breathe, 8, Math.PI / 8);
    ctx.fillStyle = 'rgba(251, 146, 60, 0.18)';
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Inner double chevron >>
    ctx.strokeStyle = '#FFEDD5';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - radius * 0.3, cy - radius * 0.26);
    ctx.lineTo(cx - radius * 0.02, cy);
    ctx.lineTo(cx - radius * 0.3, cy + radius * 0.26);
    ctx.moveTo(cx + radius * 0.04, cy - radius * 0.26);
    ctx.lineTo(cx + radius * 0.32, cy);
    ctx.lineTo(cx + radius * 0.04, cy + radius * 0.26);
    ctx.stroke();
  } else if (kind === 'capacitor') {
    const s = radius * 0.74;
    ctx.fillStyle = 'rgba(167, 139, 250, 0.18)';
    ctx.fillRect(cx - s, cy - s, s * 2, s * 2);
    ctx.lineWidth = 2.2;
    ctx.strokeRect(cx - s, cy - s, s * 2, s * 2);

    const charge = Math.max(0, Math.min(1, opts?.chargeRatio ?? 0.35));
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.48, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * charge);
    ctx.strokeStyle = '#EDE9FE';
    ctx.lineWidth = 3;
    ctx.stroke();
  } else if (kind === 'pulse') {
    // Heavy Artillery Pulse Cannon: thick armored diamond + twin orange core
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(aimAngle + Math.PI / 2);
    traceRegularPolygon(ctx, 0, 0, radius * 0.84, 6, 0);
    ctx.fillStyle = 'rgba(249, 115, 22, 0.25)';
    ctx.fill();
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.fillStyle = '#FFEDD5';
    ctx.fillRect(-radius * 0.24, -radius * 0.72, radius * 0.48, radius * 0.52);
    ctx.beginPath();
    ctx.arc(0, radius * 0.08, radius * 0.26, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
  } else if (kind === 'siphon') {
    // Siphon Lance: sleek elongated spear + violet ring
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(aimAngle + Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, -radius * 0.94);
    ctx.lineTo(radius * 0.44, radius * 0.15);
    ctx.lineTo(0, radius * 0.78);
    ctx.lineTo(-radius * 0.44, radius * 0.15);
    ctx.closePath();
    ctx.fillStyle = 'rgba(192, 132, 252, 0.28)';
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.fillStyle = '#F3E8FF';
    ctx.beginPath();
    ctx.arc(0, -radius * 0.1, radius * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (kind === 'relay') {
    // Mirror Relay: glowing 4-way cross bridge + center prism node
    const arm = radius * 0.82;
    const thick = radius * 0.26;
    ctx.fillStyle = 'rgba(34, 211, 238, 0.22)';
    ctx.fillRect(cx - arm, cy - thick, arm * 2, thick * 2);
    ctx.fillRect(cx - thick, cy - arm, thick * 2, arm * 2);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.strokeRect(cx - arm, cy - thick, arm * 2, thick * 2);
    ctx.strokeRect(cx - thick, cy - arm, thick * 2, arm * 2);
    ctx.fillStyle = '#ECFEFF';
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.24, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'gravity') {
    // Gravity Well: rotating concentric vortex arcs
    const spin = -elapsedMs * 0.0025;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 3; i += 1) {
      const a0 = spin + (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 0.78, a0, a0 + 1.25);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.42, -spin, -spin + Math.PI * 1.4);
    ctx.strokeStyle = '#C7D2FE';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.fillStyle = '#1E1B4B';
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.26, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // bank: pentagon + currency core
    traceRegularPolygon(ctx, cx, cy, radius * 0.82, 5, -Math.PI / 2);
    ctx.fillStyle = 'rgba(250, 204, 21, 0.2)';
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.fillStyle = '#FEF9C3';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${Math.max(10, Math.round(radius * 0.75))}px ui-monospace, monospace`;
    ctx.fillText('⚡', cx, cy + 1);
  }

  // Tier pips at bottom of glyph (optional when cell draws explicit text badge)
  if (opts?.showPips !== false) {
    const pipY = cy + radius * 0.94;
    const pipSpacing = Math.max(5, radius * 0.34);
    const startX = cx - ((tier - 1) * pipSpacing) / 2;
    for (let i = 0; i < tier; i += 1) {
      ctx.fillStyle = tier === 4 ? '#C4B5FD' : '#F8FAFC';
      ctx.beginPath();
      ctx.arc(startX + i * pipSpacing, pipY, Math.max(1.8, radius * 0.11), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

export function drawGuideArrow(
  ctx: Canvas2DContextLike,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  elapsedMs: number,
): void {
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.max(1, Math.hypot(dx, dy));
  const curveOffset = Math.min(48, len * 0.18);
  const cx = mx - (dy / len) * curveOffset;
  const cy = my + (dx / len) * curveOffset;

  ctx.save();
  // Animated marching dots along quadratic bezier curve (compatible with all Canvas2D runtimes)
  const steps = Math.max(10, Math.round(len / 14));
  const phase = (elapsedMs * 0.0022) % 1;

  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    const u = 1 - t;
    const px = u * u * x1 + 2 * u * t * cx + t * t * x2;
    const py = u * u * y1 + 2 * u * t * cy + t * t * y2;
    ctx.lineTo(px, py);
  }
  ctx.stroke();

  // Flowing energy beads along curve
  const beadCount = 6;
  ctx.fillStyle = color;
  for (let b = 0; b < beadCount; b += 1) {
    const t = (b / beadCount + phase) % 1;
    const u = 1 - t;
    const px = u * u * x1 + 2 * u * t * cx + t * t * x2;
    const py = u * u * y1 + 2 * u * t * cy + t * t * y2;
    ctx.globalAlpha = 0.45 + 0.55 * Math.sin(t * Math.PI);
    ctx.beginPath();
    ctx.arc(px, py, 4.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp arrowhead at destination
  const tangentX = x2 - cx;
  const tangentY = y2 - cy;
  const angle = Math.atan2(tangentY, tangentX);
  ctx.globalAlpha = 0.96;
  ctx.translate(x2, y2);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(2, 0);
  ctx.lineTo(-13, -7.5);
  ctx.lineTo(-9, 0);
  ctx.lineTo(-13, 7.5);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

export function drawEnemyGlyph(
  ctx: Canvas2DContextLike,
  enemy: EnemyEntity,
  sx: number,
  sy: number,
  radiusPx: number,
  elapsedMs: number,
): void {
  const def = ENEMY_CATALOG[enemy.kind];
  const color = enemy.hitFlashMs > 0 ? '#FFFFFF' : def.color;
  const angleToCenter = Math.atan2(-enemy.y, -enemy.x);

  ctx.save();

  // Chill frost ring
  if (enemy.chillMs > 0) {
    ctx.strokeStyle = 'rgba(96, 165, 250, 0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, sy, radiusPx + 4, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Energy shield halo
  if (enemy.shield > 0) {
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(sx, sy, radiusPx + 2.5, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = color;
  ctx.strokeStyle = '#080D1A';
  ctx.lineWidth = 1.5;

  if (enemy.kind === 'runner' || enemy.kind === 'rusher' || enemy.kind === 'swarm') {
    traceRegularPolygon(ctx, sx, sy, radiusPx, 3, angleToCenter);
    ctx.fill();
    ctx.stroke();
  } else if (enemy.kind === 'tank' || enemy.kind === 'armored') {
    traceRegularPolygon(ctx, sx, sy, radiusPx, enemy.kind === 'armored' ? 8 : 6, elapsedMs * 0.0008);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#FFEDD5';
    ctx.lineWidth = enemy.kind === 'armored' ? 2.2 : 1.5;
    traceRegularPolygon(ctx, sx, sy, radiusPx * 0.56, 6, -elapsedMs * 0.0008);
    ctx.stroke();
  } else if (enemy.kind === 'splitter') {
    traceRegularPolygon(ctx, sx, sy, radiusPx, 4, Math.PI / 4 + elapsedMs * 0.0012);
    ctx.fill();
    ctx.stroke();
  } else if (enemy.kind === 'shielder' || enemy.kind === 'leech') {
    traceRegularPolygon(ctx, sx, sy, radiusPx, 4, angleToCenter);
    ctx.fill();
    ctx.stroke();
  } else if (enemy.kind === 'healer') {
    const w = radiusPx * 0.42;
    const l = radiusPx * 0.92;
    ctx.fillRect(sx - w, sy - l, w * 2, l * 2);
    ctx.fillRect(sx - l, sy - w, l * 2, w * 2);
    ctx.strokeRect(sx - w, sy - l, w * 2, l * 2);
  } else if (enemy.kind === 'phaser') {
    traceRegularPolygon(ctx, sx, sy, radiusPx, 3, angleToCenter);
    ctx.fill();
    ctx.strokeStyle = '#F3E8FF';
    ctx.lineWidth = 1.6;
    traceRegularPolygon(ctx, sx, sy, radiusPx * 0.6, 3, angleToCenter + Math.PI);
    ctx.stroke();
  } else if (enemy.kind === 'carrier') {
    traceRegularPolygon(ctx, sx, sy, radiusPx, 5, elapsedMs * 0.0006);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#EDE9FE';
    ctx.beginPath();
    ctx.arc(sx, sy, radiusPx * 0.3, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Boss multi-ring rotating core (5 distinct bosses!)
    traceRegularPolygon(ctx, sx, sy, radiusPx, 8, elapsedMs * 0.001);
    ctx.fillStyle = enemy.hitFlashMs > 0 ? '#FFFFFF' : 'rgba(244, 63, 94, 0.35)';
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.stroke();

    traceRegularPolygon(ctx, sx, sy, radiusPx * 0.62, 6, -elapsedMs * 0.0018);
    ctx.fillStyle = color;
    ctx.fill();

    ctx.fillStyle = '#FFF1F2';
    ctx.beginPath();
    ctx.arc(sx, sy, radiusPx * 0.24, 0, Math.PI * 2);
    ctx.fill();
  }

  // Mini HP bar for damaged non-boss enemies
  if (!enemy.isBoss && (enemy.hp < enemy.maxHp || enemy.shield > 0)) {
    const barW = Math.max(18, radiusPx * 2.1);
    const barH = 3;
    const bx = sx - barW / 2;
    const by = sy - radiusPx - 7;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.fillRect(bx, by, barW, barH);
    const ratio = Math.max(0, Math.min(1, enemy.hp / enemy.maxHp));
    ctx.fillStyle = enemy.shield > 0 ? '#38BDF8' : '#FB7185';
    ctx.fillRect(bx, by, barW * ratio, barH);
  }

  ctx.restore();
}

export function drawCircuitTrace(
  ctx: Canvas2DContextLike,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  elapsedMs: number,
  highlighted: boolean,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.globalAlpha = highlighted ? 0.9 : 0.45;
  ctx.lineWidth = highlighted ? 3.5 : 2.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  // Animated directional pulse dot flowing from provider -> receiver
  const t = ((elapsedMs * 0.0014) % 1 + 1) % 1;
  const px = x1 + (x2 - x1) * t;
  const py = y1 + (y2 - y1) * t;
  ctx.globalAlpha = highlighted ? 1 : 0.8;
  ctx.fillStyle = '#F8FAFC';
  ctx.beginPath();
  ctx.arc(px, py, highlighted ? 3.5 : 2.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

export function drawLightningBolt(
  ctx: Canvas2DContextLike,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  width: number,
  seed: number,
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.max(1, Math.sqrt(dx * dx + dy * dy));
  const nx = -dy / len;
  const ny = dx / len;
  const segments = 4;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const trace = (): void => {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    for (let i = 1; i < segments; i += 1) {
      const t = i / segments;
      const jitter = Math.sin(seed * 13.7 + i * 7.3) * Math.min(12, len * 0.12);
      ctx.lineTo(x1 + dx * t + nx * jitter, y1 + dy * t + ny * jitter);
    }
    ctx.lineTo(x2, y2);
  };

  // Outer glow stroke
  trace();
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = width * 2.5;
  ctx.stroke();

  // Crisp inner bolt
  trace();
  ctx.strokeStyle = '#F8FAFC';
  ctx.globalAlpha = 0.95;
  ctx.lineWidth = Math.max(1.2, width * 0.75);
  ctx.stroke();

  ctx.restore();
}
