import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  ACHIEVEMENT_CATALOG,
  applyGameAction,
  ASCENSION_CATALOG,
  CAMPAIGN_WAVES,
  createGameState,
  DEMO_CAMPAIGN_WAVES,
  DEMO_MODULE_KINDS,
  deserializeSaveSlot,
  ENEMY_CATALOG,
  getAvailableModuleKinds,
  getCampaignWaves,
  getLocalizedAchievement,
  getLocalizedAscension,
  getLocalizedEnemy,
  getLocalizedModule,
  getLocalizedProtocol,
  getLocalizedTechNode,
  localizeLinkLabel,
  localizeRuntimeText,
  MODULE_CATALOG,
  PROTOCOL_CATALOG,
  serializeSaveSlot,
  stepGame,
  SUPPORTED_LOCALES,
  t,
  TECH_TREE_CATALOG,
  UI_TEXT,
  type EnemyKind,
  type ModuleKind,
} from '../src/index.js';

const testDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(testDir, '../../..');

function extractPlaceholders(s: string): string {
  return [...new Set(s.match(/\{[a-zA-Z0-9_]+\}/g) ?? [])].sort().join(',');
}

function collectTsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectTsFiles(full));
    else if (entry.name.endsWith('.ts')) out.push(full);
  }
  return out;
}

