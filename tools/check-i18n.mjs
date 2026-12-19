#!/usr/bin/env node
/**
 * Static i18n completeness & placeholder parity audit across all 5 locales:
 * zh-CN, zh-TW, en, ja, ko.
 *
 * Uses compiled or TS source via ts/vitest-compatible import after checking core dist,
 * OR directly parses keys via vitest / esbuild. Here we compile core to a temp check or
 * inspect via node + esbuild (bundled with vite).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const outFile = path.join(repoRoot, 'node_modules/.cache/check-i18n-bundle.mjs');

await build({
  entryPoints: [path.join(repoRoot, 'packages/core/src/index.ts')],
  bundle: true,
  format: 'esm',
  platform: 'node',
  outfile: outFile,
  logLevel: 'silent',
});

const core = await import(`file://${outFile}?t=${Date.now()}`);

const locales = core.SUPPORTED_LOCALES;
const expectedLocales = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko'];
const errors = [];

for (const loc of expectedLocales) {
  if (!locales.includes(loc)) {
    errors.push(`Missing supported locale: ${loc}`);
  }
}

function extractPlaceholders(str) {
  const matches = str.match(/\{[a-zA-Z0-9_]+\}/g) || [];
  return [...new Set(matches)].sort().join(',');
}

// 1. UI_TEXT key & placeholder parity
const baseUi = core.UI_TEXT['zh-CN'];
const uiKeys = Object.keys(baseUi);
for (const loc of locales) {
  const dict = core.UI_TEXT[loc];
  if (!dict) {
    errors.push(`Missing UI_TEXT dictionary for ${loc}`);
    continue;
  }
  for (const key of uiKeys) {
    const val = dict[key];
    if (typeof val !== 'string' || val.trim().length === 0) {
      errors.push(`UI_TEXT[${loc}].${key} is empty or missing`);
      continue;
    }
    const basePh = extractPlaceholders(baseUi[key]);
    const locPh = extractPlaceholders(val);
    if (basePh !== locPh) {
      errors.push(`Placeholder mismatch in UI_TEXT[${loc}].${key}: expected [${basePh}] got [${locPh}]`);
    }
  }
}

// 2. Modules (12), Protocols (36), Enemies (16), Ascensions (5), Tech (16), Achievements (20)
const moduleKinds = Object.keys(core.MODULE_CATALOG);
const enemyKinds = Object.keys(core.ENEMY_CATALOG);
const protocolIds = core.PROTOCOL_CATALOG.map((p) => p.id);
const achIds = core.ACHIEVEMENT_CATALOG.map((a) => a.id);

for (const loc of locales) {
  for (const kind of moduleKinds) {
    const m = core.getLocalizedModule(kind, loc);
    if (!m.name || !m.shortName || !m.roleTag || !m.plainSummary || !m.description) {
      errors.push(`Incomplete module i18n: ${loc}/${kind}`);
    }
  }
  for (const pid of protocolIds) {
    const p = core.getLocalizedProtocol(pid, loc);
    if (!p.name || !p.tag || !p.description) {
      errors.push(`Incomplete protocol i18n: ${loc}/${pid}`);
    }
  }
  for (const ek of enemyKinds) {
    const e = core.getLocalizedEnemy(ek, loc);
    if (!e.name || !e.trait) {
      errors.push(`Incomplete enemy i18n: ${loc}/${ek}`);
    }
  }
  for (let lv = 0; lv < core.ASCENSION_CATALOG.length; lv += 1) {
    const a = core.getLocalizedAscension(lv, loc);
    if (!a.name || !a.description) {
      errors.push(`Incomplete ascension i18n: ${loc}/A${lv}`);
    }
  }
  for (const node of core.TECH_TREE_CATALOG) {
    const tn = core.getLocalizedTechNode(node.branch, node.tier, loc);
    if (!tn.name || !tn.description) {
      errors.push(`Incomplete tech i18n: ${loc}/${node.id}`);
    }
  }
  for (const aid of achIds) {
    const a = core.getLocalizedAchievement(aid, loc);
    if (!a.name || !a.description) {
      errors.push(`Incomplete achievement i18n: ${loc}/${aid}`);
    }
  }
}

// 3. Check zero player-facing ad strings inside UI_TEXT
const forbiddenAdTokens = ['看广告', '激励视频', 'Rewarded Video', 'Watch Ad', '広告視聴', '광고 시청'];
for (const loc of locales) {
  for (const [k, v] of Object.entries(core.UI_TEXT[loc])) {
    for (const tok of forbiddenAdTokens) {
      if (v.includes(tok)) {
        errors.push(`Forbidden ad copy "${tok}" found in core UI_TEXT[${loc}].${k}`);
      }
    }
  }
}

fs.rmSync(outFile, { force: true });

if (errors.length > 0) {
  console.error(`[check-i18n] FAILED with ${errors.length} errors:`);
  for (const err of errors.slice(0, 30)) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.log(
  `[check-i18n] PASS — 5 locales (${locales.join(', ')}) verified: ` +
    `${uiKeys.length} UI keys × 5, ${moduleKinds.length} modules, ${protocolIds.length} protocols, ` +
    `${enemyKinds.length} enemies, ${core.ASCENSION_CATALOG.length} ascensions, ` +
    `${core.TECH_TREE_CATALOG.length} tech nodes, ${achIds.length} achievements — 0 missing keys, 0 placeholder mismatches, 0 ad copy leaks.`,
);
