import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const pkgDir = path.resolve(currentDir, '..');
const distDir = path.join(pkgDir, 'dist');
const artifactsDir = path.join(pkgDir, 'artifacts', 'phase4');

function resolveChromiumExecutable() {
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
    return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  }
  try {
    const defaultPath = chromium.executablePath();
    if (defaultPath && fs.existsSync(defaultPath)) {
      return undefined;
    }
  } catch {
    // Fall through to cache lookup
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
        const candidates = [
          path.join(cacheDir, entry, 'chrome-headless-shell-mac-arm64', 'chrome-headless-shell'),
          path.join(cacheDir, entry, 'chrome-headless-shell-mac-x64', 'chrome-headless-shell'),
          path.join(cacheDir, entry, 'chrome-linux', 'headless_shell'),
        ];
        const hit = candidates.find((p) => fs.existsSync(p));
        if (hit) return hit;
      }
      if (entry.startsWith('chromium-')) {
        const candidates = [
          path.join(cacheDir, entry, 'chrome-mac-arm64', 'Google Chrome for Testing.app', 'Contents', 'MacOS', 'Google Chrome for Testing'),
          path.join(cacheDir, entry, 'chrome-mac-x64', 'Google Chrome for Testing.app', 'Contents', 'MacOS', 'Google Chrome for Testing'),
          path.join(cacheDir, entry, 'chrome-linux', 'chrome'),
        ];
        const hit = candidates.find((p) => fs.existsSync(p));
        if (hit) return hit;
      }
    }
  }
  const systemChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  return fs.existsSync(systemChrome) ? systemChrome : undefined;
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      const safeRel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      const fullPath = path.resolve(rootDir, safeRel);
      if (!fullPath.startsWith(rootDir) || !fs.existsSync(fullPath)) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }
      const ext = path.extname(fullPath);
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(fullPath).pipe(res);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        reject(new Error('Failed to bind local preview server'));
        return;
      }
      resolve({ server, url: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function centerOf(rect) {
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
}

function cellCenter(snap, col, row) {
  return {
    x: snap.matrixRect.x + (col + 0.5) * snap.cellSize,
    y: snap.matrixRect.y + (row + 0.5) * snap.cellSize,
  };
}

// All 4 Mandatory Benchmark Resolutions from AGENT_BLUEPRINT.md Phase 4
const BENCHMARK_VIEWPORTS = [
  { name: 'mobile-390x844', width: 390, height: 844, dpr: 2 },
  { name: 'mobile-360x640', width: 360, height: 640, dpr: 2 },
  { name: 'pc-1920x1080', width: 1920, height: 1080, dpr: 1 },
  { name: 'deck-1280x800', width: 1280, height: 800, dpr: 1 },
];

async function auditViewport(browser, url, vp) {
  const context = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: vp.dpr,
  });
  const page = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(String(err)));

  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(240);

  // Enforce Pure Canvas 2D red line
  const domAudit = await page.evaluate(() =>
    Array.from(document.body.children)
      .map((el) => el.tagName.toLowerCase())
      .filter((tag) => tag !== 'canvas' && tag !== 'script'),
  );
  if (domAudit.length > 0) {
    throw new Error(`[${vp.name}] Forbidden DOM UI elements: ${domAudit.join(', ')}`);
  }

  fs.mkdirSync(artifactsDir, { recursive: true });
  const shot = async (tag) => {
    const file = path.join(artifactsDir, `${vp.name}-${tag}.png`);
    await page.screenshot({ path: file });
    return file;
  };

  const screenshots = {};
  let snap = await page.evaluate(() => window.__GAME_DEBUG__?.getSnapshot());
  if (!snap || snap.phase !== 'title') {
    throw new Error(`[${vp.name}] Expected title phase, got ${snap?.phase}`);
  }

  // 1. Title Hub
  screenshots.title = await shot('title');

  // 2. Settings Modal (Audio + BGM + Shake)
  const setPos = centerOf(snap.buttons.titleSettings);
  await page.mouse.click(setPos.x, setPos.y);
  await page.waitForTimeout(280);
  snap = await page.evaluate(() => window.__GAME_DEBUG__?.getSnapshot());
  if (snap.metaModal !== 'settings') {
    throw new Error(`[${vp.name}] Expected settings modal, got ${snap.metaModal}`);
  }
  screenshots.settings = await shot('settings');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(100);

  // 3. Tech Tree Modal
  const techPos = centerOf(snap.buttons.titleTech);
  await page.mouse.click(techPos.x, techPos.y);
  await page.waitForTimeout(280);
  snap = await page.evaluate(() => window.__GAME_DEBUG__?.getSnapshot());
  if (snap.metaModal !== 'tech') {
    throw new Error(`[${vp.name}] Expected tech modal, got ${snap.metaModal}`);
  }
  screenshots.tech = await shot('tech');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(100);

  // 4. Codex Modal
  const codexPos = centerOf(snap.buttons.titleCodex);
  await page.mouse.click(codexPos.x, codexPos.y);
  await page.waitForTimeout(280);
  snap = await page.evaluate(() => window.__GAME_DEBUG__?.getSnapshot());
  if (snap.metaModal !== 'codex') {
    throw new Error(`[${vp.name}] Expected codex modal, got ${snap.metaModal}`);
  }
  screenshots.codex = await shot('codex');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(100);

  // 5. Start Run -> Onboarding Step 1 -> Step 2 (Prism selected) -> Prep Synergy Board
  const startPos = centerOf(snap.buttons.titleStart);
  await page.mouse.click(startPos.x, startPos.y);
  await page.waitForTimeout(180);
  snap = await page.evaluate(() => window.__GAME_DEBUG__?.getSnapshot());
  screenshots.guide1 = await shot('guide1');

  const card0 = centerOf(snap.buttons.shopCards[0]);
  await page.mouse.click(card0.x, card0.y);
  await page.waitForTimeout(80);
  const c21 = cellCenter(snap, 2, 1);
  await page.mouse.click(c21.x, c21.y);
  await page.waitForTimeout(140);

  const card1 = centerOf(snap.buttons.shopCards[1]);
  await page.mouse.click(card1.x, card1.y);
  await page.waitForTimeout(100);
  screenshots.guide2 = await shot('guide2');

  const c11 = cellCenter(snap, 1, 1);
  await page.mouse.click(c11.x, c11.y);
  await page.waitForTimeout(140);
  screenshots.prep = await shot('prep');

  // 6. Combat Peak (2x speed)
  const spdPos = centerOf(snap.buttons.speed);
  await page.mouse.click(spdPos.x, spdPos.y);
  await page.waitForTimeout(60);
  const wavePos = centerOf(snap.buttons.startWave);
  await page.mouse.click(wavePos.x, wavePos.y);
  await page.waitForTimeout(1700);
  screenshots.combat = await shot('combat');

  // 7. Wait for Draft Modal
  const deadline = Date.now() + 18000;
  while (Date.now() < deadline) {
    snap = await page.evaluate(() => window.__GAME_DEBUG__?.getSnapshot());
    if (snap.phase === 'draft') break;
    await page.waitForTimeout(220);
  }
  if (snap.phase !== 'draft') {
    throw new Error(`[${vp.name}] Did not reach draft phase: phase=${snap.phase}`);
  }
  await page.waitForTimeout(340);
  screenshots.draft = await shot('draft');

  // 8. End-of-Run Ceremony + MVP Damage Breakdown Chart
  await page.evaluate(() => window.__GAME_DEBUG__?.previewEndScreen(true));
  await page.waitForTimeout(120);
  screenshots.end = await shot('end');

  if (consoleErrors.length > 0 || pageErrors.length > 0) {
    throw new Error(`[${vp.name}] Browser errors: console=${JSON.stringify(consoleErrors)} page=${JSON.stringify(pageErrors)}`);
  }

  await context.close();
  return {
    name: vp.name,
    viewport: `${vp.width}x${vp.height}@${vp.dpr}x`,
    layoutMode: snap.layoutMode,
    screenshotsCount: Object.keys(screenshots).length,
    screenshots,
  };
}

async function main() {
  if (!fs.existsSync(path.join(distDir, 'index.html'))) {
    throw new Error(`Missing production build at ${distDir}. Run "npm run build:web" first.`);
  }
  const { server, url } = await startStaticServer(distDir);
  let browser;
  try {
    const executablePath = resolveChromiumExecutable();
    browser = await chromium.launch({
      headless: true,
      ...(executablePath ? { executablePath } : {}),
    });
    const results = [];
    for (const vp of BENCHMARK_VIEWPORTS) {
      results.push(await auditViewport(browser, url, vp));
    }
    console.log(JSON.stringify({ status: 'ok', viewports: results }, null, 2));
  } finally {
    if (browser) await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
