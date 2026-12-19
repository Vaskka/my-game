#!/usr/bin/env node
/**
 * Builds the WeChat Mini-Game package into packages/platform-wechat/dist/
 * and enforces hard guardrails:
 *   1. Zero DOM/Browser APIs (document., window.addEventListener, localStorage, HTMLCanvasElement)
 *   2. Total main package size < 4 MB (target < 2 MB)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(pkgRoot, '../..');
const distDir = path.join(pkgRoot, 'dist');

fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(distDir, { recursive: true });

await build({
  entryPoints: [path.join(pkgRoot, 'src/game.ts')],
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2020',
  platform: 'neutral',
  mainFields: ['module', 'main'],
  outfile: path.join(distDir, 'game.js'),
  alias: {
    '@my-game/core': path.join(repoRoot, 'packages/core/src/index.ts'),
    '@my-game/engine': path.join(repoRoot, 'packages/engine/src/index.ts'),
  },
  define: {
    __HEX_ALLOW_ADS__: 'true',
  },
  legalComments: 'none',
});

// Copy WeChat project metadata files into dist/
for (const filename of ['game.json', 'project.config.json']) {
  fs.copyFileSync(path.join(pkgRoot, filename), path.join(distDir, filename));
}

// Guardrail 1: Zero DOM / Browser APIs inside dist/game.js
const bundleCode = fs.readFileSync(path.join(distDir, 'game.js'), 'utf8');
const forbiddenDomPatterns = [
  /\bdocument\s*\./,
  /\bwindow\.addEventListener\b/,
  /\blocalStorage\b/,
  /\bsessionStorage\b/,
  /\bHTMLCanvasElement\b/,
  /\bHTMLElement\b/,
];

for (const re of forbiddenDomPatterns) {
  if (re.test(bundleCode)) {
    console.error(`[build:wechat] FAILED: Forbidden DOM/Browser API matched ${re} in dist/game.js`);
    process.exit(1);
  }
}

// Guardrail 2: Main package size strictly < 4 MB (target < 2 MB)
let totalBytes = 0;
for (const file of fs.readdirSync(distDir)) {
  totalBytes += fs.statSync(path.join(distDir, file)).size;
}
const gameJsBytes = fs.statSync(path.join(distDir, 'game.js')).size;
const MAX_BYTES = 4 * 1024 * 1024;
if (totalBytes >= MAX_BYTES) {
  console.error(`[build:wechat] FAILED: Main package ${(totalBytes / 1024 / 1024).toFixed(2)} MB exceeds 4 MB limit!`);
  process.exit(1);
}

console.log(
  `[build:wechat] PASS — dist/game.js = ${(gameJsBytes / 1024).toFixed(2)} kB, ` +
    `total package = ${(totalBytes / 1024).toFixed(2)} kB (< 4096 kB limit), 0 DOM APIs.`,
);
