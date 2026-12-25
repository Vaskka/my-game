#!/usr/bin/env node
/**
 * Builds the Douyin (ByteDance) Mini-Game package into packages/platform-douyin/dist/
 * and enforces hard guardrails:
 *   1. Zero DOM/Browser APIs (document., window.addEventListener, localStorage, HTMLCanvasElement)
 *   2. Zero WeChat `wx.` SDK leaks
 *   3. Total main package size < 4 MB (target < 2 MB)
 *   4. When DOUYIN_ENABLE_ADS !== 'true' (default for v1.0 pre-traffic-owner review):
 *      physically strips 100% of rewarded video ad APIs & ad copy from dist/game.js
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(pkgRoot, '../..');
const distDir = path.join(pkgRoot, 'dist');
const enableAds = process.env.DOUYIN_ENABLE_ADS === 'true';

fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(distDir, { recursive: true });

await build({
  entryPoints: [path.join(pkgRoot, 'src/game.ts')],
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2020',
  charset: 'utf8',
  platform: 'neutral',
  mainFields: ['module', 'main'],
  outfile: path.join(distDir, 'game.js'),
  alias: {
    '@my-game/core': path.join(repoRoot, 'packages/core/src/index.ts'),
    '@my-game/engine': path.join(repoRoot, 'packages/engine/src/index.ts'),
  },
  define: {
    __HEX_ALLOW_ADS__: enableAds ? 'true' : 'false',
  },
  legalComments: 'none',
});

// Copy Douyin project metadata files into dist/
for (const filename of ['game.json', 'project.config.json']) {
  fs.copyFileSync(path.join(pkgRoot, filename), path.join(distDir, filename));
}

// Guardrail 1: Zero DOM / Browser APIs and zero WeChat `wx.` APIs inside dist/game.js
const bundleCode = fs.readFileSync(path.join(distDir, 'game.js'), 'utf8');
const forbiddenPatterns = [
  /\bdocument\s*\./,
  /\bwindow\.addEventListener\b/,
  /\blocalStorage\b/,
  /\bsessionStorage\b/,
  /\bHTMLCanvasElement\b/,
  /\bHTMLElement\b/,
  /\bwx\s*\./,
];

for (const re of forbiddenPatterns) {
  if (re.test(bundleCode)) {
    console.error(`[build:douyin] FAILED: Forbidden DOM/WeChat API matched ${re} in dist/game.js`);
    process.exit(1);
  }
}

// Guardrail 2: Main package size strictly < 4 MB
let totalBytes = 0;
for (const file of fs.readdirSync(distDir)) {
  totalBytes += fs.statSync(path.join(distDir, file)).size;
}
const gameJsBytes = fs.statSync(path.join(distDir, 'game.js')).size;
const MAX_BYTES = 4 * 1024 * 1024;
if (totalBytes >= MAX_BYTES) {
  console.error(`[build:douyin] FAILED: Main package ${(totalBytes / 1024 / 1024).toFixed(2)} MB exceeds 4 MB limit!`);
  process.exit(1);
}

// Guardrail 3: In clean pre-traffic-owner review mode, strictly assert 0 ad APIs & 0 ad copy
if (!enableAds) {
  const forbiddenAdTokens = [
    'createRewardedVideoAd',
    'adunit-',
    '看广告',
    '看视频',
    '激励视频',
    '激勵影片',
    'Watch Ad',
    'Watch Rewarded Video',
    'Watch Video',
    '広告視聴',
    '리워드 광고',
    '광고 보고',
    '广告',
    '视频',
  ];
  for (const token of forbiddenAdTokens) {
    if (bundleCode.includes(token)) {
      console.error(`[build:douyin] FAILED: Forbidden ad token "${token}" leaked into clean review build!`);
      process.exit(1);
    }
  }
}

const modeLabel = enableAds ? 'iaa-ads-enabled' : 'clean-review-no-ads';
console.log(
  `[build:douyin] PASS (${modeLabel}) — dist/game.js = ${(gameJsBytes / 1024).toFixed(2)} kB, ` +
    `total package = ${(totalBytes / 1024).toFixed(2)} kB (< 4096 kB limit), 0 DOM/wx APIs` +
    (enableAds ? '.' : ', 0 ad APIs/copy.'),
);
