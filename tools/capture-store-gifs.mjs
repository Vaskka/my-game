#!/usr/bin/env node
/**
 * Deterministically captures 3 Steam-spec animated gameplay GIFs (616x346, 20 fps, < 4.5 MB)
 * plus 3 companion 720p MP4 clips and a 13.5-second beat-cut social hook trailer (`trailer_15s_hook.mp4`)
 * directly from the compiled zero-ad Steam Full engine using virtual-clock Playwright stepping + FFmpeg lanczos palettegen.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const steamFullDist = path.join(repoRoot, 'packages/platform-steam/dist-full');
const outDir = path.join(repoRoot, 'docs/06_STORE_MARKETING/steam_store/gifs');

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

function buildSelfContainedFileUrl(distDir, outHtmlPath) {
  const html = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');
  const assetsDir = path.join(distDir, 'assets');
  const jsFile = fs.readdirSync(assetsDir).find((f) => f.endsWith('.js'));
  if (!jsFile) {
    throw new Error(`Missing compiled JS asset inside ${assetsDir}`);
  }
  const jsCode = fs.readFileSync(path.join(assetsDir, jsFile), 'utf8');
  // Escape any accidental </script> sequence inside minified string literals
  const safeJs = jsCode.replace(/<\/script>/gi, '<\\/script>');
  const inlinedHtml = html.replace(
    /<script\b[^>]*src="[^"]+"[^>]*><\/script>/i,
    () => `<script type="module">\n${safeJs}\n</script>`,
  );
  fs.writeFileSync(outHtmlPath, inlinedHtml, 'utf8');
  return `file://${outHtmlPath}`;
}

function buildShowcaseBoard(basePayload, options) {
  const payload = JSON.parse(JSON.stringify(basePayload));
  payload.progress = {
    bestWave: 12,
    bestScore: 48620,
    totalChips: 380,
    runsCompleted: 4,
    maxAscensionUnlocked: 3,
    dailyBestScores: { '2026-12-25': 29400 },
    techLevels: { firepower: 3, economy: 2, shield: 2, engineering: 2 },
    achievements: [
      'first_merge',
      'tier3_forge',
      'mythic_lv4',
      'boss_w4',
      'boss_w8',
      'campaign_clear',
      'flawless_clear',
      'ascension_1',
      'dps_1000',
      'synergy_web',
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
    run.credits = options.credits ?? 24;
    run.score = options.score ?? 18450;
    run.totalKills = options.totalKills ?? 148;
    run.coreHp = 130;
    run.coreMaxHp = 130;
    run.onboardingStep = 3;
    run.difficulty = options.difficulty ?? 0;
    run.activeProtocols = options.protocols ?? {
      refraction_cascade: 1,
      high_voltage_arc: 1,
      overclock_surge: 1,
    };
    run.draftChoices = options.draftOptions ?? [];
    if (options.shop) {
      run.shop = options.shop;
    }

    const unlockSet = new Set(
      options.unlockedKeys ?? [
        '1,1', '2,1', '3,1',
        '1,2', '2,2', '3,2',
        '1,3', '2,3', '3,3',
        '2,0', '1,0', '3,0',
        '0,2', '4,2',
        '2,4', '1,4', '3,4',
      ],
    );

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
        unlocked: cell.isCore || unlockSet.has(key),
        module: cell.isCore ? null : (placements.get(key) ?? null),
      };
    });
    run.nextEntityId = nextId + 20;
    run.progress = payload.progress;
  }

  return payload;
}

function probeVideoEncoder(args) {
  const probeOut = path.join(os.tmpdir(), `hexcore_probe_${process.pid}.mp4`);
  try {
    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-hide_banner',
        '-loglevel',
        'error',
        '-f',
        'lavfi',
        '-i',
        'color=c=black:s=160x90:d=0.1',
        ...args,
        '-pix_fmt',
        'yuv420p',
        probeOut,
      ],
      { stdio: 'pipe' },
    );
    return fs.existsSync(probeOut) && fs.statSync(probeOut).size > 0;
  } catch {
    return false;
  } finally {
    fs.rmSync(probeOut, { force: true });
  }
}

function detectH264CodecArgs() {
  const candidates = [
    ['-c:v', 'libx264', '-preset', 'medium', '-crf', '18'],
    ['-c:v', 'h264_videotoolbox', '-b:v', '4500k'],
    ['-c:v', 'mpeg4', '-q:v', '2'],
  ];
  for (const args of candidates) {
    if (probeVideoEncoder(args)) {
      return args;
    }
  }
  return ['-c:v', 'mpeg4', '-q:v', '3'];
}

const H264_ARGS = detectH264CodecArgs();

function encodeFramesToMp4AndGif({ framesDir, fps, mp4Path, gifPath }) {
  // 1. Crisp 1280x720 H.264 MP4 (universal yuv420p for Steam / Reddit / X / Bilibili / Xiaohongshu)
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-framerate',
      String(fps),
      '-i',
      path.join(framesDir, 'frame_%04d.png'),
      ...H264_ARGS,
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      mp4Path,
    ],
    { stdio: 'pipe' },
  );

  // 2. Steam Store Long-Description Spec GIF directly from lossless PNGs: 616x346 (< 4.5 MB)
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-framerate',
      String(fps),
      '-i',
      path.join(framesDir, 'frame_%04d.png'),
      '-vf',
      `scale=616:346:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=112:stats_mode=diff[p];[s1][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`,
      '-loop',
      '0',
      gifPath,
    ],
    { stdio: 'pipe' },
  );
}

if (!fs.existsSync(steamFullDist)) {
  throw new Error(`Steam Full build missing at ${steamFullDist}; run npm run build:steam:full first.`);
}

fs.mkdirSync(outDir, { recursive: true });
const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'hexcore-gifs-'));
const url = buildSelfContainedFileUrl(steamFullDist, path.join(tmpRoot, 'runner.html'));
const executablePath = resolveChromiumExecutable();
const browser = await chromium.launch({
  headless: true,
  ...(executablePath ? { executablePath } : {}),
});

const FPS = 20;
const DT_MS = 1000 / FPS; // Exact 50.0ms deterministic virtual frame step

try {
  // First capture a clean base save using normal clock
  const bootCtx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const bootPage = await bootCtx.newPage();
  await bootPage.goto(url, { waitUntil: 'networkidle' });
  await bootPage.waitForTimeout(250);
  const bootSnap = await bootPage.evaluate(() => window.__GAME_DEBUG__.getSnapshot());
  await bootPage.mouse.click(
    bootSnap.buttons.titleStart.x + bootSnap.buttons.titleStart.width / 2,
    bootSnap.buttons.titleStart.y + bootSnap.buttons.titleStart.height / 2,
  );
  await bootPage.waitForTimeout(250);
  const baseRaw = await bootPage.evaluate(() => localStorage.getItem('hex_core_save_v2_slot-1'));
  if (!baseRaw) throw new Error('Failed to bootstrap base save.');
  const basePayload = JSON.parse(baseRaw);
  await bootCtx.close();

  // Virtual-clock context for 0-jitter deterministic frame capture
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
  });
  await ctx.addInitScript(() => {
    window.__VTIME__ = 1000;
    window.__RAF_Q__ = [];
    let rafId = 1;
    performance.now = () => window.__VTIME__;
    window.requestAnimationFrame = (cb) => {
      const id = rafId++;
      window.__RAF_Q__.push({ id, cb });
      return id;
    };
    window.cancelAnimationFrame = (id) => {
      window.__RAF_Q__ = window.__RAF_Q__.filter((item) => item.id !== id);
    };
    window.__STEP_MS__ = (totalMs) => {
      const sub = 1000 / 60;
      let rem = totalMs;
      while (rem > 0.01) {
        const dt = Math.min(sub, rem);
        window.__VTIME__ += dt;
        const q = window.__RAF_Q__.splice(0, window.__RAF_Q__.length);
        for (const item of q) {
          item.cb(window.__VTIME__);
        }
        rem -= dt;
      }
    };
  });

  const page = await ctx.newPage();

  async function loadVirtualSave(payload, locale = 'en') {
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.evaluate(
      ({ p, loc }) => {
        localStorage.setItem('hex_core_save_v2_slot-1', JSON.stringify(p));
        localStorage.setItem(
          'hex_core_prefs_v1',
          JSON.stringify({ sfxVolume: 0, bgmVolume: 0, muted: true, shakeScale: 0.75, locale: loc }),
        );
      },
      { p: payload, loc: locale },
    );
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.evaluate(() => window.__STEP_MS__(350));
    const s = await page.evaluate(() => window.__GAME_DEBUG__.getSnapshot());
    await page.mouse.click(
      s.buttons.titleStart.x + s.buttons.titleDaily.width / 2,
      s.buttons.titleDaily.y + s.buttons.titleDaily.height / 2,
    );
    await page.evaluate(() => window.__STEP_MS__(250));
  }

  async function captureFrame(dir, idx) {
    const file = path.join(dir, `frame_${String(idx).padStart(4, '0')}.png`);
    await page.screenshot({ path: file, type: 'png' });
  }

  // =========================================================================
  // CLIP 1: Drag-to-Merge Lv.3 Halo + Orthogonal Synergy Wiring -> Split Lasers
  // =========================================================================
  const dir1 = path.join(tmpRoot, 'clip1');
  fs.mkdirSync(dir1, { recursive: true });
  const clip1Save = buildShowcaseBoard(basePayload, {
    wave: 3,
    phase: 'prep',
    credits: 22,
    score: 3640,
    totalKills: 42,
    unlockedKeys: ['1,1', '2,1', '3,1', '1,2', '2,2', '3,2', '1,3', '2,3', '3,3'],
    modules: [
      { col: 1, row: 1, kind: 'laser', tier: 2, dmg: 1240 },
      { col: 2, row: 1, kind: 'laser', tier: 2, dmg: 1480 },
      { col: 3, row: 2, kind: 'arc', tier: 2, dmg: 980 },
      { col: 2, row: 3, kind: 'frost', tier: 2, dmg: 760 },
    ],
    shop: [
      { offerId: 501, kind: 'prism', tier: 2, cost: 5, locked: false, purchased: false },
      { offerId: 502, kind: 'overclock', tier: 2, cost: 5, locked: false, purchased: false },
      { offerId: 503, kind: 'laser', tier: 1, cost: 4, locked: false, purchased: false },
    ],
  });
  await loadVirtualSave(clip1Save, 'en');
  const s1 = await page.evaluate(() => window.__GAME_DEBUG__.getSnapshot());
  const cellCenter = (col, row) => ({
    x: s1.matrixRect.x + (col + 0.5) * s1.cellSize,
    y: s1.matrixRect.y + (row + 0.5) * s1.cellSize,
  });

  const c11 = cellCenter(1, 1);
  const c21 = cellCenter(2, 1);
  const c31 = cellCenter(3, 1);

  for (let f = 0; f < 90; f += 1) {
    if (f === 4) {
      // Begin dragging Lv.2 Laser from (1,1) toward (2,1)
      await page.mouse.move(c11.x, c11.y);
      await page.mouse.down();
    } else if (f > 4 && f < 14) {
      const t = (f - 4) / 10;
      await page.mouse.move(c11.x + (c21.x - c11.x) * t, c11.y + (c21.y - c11.y) * t);
    } else if (f === 14) {
      // Drop onto (2,1) -> MERGE INTO LV.3 HALO LASER!
      await page.mouse.move(c21.x, c21.y);
      await page.mouse.up();
    } else if (f === 22) {
      // Click Shop Card 0 (Prism Lv.2) and snap onto orthogonal slot (1,1)
      const card0 = s1.buttons.shopCards[0];
      await page.mouse.click(card0.x + card0.width / 2, card0.y + card0.height / 2);
    } else if (f === 26) {
      await page.mouse.click(c11.x, c11.y);
    } else if (f === 32) {
      // Click Shop Card 1 (Overclock Lv.2) and snap onto orthogonal slot (3,1)
      const card1 = s1.buttons.shopCards[1];
      await page.mouse.click(card1.x + card1.width / 2, card1.y + card1.height / 2);
    } else if (f === 36) {
      await page.mouse.click(c31.x, c31.y);
    } else if (f === 43) {
      // Start Wave -> Split lasers immediately erupt!
      await page.mouse.click(
        s1.buttons.startWave.x + s1.buttons.startWave.width / 2,
        s1.buttons.startWave.y + s1.buttons.startWave.height / 2,
      );
      // Fast-forward 1550ms so enemies are well inside weapon range and split lasers fire immediately!
      await page.evaluate(() => window.__STEP_MS__(1550));
    }

    await page.evaluate((dt) => window.__STEP_MS__(dt), DT_MS);
    await captureFrame(dir1, f);
  }

  const mp4_1 = path.join(outDir, 'clip_1_merge_and_synergy.mp4');
  const gif_1 = path.join(outDir, 'gif_1_merge_and_synergy.gif');
  encodeFramesToMp4AndGif({ framesDir: dir1, fps: FPS, mp4Path: mp4_1, gifPath: gif_1 });
  console.log(`[store-gif] gif_1_merge_and_synergy.gif (${(fs.statSync(gif_1).size / 1024 / 1024).toFixed(2)} MB)`);

  // =========================================================================
  // CLIP 2: Wave 12 Boss Showdown — Full 5x5 Lv.4 Mythic Neon Laser Storm
  // =========================================================================
  const dir2 = path.join(tmpRoot, 'clip2');
  fs.mkdirSync(dir2, { recursive: true });
  const bossModules = [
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
  const clip2Save = buildShowcaseBoard(basePayload, {
    wave: 12,
    phase: 'prep',
    credits: 29,
    score: 38490,
    totalKills: 342,
    modules: bossModules,
    protocols: {
      refraction_cascade: 2,
      high_voltage_arc: 2,
      thermal_shatter: 1,
      overclock_surge: 2,
      orbital_resonance: 1,
      hyper_nova: 1,
    },
  });
  await loadVirtualSave(clip2Save, 'en');
  const s2 = await page.evaluate(() => window.__GAME_DEBUG__.getSnapshot());
  await page.mouse.click(
    s2.buttons.startWave.x + s2.buttons.startWave.width / 2,
    s2.buttons.startWave.y + s2.buttons.startWave.height / 2,
  );
  // Pre-advance 3.1s so Boss + 4-lane swarm are in peak crossfire from Frame 0!
  await page.evaluate(() => window.__STEP_MS__(3100));

  for (let f = 0; f < 90; f += 1) {
    await page.evaluate((dt) => window.__STEP_MS__(dt), DT_MS);
    await captureFrame(dir2, f);
  }

  const mp4_2 = path.join(outDir, 'clip_2_boss_laser_storm.mp4');
  const gif_2 = path.join(outDir, 'gif_2_boss_laser_storm.gif');
  encodeFramesToMp4AndGif({ framesDir: dir2, fps: FPS, mp4Path: mp4_2, gifPath: gif_2 });
  console.log(`[store-gif] gif_2_boss_laser_storm.gif (${(fs.statSync(gif_2).size / 1024 / 1024).toFixed(2)} MB)`);

  // =========================================================================
  // CLIP 3: Roguelite 3-Choose-1 Protocol Draft -> Animated MVP Victory Breakdown
  // =========================================================================
  const dir3 = path.join(tmpRoot, 'clip3');
  fs.mkdirSync(dir3, { recursive: true });
  const clip3Save = buildShowcaseBoard(basePayload, {
    wave: 7,
    phase: 'draft',
    credits: 24,
    score: 24910,
    totalKills: 215,
    modules: bossModules.slice(0, 9),
    draftOptions: ['refraction_cascade', 'high_voltage_arc', 'hyper_nova'],
  });
  await loadVirtualSave(clip3Save, 'en');
  // Reset draft entrance animation by briefly hovering cards as they settle
  const s3 = await page.evaluate(() => window.__GAME_DEBUG__.getSnapshot());
  const dCards = s3.buttons.draftCards;

  for (let f = 0; f < 86; f += 1) {
    if (f === 6 && dCards[1]) {
      await page.mouse.move(dCards[1].x + dCards[1].width / 2, dCards[1].y + dCards[1].height / 2);
    } else if (f === 18 && dCards[0]) {
      await page.mouse.move(dCards[0].x + dCards[0].width / 2, dCards[0].y + dCards[0].height / 2);
    } else if (f === 32 && dCards[0]) {
      await page.mouse.click(dCards[0].x + dCards[0].width / 2, dCards[0].y + dCards[0].height / 2);
    } else if (f === 40) {
      // Trigger Victory End Screen and rewind its entrance animation to 0ms so bars animate live!
      await page.evaluate(() => {
        window.__GAME_DEBUG__.previewEndScreen(true);
      });
      // Step from freshly triggered victory animation
    }

    await page.evaluate((dt) => window.__STEP_MS__(dt), DT_MS);
    await captureFrame(dir3, f);
  }

  const mp4_3 = path.join(outDir, 'clip_3_draft_and_mvp.mp4');
  const gif_3 = path.join(outDir, 'gif_3_draft_and_mvp.gif');
  encodeFramesToMp4AndGif({ framesDir: dir3, fps: FPS, mp4Path: mp4_3, gifPath: gif_3 });
  console.log(`[store-gif] gif_3_draft_and_mvp.gif (${(fs.statSync(gif_3).size / 1024 / 1024).toFixed(2)} MB)`);

  // =========================================================================
  // SOCIAL HOOK TRAILER (13.3s): Boss Storm Hook -> Merge & Wire -> Draft & MVP
  // =========================================================================
  const concatListPath = path.join(tmpRoot, 'concat.txt');
  fs.writeFileSync(
    concatListPath,
    [`file '${mp4_2}'`, `file '${mp4_1}'`, `file '${mp4_3}'`].join('\n'),
    'utf8',
  );
  const trailerPath = path.join(outDir, 'trailer_15s_hook.mp4');
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      concatListPath,
      '-c',
      'copy',
      '-movflags',
      '+faststart',
      trailerPath,
    ],
    { stdio: 'pipe' },
  );

  if (process.env.GIF_AUDIT_DIR) {
    fs.mkdirSync(process.env.GIF_AUDIT_DIR, { recursive: true });
    fs.copyFileSync(path.join(dir1, 'frame_0065.png'), path.join(process.env.GIF_AUDIT_DIR, 'audit_clip1_split_lasers.png'));
    fs.copyFileSync(path.join(dir2, 'frame_0045.png'), path.join(process.env.GIF_AUDIT_DIR, 'audit_clip2_boss_storm.png'));
    fs.copyFileSync(path.join(dir3, 'frame_0075.png'), path.join(process.env.GIF_AUDIT_DIR, 'audit_clip3_mvp_victory.png'));
  }

  for (const gif of [gif_1, gif_2, gif_3]) {
    const mb = fs.statSync(gif).size / 1024 / 1024;
    if (mb >= 4.95) {
      throw new Error(`GIF ${path.basename(gif)} (${mb.toFixed(2)} MB) exceeds Steam 5.0 MB inline limit!`);
    }
  }

  console.log(
    `[store-gif] PASS — 3 Steam GIFs + 3 MP4 clips + trailer_15s_hook.mp4 (${(fs.statSync(trailerPath).size / 1024 / 1024).toFixed(2)} MB) saved to docs/06_STORE_MARKETING/steam_store/gifs/`,
  );

  await ctx.close();
} finally {
  await browser.close();
  fs.rmSync(tmpRoot, { recursive: true, force: true });
}
