#!/usr/bin/env node
/**
 * Zero-Ad Static Verification Gate for Steam Full (`dist-full`) & Steam Demo (`dist-demo`).
 * Fails with non-zero exit if ANY forbidden ad code, placement ID, or ad UI string
 * survives into compiled Steam artifacts.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(__dirname, '..');

const targets = [
  { name: 'Steam Full (dist-full)', dir: path.join(pkgRoot, 'dist-full') },
  { name: 'Steam Demo (dist-demo)', dir: path.join(pkgRoot, 'dist-demo') },
];

const forbiddenTokens = [
  'WECHAT_AD_',
  'wechat_iaa',
  'douyin_iaa',
  'showRewardedAd',
  'createRewardedVideoAd',
  'adUnitId',
  'expand_grid',
  'take_all_protocols',
  'revive_core',
  'double_chips',
  'WECHAT_AD_DOUBLE_CHIPS',
  '看广告',
  '激励视频',
  '激勵影片',
  '广告',
  '廣告',
  'Rewarded Video',
  'Watch Ad',
  '広告視聴',
  '리워드 광고',
];

function collectFiles(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...collectFiles(full));
    else if (/\.(js|mjs|html|css)$/i.test(e.name)) out.push(full);
  }
  return out;
}

let failures = 0;

for (const target of targets) {
  if (!fs.existsSync(target.dir)) {
    console.error(`[verify:zero-ads] FAILED: missing build directory ${target.dir}`);
    failures += 1;
    continue;
  }
  const files = collectFiles(target.dir);
  if (files.length === 0) {
    console.error(`[verify:zero-ads] FAILED: no built assets inside ${target.dir}`);
    failures += 1;
    continue;
  }
  let totalBytes = 0;
  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    totalBytes += Buffer.byteLength(content, 'utf8');
    for (const token of forbiddenTokens) {
      if (content.includes(token)) {
        console.error(
          `[verify:zero-ads] FAILED: Forbidden ad token "${token}" found in ${path.relative(pkgRoot, file)} (${target.name})`,
        );
        failures += 1;
      }
    }
  }
  console.log(
    `[verify:zero-ads] OK — ${target.name}: ${files.length} files (${(totalBytes / 1024).toFixed(2)} kB), 0 forbidden ad tokens.`,
  );
}

if (failures > 0) {
  process.exit(1);
}
console.log('[verify:zero-ads] PASS — Both Steam Full & Steam Demo bundles are 100% free of ad code and strings.');
