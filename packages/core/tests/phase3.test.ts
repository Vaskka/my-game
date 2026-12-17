import { describe, expect, it } from 'vitest';
import {
  ACHIEVEMENT_CATALOG,
  applyGameAction,
  cellIndex,
  computeBoardSynergies,
  computeDailySeed,
  computeGameChecksum,
  createDefaultProgress,
  createGameState,
  deserializeSaveSlot,
  ENEMY_KINDS,
  getBossKindForWave,
  MODULE_KINDS,
  PROTOCOL_CATALOG,
  purchaseTechUpgrade,
  SAVE_SCHEMA_VERSION,
  serializeSaveSlot,
  stepGame,
  TECH_TREE_CATALOG,
  validateGameState,
} from '../src/index.js';

describe('Phase 3 Full Content: 12 modules, 36 protocols, 16 enemies, meta & saves', () => {
  it('meets exact Phase 3 GDD content counts and data integrity', () => {
    expect(MODULE_KINDS.length).toBe(12);
    expect(PROTOCOL_CATALOG.length).toBe(36);
    expect(ENEMY_KINDS.length).toBe(16);
    expect(TECH_TREE_CATALOG.length).toBe(16);
    expect(ACHIEVEMENT_CATALOG.length).toBe(20);

    const uniqueProtoIds = new Set(PROTOCOL_CATALOG.map((p) => p.id));
    expect(uniqueProtoIds.size).toBe(36);

    const uniqueAchIds = new Set(ACHIEVEMENT_CATALOG.map((a) => a.id));
    expect(uniqueAchIds.size).toBe(20);

    expect(getBossKindForWave(4)).toBe('boss_overlord');
    expect(getBossKindForWave(8)).toBe('boss_bastion');
    expect(getBossKindForWave(12)).toBe('boss_prism');
    expect(getBossKindForWave(16)).toBe('boss_phantom');
    expect(getBossKindForWave(20)).toBe('boss_singularity');
  });

  it('Relay module echoes adjacent Prism & Overclock bonuses across tiles onto connected weapons', () => {
    let state = createGameState({ seed: 9001, startInTitle: false, ignoreMetaBonuses: true });
    // Starter Laser is at (2, 1). Place Relay at (1, 1) and Prism at (1, 2).
    // Prism is NOT adjacent to Laser directly, only adjacent to Relay!
    const relayMod = {
      id: 100,
      kind: 'relay' as const,
      tier: 2 as const,
      col: 1,
      row: 1,
      cooldownMs: 0,
      aimAngle: 0,
      chargeCount: 0,
      bonusDamagePct: 0,
      lastFiredMs: 0,
      mergeFlashMs: 0,
      totalDamageDealt: 0,
    };
    const prismMod = {
      id: 101,
      kind: 'prism' as const,
      tier: 1 as const,
      col: 1,
      row: 2,
      cooldownMs: 0,
      aimAngle: 0,
      chargeCount: 0,
      bonusDamagePct: 0,
      lastFiredMs: 0,
      mergeFlashMs: 0,
      totalDamageDealt: 0,
    };
    const grid = state.grid.map((c) => {
      if (c.col === 1 && c.row === 1) return { ...c, module: relayMod };
      if (c.col === 1 && c.row === 2) return { ...c, module: prismMod };
      return c;
    });
    state = { ...state, grid };

    const syn = computeBoardSynergies(state);
    const laserStats = syn.statsByCell.get(cellIndex(2, 1))!;
    // Relay Lv.2 echoes Prism Lv.1 (+1 split) onto Laser!
    expect(laserStats.multiTargets).toBeGreaterThanOrEqual(2);
    expect(laserStats.incomingLinks.some((l) => l.kind === 'relay')).toBe(true);
  });

  it('produces bit-for-bit identical combat outcomes in headless mode vs visual mode', () => {
    const run = (headless: boolean) => {
      let s = createGameState({
        seed: 55555,
        edition: 'steam_premium',
        startInTitle: false,
        ignoreMetaBonuses: true,
      });
      s = applyGameAction(s, { type: 'BUY_AND_PLACE', offerId: s.shop[0]!.offerId, col: 2, row: 1 });
      s = applyGameAction(s, { type: 'BUY_AND_PLACE', offerId: s.shop[1]!.offerId, col: 1, row: 1 });
      s = applyGameAction(s, { type: 'START_WAVE' });
      let guard = 0;
      while (s.phase === 'combat' && guard < 2000) {
        s = stepGame(s, 33.333, { headless });
        expect(validateGameState(s)).toEqual([]);
        guard += 1;
      }
      return s;
    };

    const visual = run(false);
    const headless = run(true);
    expect(visual.phase).toBe('draft');
    expect(headless.phase).toBe('draft');
    expect(computeGameChecksum(visual)).toBe(computeGameChecksum(headless));
    expect(visual.totalKills).toBe(headless.totalKills);
    expect(visual.score).toBe(headless.score);
    expect(visual.credits).toBe(headless.credits);
  });

  it('supports Tech Tree upgrades, Daily Seed determinism, and Versioned Multi-Slot Save migration', () => {
    let progress = { ...createDefaultProgress(), totalChips: 600 };
    const buy1 = purchaseTechUpgrade(progress, 'firepower');
    expect(buy1.purchased).toBe(true);
    expect(buy1.progress.techLevels.firepower).toBe(1);
    expect(buy1.progress.totalChips).toBe(560);

    const buy2 = purchaseTechUpgrade(buy1.progress, 'economy');
    expect(buy2.purchased).toBe(true);
    progress = buy2.progress;

    const seededRun = createGameState({
      startInTitle: false,
      isDailyChallenge: true,
      dailyDateKey: '2026-12-17',
      progress,
    });
    expect(seededRun.seed).toBe(computeDailySeed('2026-12-17'));
    expect(seededRun.credits).toBe(14); // 12 base + 2 from economy tier 1
    expect(seededRun.metaBonuses.damageMult).toBeCloseTo(1.06, 4);

    // Serialize & deserialize v2 save slot with active run
    const encoded = serializeSaveSlot('slot-2', progress, seededRun, '2026-12-17T12:00:00.000Z');
    const restored = deserializeSaveSlot(encoded, 'slot-2');
    expect(restored.schemaVersion).toBe(SAVE_SCHEMA_VERSION);
    expect(restored.progress.techLevels.firepower).toBe(1);
    expect(restored.activeRun?.wave).toBe(1);
    expect(restored.activeRun?.credits).toBe(14);

    // Migrate Phase 2 v1 flat save cleanly
    const legacyV1 = JSON.stringify({ bestWave: 9, bestScore: 12345, totalChips: 180, runsCompleted: 1 });
    const migrated = deserializeSaveSlot(legacyV1, 'slot-1');
    expect(migrated.progress.bestWave).toBe(9);
    expect(migrated.progress.totalChips).toBe(180);
    expect(migrated.activeRun).toBeNull();
  });
});
