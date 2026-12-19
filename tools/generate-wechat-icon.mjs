#!/usr/bin/env node
/**
 * Procedurally renders the official HEX-CORE: OVERCLOCK WeChat Mini-Game avatar (144x144)
 * and HD master icon (512x512) using pure Canvas 2D geometric vectors (0 AI assets).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const outDir = path.join(repoRoot, 'docs/06_STORE_MARKETING/wechat_launch');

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
  return undefined;
}

const RENDER_HTML = `<!doctype html>
<html>
<head><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:#080D1A;overflow:hidden;}</style></head>
<body>
<canvas id="c"></canvas>
<script>
function drawIcon(size) {
  const c = document.getElementById('c');
  c.width = size;
  c.height = size;
  c.style.width = size + 'px';
  c.style.height = size + 'px';
  const ctx = c.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;
  const s = size / 512;

  // 1. Deep dark industrial silicon background with radial cyan core bloom
  const bgGrad = ctx.createRadialGradient(cx, cy, 18 * s, cx, cy, 320 * s);
  bgGrad.addColorStop(0, '#13284A');
  bgGrad.addColorStop(0.48, '#0B1528');
  bgGrad.addColorStop(1, '#060A14');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, size, size);

  // 2. Subtle 3x3 tactile silicon matrix grid behind emblem
  const gridSpan = 278 * s;
  const cell = gridSpan / 3;
  const g0x = cx - gridSpan / 2;
  const g0y = cy - gridSpan / 2;

  const roundRect = (x, y, w, h, r) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  };

  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const pad = 7 * s;
      const rx = g0x + col * cell + pad;
      const ry = g0y + row * cell + pad;
      const rw = cell - pad * 2;
      const isCenter = row === 1 && col === 1;
      const isOrtho = (row === 1) !== (col === 1);
      roundRect(rx, ry, rw, rw, 14 * s);
      ctx.fillStyle = isCenter
        ? 'rgba(56, 189, 248, 0.16)'
        : isOrtho
          ? 'rgba(22, 39, 68, 0.82)'
          : 'rgba(13, 22, 40, 0.68)';
      ctx.fill();
      ctx.strokeStyle = isCenter
        ? 'rgba(56, 189, 248, 0.62)'
        : isOrtho
          ? 'rgba(56, 189, 248, 0.34)'
          : 'rgba(42, 59, 92, 0.42)';
      ctx.lineWidth = (isCenter ? 3.2 : 2) * s;
      ctx.stroke();
    }
  }

  // 3. Outer circular precision overclock ring (framed cleanly inside WeChat circle mask!)
  ctx.save();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.24)';
  ctx.lineWidth = 5 * s;
  ctx.beginPath();
  ctx.arc(cx, cy, 206 * s, 0, Math.PI * 2);
  ctx.stroke();

  // Segmented bright neon overclock arcs
  const arcSegments = [
    { start: -Math.PI * 0.72, end: -Math.PI * 0.28, color: '#38BDF8' },
    { start: Math.PI * 0.28, end: Math.PI * 0.72, color: '#38BDF8' },
    { start: -Math.PI * 0.18, end: Math.PI * 0.18, color: '#F59E0B' },
    { start: Math.PI * 0.82, end: Math.PI * 1.18, color: '#F59E0B' },
  ];
  for (const seg of arcSegments) {
    ctx.save();
    ctx.shadowColor = seg.color;
    ctx.shadowBlur = 16 * s;
    ctx.strokeStyle = seg.color;
    ctx.lineWidth = 7.5 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy, 198 * s, seg.start, seg.end);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // 4. Four high-voltage synergy circuit traces from Center Core to orthogonal module tiles
  const nodeDist = cell;
  const traces = [
    { dx: 0, dy: -nodeDist, color: '#38BDF8' }, // Top: Laser
    { dx: -nodeDist, dy: 0, color: '#F59E0B' }, // Left: Prism
    { dx: nodeDist, dy: 0, color: '#34D399' },  // Right: Arc
    { dx: 0, dy: nodeDist, color: '#A78BFA' },  // Bottom: Capacitor/Overclock
  ];

  for (const tr of traces) {
    ctx.save();
    ctx.shadowColor = tr.color;
    ctx.shadowBlur = 18 * s;
    ctx.strokeStyle = tr.color;
    ctx.lineWidth = 9 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + tr.dx, cy + tr.dy);
    ctx.stroke();

    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.8 * s;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + tr.dx, cy + tr.dy);
    ctx.stroke();
    ctx.restore();
  }

  // 5. Draw 4 iconic orthogonal module glyphs on the 3x3 cross
  // Top: Neon Cyan Laser Chevron
  {
    const x = cx, y = cy - nodeDist, r = 30 * s;
    ctx.save();
    ctx.translate(x, y);
    ctx.shadowColor = '#38BDF8';
    ctx.shadowBlur = 18 * s;
    ctx.fillStyle = '#081529';
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 5.5 * s;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(r * 0.85, r * 0.8);
    ctx.lineTo(0, r * 0.35);
    ctx.lineTo(-r * 0.85, r * 0.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#E0F2FE';
    ctx.beginPath();
    ctx.arc(0, -r * 0.05, 6 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Left: Amber Refraction Prism Triangle
  {
    const x = cx - nodeDist, y = cy, r = 29 * s;
    ctx.save();
    ctx.translate(x, y);
    ctx.shadowColor = '#F59E0B';
    ctx.shadowBlur = 18 * s;
    ctx.fillStyle = '#241706';
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 5.5 * s;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.92);
    ctx.lineTo(r * 0.92, r * 0.72);
    ctx.lineTo(-r * 0.92, r * 0.72);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#FEF3C7';
    ctx.lineWidth = 2.6 * s;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.42);
    ctx.lineTo(r * 0.44, r * 0.42);
    ctx.lineTo(-r * 0.44, r * 0.42);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  // Right: Emerald Arc Lightning Diamond
  {
    const x = cx + nodeDist, y = cy, r = 29 * s;
    ctx.save();
    ctx.translate(x, y);
    ctx.shadowColor = '#34D399';
    ctx.shadowBlur = 18 * s;
    ctx.fillStyle = '#06241B';
    ctx.strokeStyle = '#34D399';
    ctx.lineWidth = 5.5 * s;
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
    ctx.moveTo(3 * s, -14 * s);
    ctx.lineTo(-9 * s, 2 * s);
    ctx.lineTo(0, 2 * s);
    ctx.lineTo(-4 * s, 14 * s);
    ctx.lineTo(9 * s, -2 * s);
    ctx.lineTo(0, -2 * s);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Bottom: Violet Capacitor Ring Node
  {
    const x = cx, y = cy + nodeDist, r = 27 * s;
    ctx.save();
    ctx.translate(x, y);
    ctx.shadowColor = '#A78BFA';
    ctx.shadowBlur = 18 * s;
    ctx.fillStyle = '#181030';
    ctx.strokeStyle = '#A78BFA';
    ctx.lineWidth = 5.5 * s;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#EDE9FE';
    ctx.beginPath();
    ctx.arc(0, 0, 9.5 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 6. Hero Center HEX-CORE (Double luminous hexagon + bright cyan/white energy crystal)
  {
    const drawHex = (radius, rot) => {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = rot + (i * Math.PI) / 3;
        const px = cx + Math.cos(a) * radius;
        const py = cy + Math.sin(a) * radius;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    };

    // Outer ambient bloom
    const coreGlow = ctx.createRadialGradient(cx, cy, 8 * s, cx, cy, 82 * s);
    coreGlow.addColorStop(0, 'rgba(56, 189, 248, 0.72)');
    coreGlow.addColorStop(0.55, 'rgba(56, 189, 248, 0.22)');
    coreGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = coreGlow;
    ctx.beginPath();
    ctx.arc(cx, cy, 82 * s, 0, Math.PI * 2);
    ctx.fill();

    // Outer solid dark-core hex plate with thick neon border
    ctx.save();
    ctx.shadowColor = '#38BDF8';
    ctx.shadowBlur = 24 * s;
    drawHex(58 * s, -Math.PI / 6);
    ctx.fillStyle = '#09182E';
    ctx.fill();
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 7.5 * s;
    ctx.stroke();

    // Inner counter-rotated amber overdrive hex
    drawHex(38 * s, 0);
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 4.5 * s;
    ctx.stroke();

    // Brilliant central white-cyan nucleus
    const nuc = ctx.createRadialGradient(cx, cy, 2 * s, cx, cy, 22 * s);
    nuc.addColorStop(0, '#FFFFFF');
    nuc.addColorStop(0.55, '#7DD3FC');
    nuc.addColorStop(1, '#0284C7');
    drawHex(22 * s, -Math.PI / 6);
    ctx.fillStyle = nuc;
    ctx.fill();
    ctx.restore();
  }
}
window.__DRAW_ICON__ = drawIcon;
</script>
</body>
</html>`;

fs.mkdirSync(outDir, { recursive: true });
const executablePath = resolveChromiumExecutable();
const browser = await chromium.launch({
  headless: true,
  ...(executablePath ? { executablePath } : {}),
});

try {
  for (const spec of [
    { size: 144, name: 'avatar_144x144.png' },
    { size: 512, name: 'icon_512x512.png' },
  ]) {
    const context = await browser.newContext({
      viewport: { width: spec.size, height: spec.size },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    await page.setContent(RENDER_HTML);
    await page.evaluate((sz) => window.__DRAW_ICON__(sz), spec.size);
    const outPath = path.join(outDir, spec.name);
    await page.screenshot({ path: outPath });
    const bytes = fs.statSync(outPath).size;
    console.log(`[icon] generated ${spec.name} (${spec.size}x${spec.size}, ${(bytes / 1024).toFixed(2)} kB)`);
    await context.close();
  }
} finally {
  await browser.close();
}
