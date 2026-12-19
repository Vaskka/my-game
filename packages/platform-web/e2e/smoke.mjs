import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const pkgDir = path.resolve(currentDir, '..');
const distDir = path.join(pkgDir, 'dist');
const artifactsDir = path.join(pkgDir, 'artifacts');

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
          path.join(
            cacheDir,
            entry,
            'chrome-mac-arm64',
            'Google Chrome for Testing.app',
            'Contents',
            'MacOS',
            'Google Chrome for Testing',
          ),
          path.join(
            cacheDir,
            entry,
            'chrome-mac-x64',
            'Google Chrome for Testing.app',
            'Contents',
            'MacOS',
            'Google Chrome for Testing',
          ),
          path.join(cacheDir, entry, 'chrome-linux', 'chrome'),
        ];
        const hit = candidates.find((p) => fs.existsSync(p));
        if (hit) return hit;
      }
    }
  }

  const systemChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  if (fs.existsSync(systemChrome)) {
    return systemChrome;
  }
  return undefined;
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
      const address = server.address();
      if (!address || typeof address === 'string') {
        reject(new Error('Failed to bind local preview server'));
        return;
      }
      resolve({ server, url: `http://127.0.0.1:${address.port}` });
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

async function runPlaythrough(browser, url, opts) {
  const context = await browser.newContext({
    viewport: { width: opts.width, height: opts.height },
    deviceScaleFactor: opts.dpr,
  });
  const page = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(String(err)));

  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(200);

  // 1. Audit Pure Canvas 2D red line
  const domAudit = await page.evaluate(() => {
    const children = Array.from(document.body.children).map((el) => el.tagName.toLowerCase());
    return children.filter((tag) => tag !== 'canvas' && tag !== 'script');
  });
  if (domAudit.length > 0) {
    throw new Error(`Forbidden DOM UI elements found: ${domAudit.join(', ')}`);
  }

  fs.mkdirSync(artifactsDir, { recursive: true });
  const screenshots = {};

  // 2. Title screen -> Verify Meta Hub modals (Tech Tree + Codex) on desktop, then click Start
  let snap = await page.evaluate(() => window.__GAME_DEBUG__?.getSnapshot());
  if (!snap || snap.phase !== 'title') {
    throw new Error(`Expected title phase, got: ${JSON.stringify(snap)}`);
  }
  if (opts.captureAll) {
    screenshots.title = path.join(artifactsDir, `phase3-${opts.name}-title.png`);
    await page.screenshot({ path: screenshots.title });

    if (opts.name === 'desktop') {
      const techBtn = centerOf(snap.buttons.titleTech);
      await page.mouse.click(techBtn.x, techBtn.y);
      await page.waitForTimeout(120);
      snap = await page.evaluate(() => window.__GAME_DEBUG__?.getSnapshot());
      if (snap.metaModal !== 'tech') throw new Error(`Expected tech modal, got ${snap.metaModal}`);
      screenshots.tech = path.join(artifactsDir, `phase3-${opts.name}-tech.png`);
      await page.screenshot({ path: screenshots.tech });
      await page.keyboard.press('Escape');
      await page.waitForTimeout(100);

      const codexBtn = centerOf(snap.buttons.titleCodex);
      await page.mouse.click(codexBtn.x, codexBtn.y);
      await page.waitForTimeout(120);
      snap = await page.evaluate(() => window.__GAME_DEBUG__?.getSnapshot());
      if (snap.metaModal !== 'codex') throw new Error(`Expected codex modal, got ${snap.metaModal}`);
      screenshots.codex = path.join(artifactsDir, `phase3-${opts.name}-codex.png`);
      await page.screenshot({ path: screenshots.codex });
      await page.keyboard.press('Escape');
      await page.waitForTimeout(100);

      const achBtn = centerOf(snap.buttons.titleAch);
      await page.mouse.click(achBtn.x, achBtn.y);
      await page.waitForTimeout(120);
      snap = await page.evaluate(() => window.__GAME_DEBUG__?.getSnapshot());
      if (snap.metaModal !== 'achievements') throw new Error(`Expected achievements modal, got ${snap.metaModal}`);
      screenshots.achievements = path.join(artifactsDir, `phase3-${opts.name}-ach.png`);
      await page.screenshot({ path: screenshots.achievements });
      await page.keyboard.press('Escape');
      await page.waitForTimeout(100);
    } else if (opts.name === 'mobile') {
      const techBtn = centerOf(snap.buttons.titleTech);
      await page.mouse.click(techBtn.x, techBtn.y);
      await page.waitForTimeout(120);
      snap = await page.evaluate(() => window.__GAME_DEBUG__?.getSnapshot());
      if (snap.metaModal !== 'tech') throw new Error(`Expected mobile tech modal, got ${snap.metaModal}`);
      screenshots.tech = path.join(artifactsDir, `phase3-${opts.name}-tech.png`);
      await page.screenshot({ path: screenshots.tech });
      await page.keyboard.press('Escape');
      await page.waitForTimeout(100);
    }
  }

  const startBtn = centerOf(snap.buttons.titleStart);
  await page.mouse.click(startBtn.x, startBtn.y);
  await page.waitForTimeout(160);

  // 3. Prep Phase: Capture Step 1 guided onboarding (animated merge arrow + clean 3x3 board!)
  snap = await page.evaluate(() => window.__GAME_DEBUG__?.getSnapshot());
  if (snap.phase !== 'prep') throw new Error(`Expected prep phase, got ${snap.phase}`);

  if (opts.captureAll) {
    screenshots.guide1 = path.join(artifactsDir, `phase2-${opts.name}-guide1.png`);
    await page.screenshot({ path: screenshots.guide1 });
  }

  const initialDps = snap.estimatedDps;
  // Step 1: Click Shop card 0 (Laser) and click cell (2,1) for direct Lv.2 merge!
  const laserCard = centerOf(snap.buttons.shopCards[0]);
  await page.mouse.click(laserCard.x, laserCard.y);
  await page.waitForTimeout(80);
  const c21 = cellCenter(snap, 2, 1);
  await page.mouse.click(c21.x, c21.y);
  await page.waitForTimeout(140);

  // Step 2: Click Shop card 1 (Prism), capture screenshot while Prism is actively selected (checks no '放这里!'/'连线位' overlap!), then place at (1,1)!
  const prismCard = centerOf(snap.buttons.shopCards[1]);
  await page.mouse.click(prismCard.x, prismCard.y);
  await page.waitForTimeout(100);

  if (opts.captureAll) {
    screenshots.guide2 = path.join(artifactsDir, `phase2-${opts.name}-guide2.png`);
    await page.screenshot({ path: screenshots.guide2 });
  }

  const c11 = cellCenter(snap, 1, 1);
  await page.mouse.click(c11.x, c11.y);
  await page.waitForTimeout(140);

  snap = await page.evaluate(() => window.__GAME_DEBUG__?.getSnapshot());
  if (snap.estimatedDps <= initialDps * 3) {
    throw new Error(`Expected huge synergy + merge DPS jump: ${initialDps} -> ${snap.estimatedDps}`);
  }

  screenshots.prep = path.join(artifactsDir, `phase2-${opts.name}-prep.png`);
  await page.screenshot({ path: screenshots.prep });

  // 4. Toggle 2x speed and launch Wave 1!
  const speedCenter = centerOf(snap.buttons.speed);
  await page.mouse.click(speedCenter.x, speedCenter.y);
  await page.waitForTimeout(60);

  const waveCenter = centerOf(snap.buttons.startWave);
  await page.mouse.click(waveCenter.x, waveCenter.y);
  await page.waitForTimeout(1800);

  // Capture mid-combat action screenshot
  snap = await page.evaluate(() => window.__GAME_DEBUG__?.getSnapshot());
  screenshots.combat = path.join(artifactsDir, `phase2-${opts.name}-combat.png`);
  await page.screenshot({ path: screenshots.combat });

  // Wait for Wave 1 to clear into Protocol Draft!
  const deadline = Date.now() + 18000;
  while (Date.now() < deadline) {
    snap = await page.evaluate(() => window.__GAME_DEBUG__?.getSnapshot());
    if (snap.phase === 'draft') break;
    await page.waitForTimeout(250);
  }

  if (snap.phase !== 'draft') {
    throw new Error(`Wave 1 did not clear into draft phase in time: phase=${snap.phase}, enemies=${snap.enemiesAlive}`);
  }

  if (opts.captureAll) {
    screenshots.draft = path.join(artifactsDir, `phase2-${opts.name}-draft.png`);
    await page.screenshot({ path: screenshots.draft });
  }

  // Pick first Protocol card -> advance to Wave 2 Prep!
  const protoCard0 = centerOf(snap.buttons.draftCards[0]);
  await page.mouse.click(protoCard0.x, protoCard0.y);
  await page.waitForTimeout(180);

  snap = await page.evaluate(() => window.__GAME_DEBUG__?.getSnapshot());
  if (snap.phase !== 'prep' || snap.wave !== 2 || snap.protocolsCount < 1) {
    throw new Error(`Expected Wave 2 prep after picking protocol: ${JSON.stringify(snap)}`);
  }

  // Capture Wave 2 prep (verifies left-side top bar buttons, big icons, and "锁" shop lock pills)
  screenshots.wave2Prep = path.join(artifactsDir, `phase5-${opts.name}-wave2-prep.png`);
  await page.screenshot({ path: screenshots.wave2Prep });

  // Verify Restart confirmation modal pauses safely and Cancel keeps Wave 2 intact
  const restartCenter = centerOf(snap.buttons.restartBtn);
  await page.mouse.click(restartCenter.x, restartCenter.y);
  await page.waitForTimeout(160);
  snap = await page.evaluate(() => window.__GAME_DEBUG__?.getSnapshot());
  if (!snap.restartConfirmOpen || snap.wave !== 2) {
    throw new Error(`Expected restart confirmation modal to open without resetting wave 2: ${JSON.stringify(snap)}`);
  }
  screenshots.restartConfirm = path.join(artifactsDir, `phase5-${opts.name}-restart-confirm.png`);
  await page.screenshot({ path: screenshots.restartConfirm });

  const cancelCenter = centerOf(snap.buttons.restartConfirmCancel);
  await page.mouse.click(cancelCenter.x, cancelCenter.y);
  await page.waitForTimeout(120);
  snap = await page.evaluate(() => window.__GAME_DEBUG__?.getSnapshot());
  if (snap.restartConfirmOpen || snap.wave !== 2) {
    throw new Error(`Expected Cancel to dismiss modal and keep wave 2 intact: ${JSON.stringify(snap)}`);
  }

  if (consoleErrors.length > 0 || pageErrors.length > 0) {
    throw new Error(`Browser errors: console=${JSON.stringify(consoleErrors)} page=${JSON.stringify(pageErrors)}`);
  }

  await context.close();
  return {
    name: opts.name,
    viewport: `${opts.width}x${opts.height}@${opts.dpr}x`,
    layoutMode: snap.layoutMode,
    waveReached: snap.wave,
    score: snap.score,
    kills: snap.totalKills,
    estimatedDps: snap.estimatedDps,
    protocolsCount: snap.protocolsCount,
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

    const desktop = await runPlaythrough(browser, url, {
      name: 'desktop',
      width: 1280,
      height: 720,
      dpr: 1,
      captureAll: true,
    });
    const mobile = await runPlaythrough(browser, url, {
      name: 'mobile',
      width: 390,
      height: 844,
      dpr: 2,
      captureAll: true,
    });

    console.log(JSON.stringify({ status: 'ok', checks: [desktop, mobile] }, null, 2));
  } finally {
    if (browser) await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