describe('Phase 5: 5-language i18n, Steam Demo cutoff & Zero-Ad guardrails', () => {
  it('verifies 100% key and placeholder parity across zh-CN, zh-TW, en, ja, ko', () => {
    expect(SUPPORTED_LOCALES).toEqual(['zh-CN', 'zh-TW', 'en', 'ja', 'ko']);
    const baseUi = UI_TEXT['zh-CN'];
    const keys = Object.keys(baseUi) as (keyof typeof baseUi)[];
    expect(keys.length).toBeGreaterThan(140);

    for (const loc of SUPPORTED_LOCALES) {
      for (const k of keys) {
        const val = UI_TEXT[loc][k];
        expect(val.trim().length, `${loc}.${k} must be non-empty`).toBeGreaterThan(0);
        expect(extractPlaceholders(val), `${loc}.${k} placeholders`).toBe(extractPlaceholders(baseUi[k]));
      }
      for (const mk of Object.keys(MODULE_CATALOG) as ModuleKind[]) {
        const m = getLocalizedModule(mk, loc);
        expect(m.name.length).toBeGreaterThan(0);
        expect(m.shortName.length).toBeGreaterThan(0);
        expect(m.plainSummary.length).toBeGreaterThan(0);
      }
      for (const p of PROTOCOL_CATALOG) {
        const lp = getLocalizedProtocol(p.id, loc);
        expect(lp.name.length).toBeGreaterThan(0);
        expect(lp.description.length).toBeGreaterThan(0);
      }
      for (const ek of Object.keys(ENEMY_CATALOG) as EnemyKind[]) {
        const le = getLocalizedEnemy(ek, loc);
        expect(le.name.length).toBeGreaterThan(0);
      }
      for (let i = 0; i < ASCENSION_CATALOG.length; i += 1) {
        expect(getLocalizedAscension(i, loc).name.length).toBeGreaterThan(0);
      }
      for (const node of TECH_TREE_CATALOG) {
        expect(getLocalizedTechNode(node.branch, node.tier, loc).name.length).toBeGreaterThan(0);
      }
      for (const a of ACHIEVEMENT_CATALOG) {
        expect(getLocalizedAchievement(a.id, loc).name.length).toBeGreaterThan(0);
      }
    }

    // Dynamic runtime localizers produce non-Chinese output for en/ja/ko
    expect(localizeLinkLabel('+2分裂', 'en')).toContain('SPL');
    expect(localizeRuntimeText('第 4 波 • BOSS 来袭警告', 'en')).toContain('BOSS WARNING');
    expect(localizeRuntimeText('第 4 波 • BOSS 来袭警告', 'ja')).toContain('ボス');
    expect(localizeRuntimeText('第 4 波 • BOSS 来袭警告', 'ko')).toContain('보스');
    expect(t('en', 'endBtnWishlist')).toContain('WISHLIST');
  });

  it('enforces Steam Free Demo rules: zero ads, A0 lock, 8-module pool, Wave 8 victory, save carryover', () => {
    expect(DEMO_CAMPAIGN_WAVES).toBe(8);
    expect(CAMPAIGN_WAVES).toBe(12);
    expect(getCampaignWaves('steam_demo')).toBe(8);
    expect(getCampaignWaves('steam_premium')).toBe(12);
    expect(getAvailableModuleKinds('steam_demo')).toEqual(DEMO_MODULE_KINDS);
    expect(DEMO_MODULE_KINDS.length).toBe(8);

    // Attempting to start Demo at Ascension 3 clamps cleanly to A0, with isAdEnabled === false
    let demoState = createGameState({
      edition: 'steam_demo',
      difficulty: 3,
      startInTitle: false,
      seed: 77777,
    });
    expect(demoState.isAdEnabled).toBe(false);
    expect(demoState.difficulty).toBe(0);

    // Reroll shop 15 times on Wave 2 and confirm ONLY DEMO_MODULE_KINDS appear
    demoState = { ...demoState, wave: 2, credits: 500 };
    for (let i = 0; i < 15; i += 1) {
      demoState = applyGameAction(demoState, { type: 'REROLL_SHOP' });
      for (const offer of demoState.shop) {
        expect(DEMO_MODULE_KINDS.includes(offer.kind), `Unexpected full-only module in Demo: ${offer.kind}`).toBe(true);
      }
    }

    // Clearing Wave 8 in steam_demo immediately transitions to victory (not draft), and blocks CONTINUE_ENDLESS
    const clearedW8 = stepGame(
      {
        ...demoState,
        phase: 'combat',
        wave: 8,
        spawnQueue: [],
        enemies: [],
      },
      100,
    );
    expect(clearedW8.phase).toBe('victory');
    const triedEndless = applyGameAction(clearedW8, { type: 'CONTINUE_ENDLESS' });
    expect(triedEndless.phase).toBe('victory');
    expect(triedEndless.endless).toBe(false);

    // Save v2 written in steam_demo deserializes seamlessly for steam_premium carryover
    const encoded = serializeSaveSlot('slot-1', clearedW8.progress, null, '2026-12-18T12:00:00.000Z');
    const restored = deserializeSaveSlot(encoded, 'slot-1');
    expect(restored.progress.totalChips).toBe(clearedW8.progress.totalChips);
    expect(restored.progress.bestWave).toBe(8);
  });

  it('guarantees zero hardcoded ad copy strings inside packages/core/src and packages/engine/src', () => {
    const forbidden = /(看广告|激励视频|createRewardedVideoAd|adUnitId|Watch Ad|Rewarded Video)/;
    for (const dir of ['packages/core/src', 'packages/engine/src']) {
      for (const file of collectTsFiles(path.join(repoRoot, dir))) {
        const text = fs.readFileSync(file, 'utf8');
        expect(forbidden.test(text), `Forbidden ad string found in ${file}`).toBe(false);
      }
    }
  });

  it('keeps all 20 canonical ACHIEVEMENT_CATALOG IDs mapped 1-to-1 in Tauri steam.rs', () => {
    const steamRsPath = path.join(repoRoot, 'packages/platform-steam/src-tauri/src/steam.rs');
    const steamRs = fs.readFileSync(steamRsPath, 'utf8');
    expect(ACHIEVEMENT_CATALOG.length).toBe(20);
    for (const ach of ACHIEVEMENT_CATALOG) {
      expect(
        steamRs.includes(`"${ach.id}" => "ACH_`),
        `Missing Steamworks achievement mapping in steam.rs for "${ach.id}"`,
      ).toBe(true);
    }
  });
});
