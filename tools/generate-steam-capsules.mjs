#!/usr/bin/env node
/**
 * Procedurally renders ALL official Steam Store Graphical Assets (2024-2026 HD specs)
 * and the WeChat 5:4 share cover using Pure Canvas 2D geometric vectors.
 * 100% deterministic code-rendered art — ZERO external or AI-generated assets.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const steamOutDir = path.join(repoRoot, 'docs/06_STORE_MARKETING/steam_store/capsules');
const wechatOutDir = path.join(repoRoot, 'docs/06_STORE_MARKETING/wechat_launch');

function resolveChromiumExecutable() {
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
    return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  }
  try {
    const p = chromium.executablePath();
    if (p && fs.existsSync(p)) return undefined;
  } catch {
    // fallback
  }
  const cacheDirs = [
    path.join(os.homedir(), 'Library', 'Caches', 'ms-playwright'),
    path.join(os.homedir(), '.cache', 'ms-playwright'),
  ];
  for (const cacheDir of cacheDirs) {
    if (!fs.existsSync(cacheDir)) continue;
    const entries = fs.readdirSync(cacheDir).sort().reverse();
    for (const entry of entries) {
      if (entry.startsWith('chromium_headless_shell-')) {
        const cands = [
          path.join(cacheDir, entry, 'chrome-headless-shell-mac-arm64', 'chrome-headless-shell'),
          path.join(cacheDir, entry, 'chrome-headless-shell-mac-x64', 'chrome-headless-shell'),
          path.join(cacheDir, entry, 'chrome-linux', 'headless_shell'),
        ];
        const hit = cands.find((x) => fs.existsSync(x));
        if (hit) return hit;
      }
      if (entry.startsWith('chromium-')) {
        const cands = [
          path.join(cacheDir, entry, 'chrome-mac-arm64', 'Google Chrome for Testing.app', 'Contents', 'MacOS', 'Google Chrome for Testing'),
          path.join(cacheDir, entry, 'chrome-mac-x64', 'Google Chrome for Testing.app', 'Contents', 'MacOS', 'Google Chrome for Testing'),
          path.join(cacheDir, entry, 'chrome-linux', 'chrome'),
        ];
        const hit = cands.find((x) => fs.existsSync(x));
        if (hit) return hit;
      }
    }
  }
  const sys = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  return fs.existsSync(sys) ? sys : undefined;
}

const RENDER_HTML = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  html, body { margin: 0; padding: 0; background: transparent; overflow: hidden; }
  canvas { display: block; }
</style>
</head>
<body>
<canvas id="c"></canvas>
<script>
const FONT_EN = '"Avenir Next", "Montserrat", "DIN Alternate", "SF Pro Display", "Segoe UI", system-ui, sans-serif';
const FONT_CN = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", system-ui, sans-serif';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawHexPath(ctx, cx, cy, radius, rot = -Math.PI / 6) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = rot + (i * Math.PI) / 3;
    const px = cx + Math.cos(a) * radius;
    const py = cy + Math.sin(a) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

// Deterministic PRNG so art is 100% reproducible across machines
function mulberry32(seed) {
  let a = seed >>> 0;
  return function() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function drawBackdrop(ctx, w, h, focusX, focusY, scale) {
  // Deep indigo-navy cosmic silicon backdrop
  const bg = ctx.createRadialGradient(focusX, focusY, 10 * scale, focusX, focusY, Math.max(w, h) * 0.92);
  bg.addColorStop(0, '#17305A');
  bg.addColorStop(0.38, '#0D1C38');
  bg.addColorStop(0.75, '#081124');
  bg.addColorStop(1, '#050914');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Secondary warm amber nebula glow for arcade contrast
  const amberGlow = ctx.createRadialGradient(
    focusX + 180 * scale,
    focusY - 120 * scale,
    8 * scale,
    focusX + 180 * scale,
    focusY - 120 * scale,
    360 * scale,
  );
  amberGlow.addColorStop(0, 'rgba(245, 158, 11, 0.16)');
  amberGlow.addColorStop(0.55, 'rgba(251, 113, 133, 0.06)');
  amberGlow.addColorStop(1, 'rgba(245, 158, 11, 0)');
  ctx.fillStyle = amberGlow;
  ctx.fillRect(0, 0, w, h);

  // Subtle violet lower-left aura
  const violetGlow = ctx.createRadialGradient(
    w * 0.14,
    h * 0.86,
    8 * scale,
    w * 0.14,
    h * 0.86,
    Math.max(w, h) * 0.45,
  );
  violetGlow.addColorStop(0, 'rgba(167, 139, 250, 0.14)');
  violetGlow.addColorStop(1, 'rgba(167, 139, 250, 0)');
  ctx.fillStyle = violetGlow;
  ctx.fillRect(0, 0, w, h);

  // Subtle geometric PCB grid lines
  const step = Math.max(24, Math.round(48 * scale));
  ctx.save();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.055)';
  ctx.lineWidth = Math.max(1, 1 * scale);
  for (let x = (focusX % step); x < w; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = (focusY % step); y < h; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Ambient bokeh sparks & silicon traces
  const rng = mulberry32(42077);
  for (let i = 0; i < 42; i++) {
    const px = rng() * w;
    const py = rng() * h;
    const pr = (1.2 + rng() * 3.2) * scale;
    const col = i % 3 === 0 ? 'rgba(56, 189, 248, 0.25)' : i % 3 === 1 ? 'rgba(245, 158, 11, 0.22)' : 'rgba(167, 139, 250, 0.2)';
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawBattleDiorama(ctx, cx, cy, scale, opts = {}) {
  const showEnemies = opts.showEnemies !== false;
  const ringCount = opts.ringCount ?? 3;
  const gridSpan = 216 * scale;
  const cell = gridSpan / 3;
  const g0x = cx - gridSpan / 2;
  const g0y = cy - gridSpan / 2;

  ctx.save();

  // Concentric tactical radar rings
  for (let i = 1; i <= ringCount; i++) {
    const rad = (138 + i * 68) * scale;
    ctx.strokeStyle = i === 1 ? 'rgba(56, 189, 248, 0.24)' : 'rgba(56, 189, 248, 0.11)';
    ctx.lineWidth = (i === 1 ? 2.2 : 1.3) * scale;
    if (i > 1) ctx.setLineDash([8 * scale, 8 * scale]);
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Overclock glowing arc segments around the 3x3 matrix
  const arcs = [
    { a0: -2.35, a1: -0.95, color: '#38BDF8' },
    { a0: 0.78, a1: 2.25, color: '#38BDF8' },
    { a0: -0.58, a1: 0.42, color: '#F59E0B' },
    { a0: 2.55, a1: 3.55, color: '#34D399' },
  ];
  for (const arc of arcs) {
    ctx.save();
    ctx.shadowColor = arc.color;
    ctx.shadowBlur = 16 * scale;
    ctx.strokeStyle = arc.color;
    ctx.lineWidth = 4.2 * scale;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy, 152 * scale, arc.a0, arc.a1);
    ctx.stroke();
    ctx.restore();
  }

  // 3x3 Silicon Matrix cells
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const pad = 5 * scale;
      const rx = g0x + col * cell + pad;
      const ry = g0y + row * cell + pad;
      const rw = cell - pad * 2;
      const isCenter = row === 1 && col === 1;
      const isOrtho = (row === 1) !== (col === 1);
      roundRect(ctx, rx, ry, rw, rw, 10 * scale);
      ctx.fillStyle = isCenter
        ? 'rgba(56, 189, 248, 0.20)'
        : isOrtho
          ? 'rgba(22, 41, 74, 0.88)'
          : 'rgba(13, 24, 46, 0.74)';
      ctx.fill();
      ctx.strokeStyle = isCenter
        ? 'rgba(56, 189, 248, 0.78)'
        : isOrtho
          ? 'rgba(56, 189, 248, 0.42)'
          : 'rgba(53, 77, 125, 0.45)';
      ctx.lineWidth = (isCenter ? 2.6 : 1.6) * scale;
      ctx.stroke();
    }
  }

  // Glowing orthogonal synergy traces
  const traces = [
    { dx: 0, dy: -cell, color: '#38BDF8' },
    { dx: -cell, dy: 0, color: '#F59E0B' },
    { dx: cell, dy: 0, color: '#34D399' },
    { dx: 0, dy: cell, color: '#A78BFA' },
    // Corner boost chains!
    { x0: -cell, y0: 0, x1: -cell, y1: -cell, color: '#F59E0B' },
    { x0: 0, y0: -cell, x1: cell, y1: -cell, color: '#38BDF8' },
    { x0: cell, y0: 0, x1: cell, y1: cell, color: '#34D399' },
  ];
  for (const tr of traces) {
    const sx = cx + (tr.x0 ?? 0);
    const sy = cy + (tr.y0 ?? 0);
    const ex = cx + (tr.x1 ?? tr.dx);
    const ey = cy + (tr.y1 ?? tr.dy);
    ctx.save();
    ctx.shadowColor = tr.color;
    ctx.shadowBlur = 14 * scale;
    ctx.strokeStyle = tr.color;
    ctx.lineWidth = 5.5 * scale;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.8 * scale;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.restore();
  }

  // Live weapons fire (Cyan Split-Lasers + Emerald Chain-Arc + Amber Frost Pulse + Impact Bursts)
  if (showEnemies) {
    const targets = [
      { x: cx + 195 * scale, y: cy - 118 * scale, r: 16 * scale, color: '#FB7185', kind: 'hex', beamFrom: { x: cx, y: cy - cell }, beamColor: '#38BDF8' },
      { x: cx + 225 * scale, y: cy - 28 * scale, r: 13 * scale, color: '#F97316', kind: 'tri', beamFrom: { x: cx + cell, y: cy - cell }, beamColor: '#38BDF8' },
      { x: cx + 206 * scale, y: cy + 86 * scale, r: 19 * scale, color: '#FB7185', kind: 'boss', beamFrom: { x: cx + cell, y: cy }, beamColor: '#34D399', isArc: true },
      { x: cx - 196 * scale, y: cy - 102 * scale, r: 14 * scale, color: '#F43F5E', kind: 'tri', beamFrom: { x: cx - cell, y: cy - cell }, beamColor: '#F59E0B' },
      { x: cx - 182 * scale, y: cy + 108 * scale, r: 15 * scale, color: '#FB7185', kind: 'hex', beamFrom: { x: cx, y: cy + cell }, beamColor: '#A78BFA' },
    ];

    for (const tg of targets) {
      ctx.save();
      ctx.shadowColor = tg.beamColor;
      ctx.shadowBlur = 18 * scale;
      ctx.strokeStyle = tg.beamColor;
      ctx.lineWidth = (tg.isArc ? 4.5 : 6.2) * scale;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tg.beamFrom.x, tg.beamFrom.y);
      if (tg.isArc) {
        const mx1 = tg.beamFrom.x + (tg.x - tg.beamFrom.x) * 0.36;
        const my1 = tg.beamFrom.y + (tg.y - tg.beamFrom.y) * 0.36 - 18 * scale;
        const mx2 = tg.beamFrom.x + (tg.x - tg.beamFrom.x) * 0.72;
        const my2 = tg.beamFrom.y + (tg.y - tg.beamFrom.y) * 0.72 + 16 * scale;
        ctx.lineTo(mx1, my1);
        ctx.lineTo(mx2, my2);
      }
      ctx.lineTo(tg.x, tg.y);
      ctx.stroke();

      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.0 * scale;
      ctx.stroke();

      // Impact hit flash + geometric shards
      const hitGlow = ctx.createRadialGradient(tg.x, tg.y, 2 * scale, tg.x, tg.y, 38 * scale);
      hitGlow.addColorStop(0, 'rgba(255,255,255,0.95)');
      hitGlow.addColorStop(0.35, tg.beamColor + '99');
      hitGlow.addColorStop(1, tg.beamColor + '00');
      ctx.fillStyle = hitGlow;
      ctx.beginPath();
      ctx.arc(tg.x, tg.y, 38 * scale, 0, Math.PI * 2);
      ctx.fill();

      // Enemy geometric body
      ctx.shadowColor = tg.color;
      ctx.shadowBlur = 14 * scale;
      ctx.fillStyle = '#2B0D1A';
      ctx.strokeStyle = tg.color;
      ctx.lineWidth = 3.2 * scale;
      if (tg.kind === 'boss') {
        drawHexPath(ctx, tg.x, tg.y, tg.r, 0);
        ctx.fill();
        ctx.stroke();
        drawHexPath(ctx, tg.x, tg.y, tg.r * 0.55, Math.PI / 6);
        ctx.strokeStyle = '#FCD34D';
        ctx.lineWidth = 2.2 * scale;
        ctx.stroke();
      } else if (tg.kind === 'tri') {
        ctx.beginPath();
        ctx.moveTo(tg.x, tg.y - tg.r);
        ctx.lineTo(tg.x + tg.r * 0.9, tg.y + tg.r * 0.78);
        ctx.lineTo(tg.x - tg.r * 0.9, tg.y + tg.r * 0.78);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        drawHexPath(ctx, tg.x, tg.y, tg.r, -Math.PI / 6);
        ctx.fill();
        ctx.stroke();
      }

      // Sparks around impact
      for (let sIdx = 0; sIdx < 5; sIdx++) {
        const ang = (sIdx * Math.PI * 2) / 5 + 0.4;
        const dist = (22 + (sIdx % 2) * 10) * scale;
        ctx.fillStyle = sIdx % 2 === 0 ? '#FFFFFF' : '#FCD34D';
        ctx.beginPath();
        ctx.arc(tg.x + Math.cos(ang) * dist, tg.y + Math.sin(ang) * dist, 2.5 * scale, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // Orthogonal & corner turret glyphs (Lv.3/Lv.4 mythic neon style)
  const drawTurret = (x, y, kind, color, mythic) => {
    const r = 21 * scale;
    ctx.save();
    ctx.translate(x, y);
    if (mythic) {
      ctx.strokeStyle = color + '88';
      ctx.lineWidth = 2 * scale;
      ctx.setLineDash([6 * scale, 5 * scale]);
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.32, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.shadowColor = color;
    ctx.shadowBlur = 16 * scale;
    ctx.fillStyle = '#09162B';
    ctx.strokeStyle = color;
    ctx.lineWidth = 3.8 * scale;

    if (kind === 'laser') {
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.85, r * 0.78);
      ctx.lineTo(0, r * 0.34);
      ctx.lineTo(-r * 0.85, r * 0.78);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#E0F2FE';
      ctx.beginPath();
      ctx.arc(0, 0, 4.5 * scale, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'prism') {
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.92);
      ctx.lineTo(r * 0.9, r * 0.72);
      ctx.lineTo(-r * 0.9, r * 0.72);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#FEF3C7';
      ctx.lineWidth = 2 * scale;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.42);
      ctx.lineTo(r * 0.42, r * 0.4);
      ctx.lineTo(-r * 0.42, r * 0.4);
      ctx.closePath();
      ctx.stroke();
    } else if (kind === 'arc') {
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r, 0);
      ctx.lineTo(0, r);
      ctx.lineTo(-r, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ECFDF5';
      ctx.beginPath();
      ctx.moveTo(2 * scale, -10 * scale);
      ctx.lineTo(-7 * scale, 1.5 * scale);
      ctx.lineTo(0, 1.5 * scale);
      ctx.lineTo(-3 * scale, 10 * scale);
      ctx.lineTo(7 * scale, -1.5 * scale);
      ctx.lineTo(0, -1.5 * scale);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#EDE9FE';
      ctx.beginPath();
      ctx.arc(0, 0, 7 * scale, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };

  drawTurret(cx, cy - cell, 'laser', '#38BDF8', true);
  drawTurret(cx - cell, cy, 'prism', '#F59E0B', true);
  drawTurret(cx + cell, cy, 'arc', '#34D399', true);
  drawTurret(cx, cy + cell, 'cap', '#A78BFA', false);
  drawTurret(cx + cell, cy - cell, 'laser', '#38BDF8', false);
  drawTurret(cx - cell, cy - cell, 'prism', '#F59E0B', false);
  drawTurret(cx + cell, cy + cell, 'arc', '#34D399', false);

  // Hero Center HEX-CORE
  const coreGlow = ctx.createRadialGradient(cx, cy, 6 * scale, cx, cy, 64 * scale);
  coreGlow.addColorStop(0, 'rgba(56, 189, 248, 0.82)');
  coreGlow.addColorStop(0.5, 'rgba(56, 189, 248, 0.25)');
  coreGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = coreGlow;
  ctx.beginPath();
  ctx.arc(cx, cy, 64 * scale, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.shadowColor = '#38BDF8';
  ctx.shadowBlur = 22 * scale;
  drawHexPath(ctx, cx, cy, 34 * scale, -Math.PI / 6);
  ctx.fillStyle = '#091A34';
  ctx.fill();
  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = 5.2 * scale;
  ctx.stroke();

  drawHexPath(ctx, cx, cy, 22 * scale, 0);
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 3.2 * scale;
  ctx.stroke();

  const nuc = ctx.createRadialGradient(cx, cy, 1 * scale, cx, cy, 14 * scale);
  nuc.addColorStop(0, '#FFFFFF');
  nuc.addColorStop(0.55, '#7DD3FC');
  nuc.addColorStop(1, '#0284C7');
  drawHexPath(ctx, cx, cy, 13 * scale, -Math.PI / 6);
  ctx.fillStyle = nuc;
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

function drawTitleLockup(ctx, x, y, scale, align = 'left', mode = 'steam') {
  ctx.save();
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';

  if (mode === 'wechat') {
    // Bold Chinese Title for WeChat 5:4 Share Cover
    ctx.shadowColor = 'rgba(56, 189, 248, 0.68)';
    ctx.shadowBlur = 22 * scale;
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 ' + Math.round(52 * scale) + 'px ' + FONT_CN;
    ctx.fillText('九格核心过载', x, y);

    // Vibrant pill subtitle
    ctx.shadowBlur = 0;
    const pillW = 286 * scale;
    const pillH = 34 * scale;
    const px = x - pillW / 2;
    const py = y + 40 * scale;
    roundRect(ctx, px, py, pillW, pillH, 17 * scale);
    const pillGrad = ctx.createLinearGradient(px, py, px + pillW, py);
    pillGrad.addColorStop(0, '#0EA5E9');
    pillGrad.addColorStop(1, '#38BDF8');
    ctx.fillStyle = pillGrad;
    ctx.fill();
    ctx.fillStyle = '#061526';
    ctx.font = '800 ' + Math.round(18 * scale) + 'px ' + FONT_CN;
    ctx.fillText('合体炮台 · 连线翻倍 · 爽快守塔', x, py + pillH / 2 + 1 * scale);
    ctx.restore();
    return;
  }

  // English / Global Steam Store Lockup: HEX-CORE / OVERCLOCK
  // Subtle geometric accent bar above title
  const barW = 74 * scale;
  const barH = 5 * scale;
  const barX = align === 'center' ? x - barW / 2 : x;
  ctx.fillStyle = '#38BDF8';
  ctx.shadowColor = '#38BDF8';
  ctx.shadowBlur = 12 * scale;
  roundRect(ctx, barX, y - 62 * scale, barW, barH, 3 * scale);
  ctx.fill();
  ctx.fillStyle = '#F59E0B';
  ctx.shadowColor = '#F59E0B';
  roundRect(ctx, barX + barW + 10 * scale, y - 62 * scale, 26 * scale, barH, 3 * scale);
  ctx.fill();

  // Main title: HEX-CORE
  ctx.shadowColor = 'rgba(56, 189, 248, 0.55)';
  ctx.shadowBlur = 24 * scale;
  ctx.font = '900 ' + Math.round(68 * scale) + 'px ' + FONT_EN;
  if (mode === 'steam_transparent') {
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(6, 15, 32, 0.88)';
    ctx.lineWidth = 7 * scale;
    ctx.strokeText('HEX-CORE', x, y - 10 * scale);
  }
  const gradMain = ctx.createLinearGradient(0, y - 34 * scale, 0, y + 30 * scale);
  gradMain.addColorStop(0, '#FFFFFF');
  gradMain.addColorStop(0.65, '#E0F2FE');
  gradMain.addColorStop(1, '#7DD3FC');
  ctx.fillStyle = gradMain;
  ctx.fillText('HEX-CORE', x, y - 10 * scale);

  // Sub-title: OVERCLOCK in glowing arcade amber
  ctx.shadowColor = 'rgba(245, 158, 11, 0.65)';
  ctx.shadowBlur = 18 * scale;
  ctx.font = '900 ' + Math.round(42 * scale) + 'px ' + FONT_EN;
  if (mode === 'steam_transparent') {
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(6, 15, 32, 0.88)';
    ctx.lineWidth = 5.5 * scale;
    ctx.strokeText('OVERCLOCK', x, y + 48 * scale);
  }
  const gradSub = ctx.createLinearGradient(0, y + 32 * scale, 0, y + 72 * scale);
  gradSub.addColorStop(0, '#FEF08A');
  gradSub.addColorStop(0.55, '#F59E0B');
  gradSub.addColorStop(1, '#EA580C');
  ctx.fillStyle = gradSub;
  ctx.fillText('OVERCLOCK', x, y + 48 * scale);

  ctx.restore();
}

function drawCornerBrackets(ctx, w, h, margin, len, scale) {
  ctx.save();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
  ctx.lineWidth = 2.2 * scale;
  const pts = [
    [[margin, margin + len], [margin, margin], [margin + len, margin]],
    [[w - margin - len, margin], [w - margin, margin], [w - margin, margin + len]],
    [[margin, h - margin - len], [margin, h - margin], [margin + len, h - margin]],
    [[w - margin - len, h - margin], [w - margin, h - margin], [w - margin, h - margin - len]],
  ];
  for (const p of pts) {
    ctx.beginPath();
    ctx.moveTo(p[0][0], p[0][1]);
    ctx.lineTo(p[1][0], p[1][1]);
    ctx.lineTo(p[2][0], p[2][1]);
    ctx.stroke();
  }
  ctx.restore();
}

function renderAsset(spec) {
  const c = document.getElementById('c');
  c.width = spec.width;
  c.height = spec.height;
  c.style.width = spec.width + 'px';
  c.style.height = spec.height + 'px';
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, spec.width, spec.height);

  const { width: w, height: h, kind } = spec;

  if (kind === 'library_logo') {
    // Pure transparent PNG logo for Steam Library Hero overlay
    const s = w / 1280;
    // Left glowing mini hex emblem
    const hx = 175 * s;
    const hy = h * 0.5;
    ctx.save();
    ctx.shadowColor = '#38BDF8';
    ctx.shadowBlur = 32 * s;
    drawHexPath(ctx, hx, hy, 88 * s, -Math.PI / 6);
    ctx.fillStyle = 'rgba(9, 24, 48, 0.94)';
    ctx.fill();
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 10 * s;
    ctx.stroke();
    drawHexPath(ctx, hx, hy, 54 * s, 0);
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 6 * s;
    ctx.stroke();
    drawHexPath(ctx, hx, hy, 26 * s, -Math.PI / 6);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.restore();

    // Subtle dark readability drop shadow behind letters
    ctx.save();
    ctx.shadowColor = 'rgba(4, 10, 22, 0.92)';
    ctx.shadowBlur = 24 * s;
    drawTitleLockup(ctx, 305 * s, hy - 10 * s, 1.85 * s, 'left', 'steam_transparent');
    ctx.restore();
    return;
  }

  if (kind === 'library_hero') {
    // 3840x1240 ultra-wide ZERO TEXT background art (left-center clean for Steam Logo)
    const s = h / 620;
    drawBackdrop(ctx, w, h, w * 0.66, h * 0.5, s);
    drawBattleDiorama(ctx, w * 0.68, h * 0.5, s * 1.45, { showEnemies: true, ringCount: 4 });
    // Soft dark readability vignette on left 42% so Steam's Library Logo pops cleanly
    const fade = ctx.createLinearGradient(0, 0, w * 0.52, 0);
    fade.addColorStop(0, 'rgba(5, 9, 20, 0.78)');
    fade.addColorStop(0.65, 'rgba(5, 9, 20, 0.34)');
    fade.addColorStop(1, 'rgba(5, 9, 20, 0)');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, w, h);
    return;
  }

  if (kind === 'page_background') {
    // 1438x810 subtle atmospheric store page background (no central clutter)
    const s = w / 1438;
    drawBackdrop(ctx, w, h, w * 0.5, h * 0.18, s);
    // Faint side decorative hex rings at edges
    ctx.save();
    ctx.globalAlpha = 0.28;
    drawBattleDiorama(ctx, w * 0.08, h * 0.42, s * 0.95, { showEnemies: false, ringCount: 2 });
    drawBattleDiorama(ctx, w * 0.92, h * 0.55, s * 0.95, { showEnemies: false, ringCount: 2 });
    ctx.restore();
    // Dark center column overlay so Steam's store content column stays high-contrast
    const mid = ctx.createLinearGradient(0, 0, w, 0);
    mid.addColorStop(0, 'rgba(5, 9, 20, 0.25)');
    mid.addColorStop(0.22, 'rgba(5, 9, 20, 0.88)');
    mid.addColorStop(0.78, 'rgba(5, 9, 20, 0.88)');
    mid.addColorStop(1, 'rgba(5, 9, 20, 0.25)');
    ctx.fillStyle = mid;
    ctx.fillRect(0, 0, w, h);
    return;
  }

  if (kind === 'wechat_share') {
    // 500x400 (5:4) vibrant WeChat share cover
    const s = w / 500;
    drawBackdrop(ctx, w, h, w * 0.5, h * 0.38, s * 0.75);
    drawBattleDiorama(ctx, w * 0.5, h * 0.37, s * 0.58, { showEnemies: true, ringCount: 2 });
    // Bottom readability gradient
    const shade = ctx.createLinearGradient(0, h * 0.58, 0, h);
    shade.addColorStop(0, 'rgba(6, 12, 26, 0)');
    shade.addColorStop(0.45, 'rgba(6, 12, 26, 0.82)');
    shade.addColorStop(1, 'rgba(6, 12, 26, 0.96)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, h * 0.55, w, h * 0.45);
    drawTitleLockup(ctx, w * 0.5, h * 0.76, s * 0.96, 'center', 'wechat');
    drawCornerBrackets(ctx, w, h, 14 * s, 20 * s, s);
    return;
  }

  if (kind === 'landscape') {
    // Header (920x430), Main (1232x706), Small (462x174)
    const s = Math.min(w / 920, h / 430);
    const isSmall = w < 520;
    const isTallLandscape = w / h < 1.9;
    const dioramaX = w * (isSmall ? 0.75 : isTallLandscape ? 0.69 : 0.71);
    const dioramaY = h * 0.5;
    drawBackdrop(ctx, w, h, dioramaX, dioramaY, s);
    drawBattleDiorama(ctx, dioramaX, dioramaY, s * (isSmall ? 0.88 : isTallLandscape ? 1.04 : 0.98), {
      showEnemies: !isSmall,
      ringCount: isSmall ? 2 : 3,
    });

    // Clean left readability gradient plate
    const plate = ctx.createLinearGradient(0, 0, w * 0.62, 0);
    plate.addColorStop(0, 'rgba(5, 10, 22, 0.92)');
    plate.addColorStop(0.68, 'rgba(5, 10, 22, 0.62)');
    plate.addColorStop(1, 'rgba(5, 10, 22, 0)');
    ctx.fillStyle = plate;
    ctx.fillRect(0, 0, w, h);

    drawTitleLockup(
      ctx,
      w * (isSmall ? 0.065 : 0.055),
      h * 0.47,
      s * (isSmall ? 1.06 : isTallLandscape ? 1.02 : 1.15),
      'left',
      'steam',
    );
    drawCornerBrackets(ctx, w, h, 18 * s, 26 * s, s);
    return;
  }

  if (kind === 'portrait') {
    // Vertical Capsule (748x896) & Library Capsule (600x900)
    const s = w / 600;
    drawBackdrop(ctx, w, h, w * 0.5, h * 0.36, s);
    drawBattleDiorama(ctx, w * 0.5, h * 0.36, s * 1.12, { showEnemies: true, ringCount: 3 });

    // Lower dark gradient for bold stacked logo
    const plate = ctx.createLinearGradient(0, h * 0.56, 0, h);
    plate.addColorStop(0, 'rgba(5, 10, 22, 0)');
    plate.addColorStop(0.45, 'rgba(5, 10, 22, 0.84)');
    plate.addColorStop(1, 'rgba(5, 10, 22, 0.97)');
    ctx.fillStyle = plate;
    ctx.fillRect(0, h * 0.52, w, h * 0.48);

    drawTitleLockup(ctx, w * 0.5, h * 0.77, s * 1.24, 'center', 'steam');
    drawCornerBrackets(ctx, w, h, 24 * s, 36 * s, s);
  }
}

window.__RENDER_ASSET__ = renderAsset;
</script>
</body>
</html>`;

const SPECS = [
  { outDir: steamOutDir, name: 'header_capsule_920x430.png', width: 920, height: 430, kind: 'landscape' },
  { outDir: steamOutDir, name: 'small_capsule_462x174.png', width: 462, height: 174, kind: 'landscape' },
  { outDir: steamOutDir, name: 'main_capsule_1232x706.png', width: 1232, height: 706, kind: 'landscape' },
  { outDir: steamOutDir, name: 'vertical_capsule_748x896.png', width: 748, height: 896, kind: 'portrait' },
  { outDir: steamOutDir, name: 'library_capsule_600x900.png', width: 600, height: 900, kind: 'portrait' },
  { outDir: steamOutDir, name: 'library_hero_3840x1240.png', width: 3840, height: 1240, kind: 'library_hero' },
  { outDir: steamOutDir, name: 'library_logo_1280x720.png', width: 1280, height: 720, kind: 'library_logo', transparent: true },
  { outDir: steamOutDir, name: 'page_background_1438x810.png', width: 1438, height: 810, kind: 'page_background' },
  { outDir: wechatOutDir, name: 'share_cover_500x400.png', width: 500, height: 400, kind: 'wechat_share' },
];

fs.mkdirSync(steamOutDir, { recursive: true });
fs.mkdirSync(wechatOutDir, { recursive: true });

const executablePath = resolveChromiumExecutable();
const browser = await chromium.launch({
  headless: true,
  ...(executablePath ? { executablePath } : {}),
});

try {
  for (const spec of SPECS) {
    const context = await browser.newContext({
      viewport: { width: spec.width, height: spec.height },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    await page.setContent(RENDER_HTML);
    await page.evaluate((s) => window.__RENDER_ASSET__(s), spec);
    const outPath = path.join(spec.outDir, spec.name);
    await page.screenshot({ path: outPath, omitBackground: Boolean(spec.transparent) });
    const bytes = fs.statSync(outPath).size;
    console.log(`[capsules] generated ${spec.name} (${spec.width}x${spec.height}, ${(bytes / 1024).toFixed(2)} kB)`);
    await context.close();
  }
} finally {
  await browser.close();
}
