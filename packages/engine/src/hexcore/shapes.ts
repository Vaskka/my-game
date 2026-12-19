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
  coreLabel: string = '基地',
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

  // Center "基地" caption + HP number (adaptive vertical separation for tiny 360x640 cells!)
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (radius >= 19) {
    ctx.fillStyle = '#94A3B8';
    ctx.font = `700 ${Math.max(7, Math.round(radius * 0.24))}px ui-sans-serif, system-ui, sans-serif`;
    ctx.fillText(coreLabel, cx, cy - radius * 0.36);

    ctx.fillStyle = '#F8FAFC';
    ctx.font = `700 ${Math.max(9, Math.round(radius * 0.38))}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillText(hpText, cx, cy + radius * 0.24);
  } else {
    ctx.fillStyle = '#F8FAFC';
    ctx.font = `700 ${Math.max(10, Math.round(radius * 0.56))}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillText(hpText, cx, cy + 0.5);
  }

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

  // Tier 3 & Tier 4 High-Tier Mythic rotating outer aura rings & orbiting sparks (zero shadowBlur!)
  if (tier >= 4) {
    ctx.strokeStyle = 'rgba(167, 139, 250, 0.78)';
    ctx.lineWidth = 2;
    traceRegularPolygon(ctx, cx, cy, radius * 1.18, 8, elapsedMs * 0.0014);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(250, 204, 21, 0.65)';
    ctx.lineWidth = 1.4;
    traceRegularPolygon(ctx, cx, cy, radius * 1.04, 4, -elapsedMs * 0.0018);
    ctx.stroke();

    for (let s = 0; s < 3; s += 1) {
      const a = elapsedMs * 0.0032 + (s * Math.PI * 2) / 3;
      const sx = cx + Math.cos(a) * radius * 1.16;
      const sy = cy + Math.sin(a) * radius * 1.16;
      ctx.fillStyle = s === 0 ? '#FACC15' : '#38BDF8';
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(1.8, radius * 0.1), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (tier >= 3) {
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.56)';
    ctx.lineWidth = 1.6;
    const baseA = elapsedMs * 0.0011;
    for (let seg = 0; seg < 4; seg += 1) {
      const startA = baseA + (seg * Math.PI) / 2;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.08, startA, startA + Math.PI * 0.32);
      ctx.stroke();
    }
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


export function drawAmbientCircuitBg(
  ctx: Canvas2DContextLike,
  width: number,
  height: number,
  elapsedMs: number,
): void {
  ctx.save();
  // Warm midnight-indigo cosmic nebula backdrop (livelier & more inviting than pitch-black!)
  const bg = ctx.createRadialGradient(
    width * 0.5,
    height * 0.28,
    24,
    width * 0.5,
    height * 0.45,
    Math.max(width, height) * 0.78,
  );
  bg.addColorStop(0, '#1B2D56');
  bg.addColorStop(0.5, '#101A36');
  bg.addColorStop(1, '#0A1022');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Soft glowing arcade bokeh motes drifting gently
  const motes = [
    { rx: 0.16, ry: 0.18, r: 44, color: 'rgba(56, 189, 248, 0.08)', speed: 0.0007 },
    { rx: 0.84, ry: 0.24, r: 52, color: 'rgba(245, 158, 11, 0.075)', speed: 0.0006 },
    { rx: 0.22, ry: 0.78, r: 48, color: 'rgba(167, 139, 250, 0.075)', speed: 0.00055 },
    { rx: 0.8, ry: 0.76, r: 42, color: 'rgba(52, 211, 153, 0.07)', speed: 0.00065 },
  ];
  for (let i = 0; i < motes.length; i += 1) {
    const m = motes[i]!;
    const mx = width * m.rx + Math.sin(elapsedMs * m.speed + i * 2.1) * 18;
    const my = height * m.ry + Math.cos(elapsedMs * m.speed * 0.85 + i) * 14;
    const g = ctx.createRadialGradient(mx, my, 2, mx, my, m.r);
    g.addColorStop(0, m.color);
    g.addColorStop(1, 'rgba(10, 16, 34, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(mx, my, m.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle starlight speckles
  ctx.fillStyle = 'rgba(226, 232, 240, 0.24)';
  for (let i = 0; i < 18; i += 1) {
    const sx = ((i * 197.3) % 1) * width;
    const sy = ((i * 313.7 + elapsedMs * 0.000004 * (i % 3 + 1)) % 1) * height;
    const twinkle = 0.4 + 0.6 * Math.sin(elapsedMs * 0.003 + i * 1.9);
    ctx.globalAlpha = twinkle * 0.45;
    ctx.beginPath();
    ctx.arc(sx, sy, i % 3 === 0 ? 1.8 : 1.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Live 60fps mini-battle showcase on the Title Screen so first-time players
 * immediately see "turrets + link -> dual lasers blasting colorful enemies!" in 0.5s.
 */
export function drawTitleLiveDemo(
  ctx: Canvas2DContextLike,
  cx: number,
  cy: number,
  scale: number,
  elapsedMs: number,
  coreLabel: string,
): void {
  ctx.save();
  const s = Math.max(0.68, Math.min(1.15, scale));
  const spacing = 54 * s;

  // Soft glowing platform halo beneath mini 3-tile defense rig
  const glow = ctx.createRadialGradient(cx, cy, 10 * s, cx, cy, 132 * s);
  glow.addColorStop(0, 'rgba(56, 189, 248, 0.24)');
  glow.addColorStop(0.6, 'rgba(56, 189, 248, 0.06)');
  glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, 132 * s, 0, Math.PI * 2);
  ctx.fill();

  // Gentle circular defense radar ring
  ctx.strokeStyle = 'rgba(94, 234, 212, 0.24)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy, 82 * s, 0, Math.PI * 2);
  ctx.stroke();

  // Mini glowing synergy links: Prism (left) <-> Core (center) <-> Laser (right)
  const prismX = cx - spacing;
  const laserX = cx + spacing;
  drawCircuitTrace(ctx, prismX, cy, cx, cy, '#F59E0B', elapsedMs, true);
  drawCircuitTrace(ctx, cx, cy, laserX, cy, '#38BDF8', elapsedMs, true);

  // Looping arcade targets approaching from upper-right & lower-right, zapped by dual cyan beams!
  const cycle = (elapsedMs % 1500) / 1500; // 0..1
  const targetA = {
    x: cx + (132 - Math.min(1, cycle * 1.15) * 42) * s,
    y: cy - (50 - Math.min(1, cycle * 1.15) * 14) * s,
    color: '#FB7185',
  };
  const targetB = {
    x: cx + (126 - Math.min(1, cycle * 1.15) * 36) * s,
    y: cy + (44 - Math.min(1, cycle * 1.15) * 14) * s,
    color: '#A78BFA',
  };

  // Firing dual beams at cycle 0.48..0.68
  const isFiring = cycle >= 0.48 && cycle <= 0.68;
  const isPopping = cycle > 0.62 && cycle <= 0.88;
  const aimAngle = Math.atan2(targetA.y - cy, targetA.x - laserX);

  if (isFiring) {
    const beamAlpha = 1 - Math.abs(cycle - 0.58) / 0.12;
    for (const tgt of [targetA, targetB]) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.globalAlpha = Math.max(0.2, beamAlpha * 0.45);
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 8 * s;
      ctx.beginPath();
      ctx.moveTo(laserX, cy);
      ctx.lineTo(tgt.x, tgt.y);
      ctx.stroke();

      ctx.globalAlpha = Math.max(0.4, beamAlpha);
      ctx.strokeStyle = '#F8FAFC';
      ctx.lineWidth = 2.6 * s;
      ctx.beginPath();
      ctx.moveTo(laserX, cy);
      ctx.lineTo(tgt.x, tgt.y);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Draw incoming neon critters before they pop, or joyful burst sparks when popped!
  if (cycle < 0.65) {
    const fadeIn = Math.min(1, cycle / 0.16);
    for (const tgt of [targetA, targetB]) {
      ctx.save();
      ctx.globalAlpha = fadeIn;
      ctx.fillStyle = tgt.color;
      ctx.beginPath();
      ctx.arc(tgt.x, tgt.y, 10.5 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      // Cute bright arcade eye dot
      ctx.fillStyle = '#0B1528';
      ctx.beginPath();
      ctx.arc(tgt.x - 3 * s, tgt.y - 1 * s, 2.2 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  if (isPopping) {
    const p = (cycle - 0.62) / 0.26;
    for (const tgt of [targetA, targetB]) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - p);
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(tgt.x, tgt.y, (8 + p * 22) * s, 0, Math.PI * 2);
      ctx.stroke();
      for (let k = 0; k < 6; k += 1) {
        const a = (k * Math.PI) / 3 + p * 0.5;
        ctx.fillStyle = k % 2 === 0 ? '#FACC15' : tgt.color;
        ctx.beginPath();
        ctx.arc(tgt.x + Math.cos(a) * p * 24 * s, tgt.y + Math.sin(a) * p * 24 * s, 2.6 * s, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // Subtle rounded tiles behind the 3 hero pieces
  const tileR = 24 * s;
  for (const tx of [prismX, cx, laserX]) {
    ctx.fillStyle = tx === cx ? 'rgba(56, 189, 248, 0.18)' : 'rgba(28, 43, 75, 0.85)';
    ctx.strokeStyle = tx === cx ? 'rgba(56, 189, 248, 0.65)' : 'rgba(99, 127, 179, 0.42)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(tx, cy, tileR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Draw the 3 hero pieces cleanly on top
  drawModuleGlyph(ctx, 'prism', 2, prismX, cy, 17 * s, { elapsedMs, showPips: false });
  drawCoreGlyph(ctx, cx, cy, 22 * s, 1, '100', elapsedMs, true, coreLabel);
  drawModuleGlyph(ctx, 'laser', 3, laserX, cy, 18 * s, { elapsedMs, aimAngle, showPips: false });

  ctx.restore();
}

export function drawDangerVignette(
  ctx: Canvas2DContextLike,
  rect: { readonly x: number; readonly y: number; readonly width: number; readonly height: number },
  intensity: number,
  color: string,
): void {
  if (intensity <= 0.01) return;
  ctx.save();
  const cornerLen = Math.min(34, Math.min(rect.width, rect.height) * 0.12);
  ctx.strokeStyle = color;
  ctx.globalAlpha = Math.min(0.85, intensity * 0.72);
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  const x0 = rect.x + 6;
  const y0 = rect.y + 6;
  const x1 = rect.x + rect.width - 6;
  const y1 = rect.y + rect.height - 6;

  // 4 precision tactical warning corner brackets
  ctx.beginPath();
  ctx.moveTo(x0, y0 + cornerLen);
  ctx.lineTo(x0, y0);
  ctx.lineTo(x0 + cornerLen, y0);

  ctx.moveTo(x1 - cornerLen, y0);
  ctx.lineTo(x1, y0);
  ctx.lineTo(x1, y0 + cornerLen);

  ctx.moveTo(x0, y1 - cornerLen);
  ctx.lineTo(x0, y1);
  ctx.lineTo(x0 + cornerLen, y1);

  ctx.moveTo(x1 - cornerLen, y1);
  ctx.lineTo(x1, y1);
  ctx.lineTo(x1, y1 - cornerLen);
  ctx.stroke();
  ctx.restore();
}


/**
 * Crisp pure Canvas 2D Gear icon (big, legible, font-independent across iOS/Android WeChat & PC).
 */
export function drawGearIcon(
  ctx: Canvas2DContextLike,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  muted = false,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  const teeth = 8;
  const outerR = radius;
  const innerR = radius * 0.72;
  const holeR = radius * 0.34;

  ctx.beginPath();
  for (let i = 0; i < teeth * 2; i += 1) {
    const a = (i * Math.PI) / teeth;
    const r = i % 2 === 0 ? outerR : innerR;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.8, radius * 0.22);
  ctx.lineJoin = 'round';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, holeR, 0, Math.PI * 2);
  ctx.stroke();

  if (muted) {
    ctx.strokeStyle = '#FB7185';
    ctx.lineWidth = Math.max(2.2, radius * 0.25);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-radius * 0.9, radius * 0.9);
    ctx.lineTo(radius * 0.9, -radius * 0.9);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Crisp pure Canvas 2D Circular Restart Arrow icon.
 */
export function drawRestartIcon(
  ctx: Canvas2DContextLike,
  cx: number,
  cy: number,
  radius: number,
  color: string,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  const r = radius * 0.78;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(2.1, radius * 0.25);
  ctx.lineCap = 'round';

  // Open circular arc (~285 deg) ending at upper-left for arrowhead
  const startA = -Math.PI * 0.72;
  const endA = Math.PI * 0.88;
  ctx.beginPath();
  ctx.arc(0, 0, r, startA, endA, false);
  ctx.stroke();

  // Bold arrowhead pointing counter-clockwise at startA
  const ax = Math.cos(startA) * r;
  const ay = Math.sin(startA) * r;
  const head = Math.max(4, radius * 0.48);
  ctx.beginPath();
  ctx.moveTo(ax - head * 0.35, ay + head * 0.35);
  ctx.lineTo(ax - head * 0.95, ay - head * 0.55);
  ctx.lineTo(ax + head * 0.55, ay - head * 0.55);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
