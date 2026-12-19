import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const pkgDir = path.resolve(currentDir, '..');
const repoRoot = path.resolve(pkgDir, '../..');
const webDistDir = path.join(pkgDir, 'dist');
const steamDemoDistDir = path.join(repoRoot, 'packages/platform-steam/dist-demo');
const steamFullDistDir = path.join(repoRoot, 'packages/platform-steam/dist-full');
const artifactsDir = path.join(pkgDir, 'artifacts', 'phase5-i18n');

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
    // Fall through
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
        reject(new Error('Failed to bind server'));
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

async function clickRect(page, rect) {
  const c = centerOf(rect);
  await page.mouse.click(c.x, c.y);
}

async function runAudit() {
  for (const d of [webDistDir, steamDemoDistDir, steamFullDistDir]) {
    if (!fs.existsSync(d)) {
      throw new Error(`Missing build directory ${d}. Build web, steam:full, and steam:demo first.`);
    }
  }
  fs.mkdirSync(artifactsDir, { recursive: true });

  const webSrv = await startStaticServer(webDistDir);
  const demoSrv = await startStaticServer(steamDemoDistDir);
  const fullSrv = await startStaticServer(steamFullDistDir);
  const executablePath = resolveChromiumExecutable();
  const browser = await chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
  });

  const locales = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko'];
  const summary = [];

  try {
    // =========================================================================
    // PART A: 5-Language UI & Overflow Audit on Desktop (1280x800) & Mobile (390x844)
    // =========================================================================
    for (const locale of locales) {
      for (const vp of [
        { tag: 'desk1280', width: 1280, height: 800 },
        { tag: 'mob390', width: 390, height: 844 },
      ]) {
        const context = await browser.newContext({
          viewport: { width: vp.width, height: vp.height },
          deviceScaleFactor: 1,
        });
        const page = await context.newPage();
        const errors = [];
        page.on('console', (msg) => {
          if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
        });
        page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));

        await page.goto(webSrv.url, { waitUntil: 'networkidle' });
        await page.waitForTimeout(250);
        await page.evaluate((loc) => window.__GAME_DEBUG__.setLocale(loc), locale);
        await page.waitForTimeout(160);

        const titleSnap = await page.evaluate(() => window.__GAME_DEBUG__.getSnapshot());
        if (titleSnap.locale !== locale) {
          throw new Error(`Expected locale ${locale}, got ${titleSnap.locale}`);
        }
        await page.screenshot({ path: path.join(artifactsDir, `${locale}_${vp.tag}_01_title.png`) });

        // Open Settings modal on desktop to verify 5-language selector row
        if (vp.tag === 'desk1280') {
          await clickRect(page, titleSnap.buttons.titleSettings);
          await page.waitForTimeout(260);
          await page.screenshot({ path: path.join(artifactsDir, `${locale}_${vp.tag}_02_settings.png`) });
          await page.keyboard.press('Escape');
          await page.waitForTimeout(140);
        }

        // Start Run -> Prep Onboarding Step 1 -> Merge Laser -> Place Prism -> Start Wave -> Draft!
        await clickRect(page, titleSnap.buttons.titleStart);
        await page.waitForTimeout(200);
        await page.screenshot({ path: path.join(artifactsDir, `${locale}_${vp.tag}_03_prep.png`) });

        let snap = await page.evaluate(() => window.__GAME_DEBUG__.getSnapshot());
        // Merge shop[0] Laser onto board (2,1)
        await clickRect(page, snap.buttons.shopCards[0]);
        await page.waitForTimeout(80);
        const laserCell = cellCenter(snap, 2, 1);
        await page.mouse.click(laserCell.x, laserCell.y);
        await page.waitForTimeout(100);
        // Place shop[1] Prism onto board (1,1)
        await clickRect(page, snap.buttons.shopCards[1]);
        await page.waitForTimeout(80);
        const prismCell = cellCenter(snap, 1, 1);
        await page.mouse.click(prismCell.x, prismCell.y);
        await page.waitForTimeout(100);

        // Speed 2x & launch Wave 1 to reach Draft overlay
        await clickRect(page, snap.buttons.speed);
        await page.waitForTimeout(60);
        await clickRect(page, snap.buttons.startWave);

        for (let i = 0; i < 45; i += 1) {
          await page.waitForTimeout(350);
          snap = await page.evaluate(() => window.__GAME_DEBUG__.getSnapshot());
          if (snap.phase === 'draft') break;
        }
        if (snap.phase !== 'draft') {
          throw new Error(`[${locale}/${vp.tag}] Failed to reach draft phase (stuck in ${snap.phase})`);
        }
        await page.waitForTimeout(340);
        await page.screenshot({ path: path.join(artifactsDir, `${locale}_${vp.tag}_04_draft.png`) });

        if (errors.length > 0) {
          throw new Error(`[${locale}/${vp.tag}] Runtime errors: ${errors.join('; ')}`);
        }
        summary.push(`${locale}/${vp.tag}: OK (0 errors)`);
        await context.close();
      }
    }

    // =========================================================================
    // PART B: Steam Free Demo (dist-demo) E2E Verification + Wishlist CTA
    // =========================================================================
    {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
      const page = await context.newPage();
      const errors = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
      });
      page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));

      await page.goto(demoSrv.url, { waitUntil: 'networkidle' });
      await page.waitForTimeout(250);

      let snap = await page.evaluate(() => window.__GAME_DEBUG__.getSnapshot());
      if (snap.edition !== 'steam_demo' || snap.isAdEnabled !== false || snap.difficulty !== 0) {
        throw new Error(`Steam Demo snapshot invalid: ${JSON.stringify({ edition: snap.edition, isAdEnabled: snap.isAdEnabled, difficulty: snap.difficulty })}`);
      }
      await page.screenshot({ path: path.join(artifactsDir, 'steam_demo_01_title_zh.png') });

      // Switch Demo to English & capture Title + Codex (Demo Locked badge)
      await page.evaluate(() => window.__GAME_DEBUG__.setLocale('en'));
      await page.waitForTimeout(160);
      await page.screenshot({ path: path.join(artifactsDir, 'steam_demo_01_title_en.png') });

      await clickRect(page, snap.buttons.titleCodex);
      await page.waitForTimeout(280);
      await page.screenshot({ path: path.join(artifactsDir, 'steam_demo_02_codex_en.png') });
      await page.keyboard.press('Escape');
      await page.waitForTimeout(120);

      // Verify Wave 8 Demo Clear Victory screen + Wishlist CTA button
      await page.evaluate(() => window.__GAME_DEBUG__.previewEndScreen(true));
      await page.waitForTimeout(300);
      snap = await page.evaluate(() => window.__GAME_DEBUG__.getSnapshot());
      if (snap.phase !== 'victory' || snap.wave !== 8) {
        throw new Error(`Steam Demo victory expected wave 8, got phase=${snap.phase} wave=${snap.wave}`);
      }
      await page.screenshot({ path: path.join(artifactsDir, 'steam_demo_03_victory_wishlist_en.png') });

      await page.evaluate(() => window.__GAME_DEBUG__.setLocale('zh-CN'));
      await page.waitForTimeout(160);
      await page.screenshot({ path: path.join(artifactsDir, 'steam_demo_03_victory_wishlist_zh.png') });

      // Click Wishlist CTA and verify SteamPlatformAdapter.openWishlistPage() fired!
      await clickRect(page, snap.buttons.modalPrimary);
      await page.waitForTimeout(150);
      const wishlistClicks = await page.evaluate(() => window.__STEAM_WISHLIST_CLICKS__ || 0);
      if (wishlistClicks !== 1) {
        throw new Error(`Expected Wishlist CTA click count = 1, got ${wishlistClicks}`);
      }
      if (errors.length > 0) {
        throw new Error(`[steam_demo] Runtime errors: ${errors.join('; ')}`);
      }
      summary.push('steam_demo: OK (Wave 8 Clear, A0 lock, Wishlist CTA fired, 0 ads, 0 errors)');
      await context.close();
    }

    // =========================================================================
    // PART C: Steam Full (dist-full) Smoke Verification
    // =========================================================================
    {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
      const page = await context.newPage();
      const errors = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
      });
      page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));

      await page.goto(fullSrv.url, { waitUntil: 'networkidle' });
      await page.waitForTimeout(250);
      await page.evaluate(() => window.__GAME_DEBUG__.setLocale('en'));
      await page.waitForTimeout(160);

      const snap = await page.evaluate(() => window.__GAME_DEBUG__.getSnapshot());
      if (snap.edition !== 'steam_premium' || snap.isAdEnabled !== false) {
        throw new Error(`Steam Full snapshot invalid: ${JSON.stringify({ edition: snap.edition, isAdEnabled: snap.isAdEnabled })}`);
      }
      await page.screenshot({ path: path.join(artifactsDir, 'steam_full_01_title_en.png') });
      if (errors.length > 0) {
        throw new Error(`[steam_full] Runtime errors: ${errors.join('; ')}`);
      }
      summary.push('steam_full: OK (steam_premium, 0 ads, 0 errors)');
      await context.close();
    }

    const shots = fs.readdirSync(artifactsDir).filter((f) => f.endsWith('.png')).length;
    console.log(`[e2e:i18n] PASS — ${shots} screenshots captured in ${artifactsDir}`);
    for (const s of summary) {
      console.log(`  - ${s}`);
    }
  } finally {
    await browser.close();
    webSrv.server.close();
    demoSrv.server.close();
    fullSrv.server.close();
  }
}

runAudit().catch((err) => {
  console.error('[e2e:i18n] FAILED:', err);
  process.exit(1);
});
