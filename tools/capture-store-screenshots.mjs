#!/usr/bin/env node
/**
 * Captures 10 curated HD Store Marketing Screenshots (8x 1920x1080 English Steam Store +
 * 2x Simplified Chinese promo shots for PC & Mobile) directly from the real built game engine.
 */
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const steamFullDist = path.join(repoRoot, 'packages/platform-steam/dist-full');
const outDir = path.join(repoRoot, 'docs/06_STORE_MARKETING/steam_store/screenshots');

function resolveChromiumExecutable() {
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
    return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  }
  try {
    const p = chromium.executablePath();
    if (p && fs.existsSync(p)) return undefined;
  } catch {}
  const cacheDirs = [
    path.join(os.homedir(), 'Library', 'Caches', 'ms-playwright'),
    path.join(os.homedir(), '.cache', 'ms-playwright'),
  ];
  for (const cacheDir of cacheDirs) {
    if (!fs.existsSync(cacheDir)) continue;
    for (const entry of fs.readdirSync(cacheDir).sort().reverse()) {
      for (const rel of [
        ['chrome-headless-shell-mac-arm64', 'chrome-headless-shell'],
        ['chrome-headless-shell-mac-x64', 'chrome-headless-shell'],
        ['chrome-mac-arm64', 'Google Chrome for Testing.app', 'Contents', 'MacOS', 'Google Chrome for Testing'],
      ]) {
        const hit = path.join(cacheDir, entry, ...rel);
        if (fs.existsSync(hit)) return hit;
      }
    }
  }
  const sys = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  return fs.existsSync(sys) ? sys : undefined;
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
};

function startServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const clean = (req.url || '/').split('?')[0];
      const target = path.join(rootDir, clean === '/' ? 'index.html' : clean);
      if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
        res.writeHead(404);
        res.end();
        return;
      }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(target)] || 'application/octet-stream' });
      fs.createReadStream(target).pipe(res);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}/` });
    });
  });
}

async function clickRect(page, rect) {
  await page.mouse.click(rect.x + rect.width / 2, rect.y + rect.height / 2);
}

function buildShowcaseBoard(basePayload, options) {
  const payload = JSON.parse(JSON.stringify(basePayload));
  payload.progress = {
    bestWave: 12,
    bestScore: 48620,
    totalChips: 380,
    runsCompleted: 4,
    maxAscensionUnlocked: 3,
    dailyBestScores: { '2026-12-19': 29400 },
    techLevels: { firepower: 3, economy: 2, shield: 2, engineering: 2 },
    achievements: [
      'first_merge',
      'first_boss',
      'tier3_module',
      'tier4_mythic',
      'clear_campaign',
      'flawless_clear',
      'ascension_1',
      'ascension_2',
      'dps_1000',
      'synergy_web',
      'rich_50',
      'daily_clear',
    ],
    codex: {
      modulesSeen: ['laser', 'arc', 'frost', 'orbit', 'pulse', 'siphon', 'prism', 'overclock', 'capacitor', 'bank', 'relay', 'gravity'],
      protocolsSeen: [
        'refraction_cascade',
        'high_voltage_arc',
        'thermal_shatter',
        'orbital_resonance',
        'core_overdrive',
        'prism_harmonics',
        'chain_capacitor',
        'overclock_surge',
        'compound_interest',
        'rapid_merge',
        'shield_matrix',
        'deep_freeze',
        'twin_blades',
        'pulse_aftershock',
        'hyper_nova',
      ],
      enemiesDefeated: [
        'runner',
        'tank',
        'splitter',
        'shielder',
        'rusher',
        'swarm',
        'healer',
        'armored',
        'phaser',
        'leech',
        'carrier',
        'boss_overlord',
        'boss_bastion',
        'boss_prism',
      ],
    },
  };

  if (payload.activeRun) {
    const run = payload.activeRun;
    run.wave = options.wave;
    run.phase = options.phase || 'prep';
    run.credits = options.credits ?? 19;
    run.score = options.score ?? 18450;
    run.totalKills = options.totalKills ?? 148;
    run.coreHp = 130;
    run.coreMaxHp = 130;
    run.onboardingStep = 3;
    run.difficulty = options.difficulty ?? 0;
    run.activeProtocols = options.protocols ?? {
      refraction_cascade: 1,
      high_voltage_arc: 1,
      thermal_shatter: 1,
      overclock_surge: 1,
      orbital_resonance: 1,
    };
    run.draftChoices = options.draftOptions ?? [];

    const unlockSet = new Set([
      '1,1', '2,1', '3,1',
      '1,2', '2,2', '3,2',
      '1,3', '2,3', '3,3',
      '2,0', '1,0', '3,0',
      '0,2', '4,2',
      '2,4', '1,4', '3,4',
    ]);

    const placements = new Map();
    let nextId = 100;
    for (const p of options.modules) {
      placements.set(`${p.col},${p.row}`, {
        id: nextId++,
        kind: p.kind,
        tier: p.tier,
        col: p.col,
        row: p.row,
        cooldownMs: 0,
        aimAngle: -Math.PI / 4,
        chargeCount: 2,
        bonusDamagePct: 0,
        lastFiredMs: 0,
        mergeFlashMs: 0,
        totalDamageDealt: p.dmg ?? 4200,
      });
    }

    run.grid = run.grid.map((cell) => {
      const key = `${cell.col},${cell.row}`;
      return {
        ...cell,
        unlocked: cell.unlocked || unlockSet.has(key),
        module: cell.isCore ? null : (placements.get(key) ?? null),
      };
    });
    run.nextModuleId = nextId + 1;
    run.progress = payload.progress;
  }

  return payload;
}

const WAVE6_MODULES = [
  { col: 2, row: 1, kind: 'laser', tier: 3, dmg: 14820 },
  { col: 1, row: 2, kind: 'prism', tier: 3, dmg: 2100 },
  { col: 3, row: 2, kind: 'arc', tier: 3, dmg: 12450 },
  { col: 2, row: 3, kind: 'overclock', tier: 3, dmg: 1850 },
  { col: 1, row: 1, kind: 'frost', tier: 2, dmg: 6420 },
  { col: 3, row: 1, kind: 'capacitor', tier: 2, dmg: 1200 },
  { col: 1, row: 3, kind: 'pulse', tier: 2, dmg: 7890 },
  { col: 3, row: 3, kind: 'orbit', tier: 2, dmg: 9120 },
  { col: 2, row: 0, kind: 'siphon', tier: 2, dmg: 5340 },
  { col: 4, row: 2, kind: 'prism', tier: 2, dmg: 1400 },
];

const WAVE12_BOSS_MODULES = [
  { col: 2, row: 1, kind: 'laser', tier: 4, dmg: 42850 },
  { col: 3, row: 2, kind: 'arc', tier: 4, dmg: 36420 },
  { col: 1, row: 2, kind: 'prism', tier: 3, dmg: 4800 },
  { col: 2, row: 3, kind: 'overclock', tier: 3, dmg: 3200 },
  { col: 1, row: 1, kind: 'frost', tier: 3, dmg: 18940 },
  { col: 3, row: 1, kind: 'capacitor', tier: 3, dmg: 2600 },
  { col: 1, row: 3, kind: 'pulse', tier: 3, dmg: 22150 },
  { col: 3, row: 3, kind: 'orbit', tier: 3, dmg: 25680 },
  { col: 2, row: 0, kind: 'gravity', tier: 2, dmg: 11200 },
  { col: 4, row: 2, kind: 'prism', tier: 2, dmg: 2900 },
  { col: 0, row: 2, kind: 'siphon', tier: 3, dmg: 15840 },
];

fs.mkdirSync(outDir, { recursive: true });
const { server, url } = await startServer(steamFullDist);
const executablePath = resolveChromiumExecutable();
const browser = await chromium.launch({
  headless: true,
  ...(executablePath ? { executablePath } : {}),
});

try {
  // Desktop 1920x1080 context
  const ctx1080 = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const page = await ctx1080.newPage();

  // Bootstrap a genuine base save via real engine Start click
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(300);
  await page.evaluate(() => window.__GAME_DEBUG__.setLocale('en'));
  await page.waitForTimeout(150);
  const titleSnap = await page.evaluate(() => window.__GAME_DEBUG__.getSnapshot());
  await clickRect(page, titleSnap.buttons.titleStart);
  await page.waitForTimeout(350);

  const baseRaw = await page.evaluate(() => localStorage.getItem('hex_core_save_v2_slot-1'));
  if (!baseRaw) throw new Error('Failed to capture base save payload from engine.');
  const basePayload = JSON.parse(baseRaw);

  // Helper to inject save & reload into title
  async function loadSave(payload, locale = 'en') {
    await page.evaluate(
      ({ p, loc }) => {
        localStorage.setItem('hex_core_save_v2_slot-1', JSON.stringify(p));
        localStorage.setItem(
          'hex_core_prefs_v1',
          JSON.stringify({ sfxVolume: 0.75, bgmVolume: 0.5, muted: false, screenShake: true, highContrast: false, locale: loc }),
        );
      },
      { p: payload, loc: locale },
    );
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForTimeout(450);
  }

  async function clickContinue() {
    const s = await page.evaluate(() => window.__GAME_DEBUG__.getSnapshot());
    // Left half of row2 is Continue Wave X
    const contRect = {
      x: s.buttons.titleStart.x,
      y: s.buttons.titleDaily.y,
      width: s.buttons.titleDaily.width,
      height: s.buttons.titleDaily.height,
    };
    await clickRect(page, contRect);
    await page.waitForTimeout(350);
  }

  // --- SHOT 08: Veteran Title Screen with Live 60fps Showcase (EN) ---
  const wave6Save = buildShowcaseBoard(basePayload, {
    wave: 6,
    phase: 'prep',
    credits: 18,
    score: 18450,
    totalKills: 148,
    modules: WAVE6_MODULES,
  });
  await loadSave(wave6Save, 'en');
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(outDir, '08_en_title_live_demo_1920x1080.png') });
  console.log('[store-shot] 08_en_title_live_demo_1920x1080.png');

  // --- SHOT 05: 16-Node Permanent Meta Tech Tree (EN) ---
  const snapTitle = await page.evaluate(() => window.__GAME_DEBUG__.getSnapshot());
  await clickRect(page, snapTitle.buttons.titleTech);
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(outDir, '05_en_meta_tech_tree_1920x1080.png') });
  console.log('[store-shot] 05_en_meta_tech_tree_1920x1080.png');

  // Close tech modal via Escape and open Codex
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);

  // --- SHOT 06: 64-Entry Codex Showcase (EN) ---
  await clickRect(page, snapTitle.buttons.titleCodex);
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(outDir, '06_en_codex_showcase_1920x1080.png') });
  console.log('[store-shot] 06_en_codex_showcase_1920x1080.png');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);

  // --- SHOT 01: Expanded 5x5 Matrix + Orthogonal Circuit Synergy Prep (EN) ---
  await clickContinue();
  // Select Center-North Lv.3 Laser cell so left inspector shows rich live synergy breakdown!
  const prepSnap = await page.evaluate(() => window.__GAME_DEBUG__.getSnapshot());
  const mr = prepSnap.matrixRect;
  const cs = prepSnap.cellSize;
  await page.mouse.click(mr.x + 2.5 * cs, mr.y + 1.5 * cs);
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(outDir, '01_en_circuit_synergy_prep_1920x1080.png') });
  console.log('[store-shot] 01_en_circuit_synergy_prep_1920x1080.png');

  // --- SHOT 02: Wave 6 Peak Combat Lasers/Arcs/Frost Swarm (EN) ---
  await clickRect(page, prepSnap.buttons.startWave);
  // Wait for active multi-directional swarm & beams!
  await page.waitForTimeout(3600);
  await page.screenshot({ path: path.join(outDir, '02_en_peak_combat_lasers_1920x1080.png') });
  console.log('[store-shot] 02_en_peak_combat_lasers_1920x1080.png');

  // --- SHOT 04: Roguelike Protocol 3-Choose-1 Draft Overlay (EN) ---
  const draftSave = buildShowcaseBoard(basePayload, {
    wave: 7,
    phase: 'draft',
    credits: 24,
    score: 24910,
    totalKills: 215,
    modules: WAVE6_MODULES,
    draftOptions: ['refraction_cascade', 'high_voltage_arc', 'hyper_nova'],
  });
  await loadSave(draftSave, 'en');
  await clickContinue();
  await page.waitForTimeout(450);
  await page.screenshot({ path: path.join(outDir, '04_en_protocol_draft_1920x1080.png') });
  console.log('[store-shot] 04_en_protocol_draft_1920x1080.png');

  // --- SHOT 03: Wave 12 Final Boss Showdown with Lv.4 Mythic Halos (EN) ---
  const bossSave = buildShowcaseBoard(basePayload, {
    wave: 12,
    phase: 'prep',
    credits: 27,
    score: 38490,
    totalKills: 342,
    modules: WAVE12_BOSS_MODULES,
    protocols: {
      refraction_cascade: 2,
      high_voltage_arc: 2,
      thermal_shatter: 1,
      overclock_surge: 2,
      orbital_resonance: 1,
      hyper_nova: 1,
    },
  });
  await loadSave(bossSave, 'en');
  await clickContinue();
  const bossPrep = await page.evaluate(() => window.__GAME_DEBUG__.getSnapshot());
  await clickRect(page, bossPrep.buttons.startWave);
  await page.waitForTimeout(3600);
  await page.screenshot({ path: path.join(outDir, '03_en_boss_showdown_1920x1080.png') });
  console.log('[store-shot] 03_en_boss_showdown_1920x1080.png');

  // --- SHOT 07: Victory Screen + Animated MVP Damage Breakdown Chart (EN) ---
  await page.evaluate(() => window.__GAME_DEBUG__.previewEndScreen(true));
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(outDir, '07_en_victory_mvp_chart_1920x1080.png') });
  console.log('[store-shot] 07_en_victory_mvp_chart_1920x1080.png');

  // --- SHOT 09: Bonus Simplified Chinese 1080p Peak Combat Promo ---
  await loadSave(bossSave, 'zh-CN');
  await clickContinue();
  const zhPrep = await page.evaluate(() => window.__GAME_DEBUG__.getSnapshot());
  await clickRect(page, zhPrep.buttons.startWave);
  await page.waitForTimeout(3600);
  await page.screenshot({ path: path.join(outDir, '09_zh_peak_combat_1920x1080.png') });
  console.log('[store-shot] 09_zh_peak_combat_1920x1080.png');

  await ctx1080.close();

  // --- SHOT 10: Bonus Simplified Chinese Mobile Portrait Showcase (390x844 @2x) ---
  const ctxMob = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const mobPage = await ctxMob.newPage();
  await mobPage.goto(url, { waitUntil: 'networkidle' });
  await mobPage.evaluate(
    ({ p }) => {
      localStorage.setItem('hex_core_save_v2_slot-1', JSON.stringify(p));
      localStorage.setItem(
        'hex_core_prefs_v1',
        JSON.stringify({ sfxVolume: 0.75, bgmVolume: 0.5, muted: false, screenShake: true, highContrast: false, locale: 'zh-CN' }),
      );
    },
    { p: bossSave },
  );
  await mobPage.goto(url, { waitUntil: 'networkidle' });
  await mobPage.waitForTimeout(450);
  const ms = await mobPage.evaluate(() => window.__GAME_DEBUG__.getSnapshot());
  await clickRect(mobPage, {
    x: ms.buttons.titleStart.x,
    y: ms.buttons.titleDaily.y,
    width: ms.buttons.titleDaily.width,
    height: ms.buttons.titleDaily.height,
  });
  await mobPage.waitForTimeout(350);
  const msPrep = await mobPage.evaluate(() => window.__GAME_DEBUG__.getSnapshot());
  await clickRect(mobPage, msPrep.buttons.startWave);
  await mobPage.waitForTimeout(3600);
  await mobPage.screenshot({ path: path.join(outDir, '10_zh_mobile_showcase_390x844.png') });
  console.log('[store-shot] 10_zh_mobile_showcase_390x844.png');
  await ctxMob.close();
} finally {
  await browser.close();
  server.close();
}
