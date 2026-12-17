import {
  ACHIEVEMENT_CATALOG,
  getTechNode,
} from './catalog.js';
import type {
  EnemyKind,
  GameState,
  MetaBonuses,
  ModuleKind,
  PersistentProgress,
  TechBranch,
} from './types.js';

export const SAVE_SCHEMA_VERSION = 2;
export const SAVE_SLOTS = ['slot-1', 'slot-2', 'slot-3'] as const;
export type SaveSlotId = (typeof SAVE_SLOTS)[number];

export interface SaveSlotPayload {
  readonly schemaVersion: number;
  readonly slotId: SaveSlotId;
  readonly updatedAtIso: string;
  readonly progress: PersistentProgress;
  readonly activeRun: GameState | null;
}

export function createDefaultProgress(): PersistentProgress {
  return {
    bestWave: 0,
    bestScore: 0,
    totalChips: 0,
    runsCompleted: 0,
    maxAscensionUnlocked: 0,
    dailyBestScores: {},
    techLevels: {
      firepower: 0,
      economy: 0,
      shield: 0,
      engineering: 0,
    },
    achievements: [],
    codex: {
      modulesSeen: ['laser'],
      protocolsSeen: [],
      enemiesDefeated: [],
    },
  };
}

export function normalizeProgress(raw?: Partial<PersistentProgress> | null): PersistentProgress {
  const base = createDefaultProgress();
  if (!raw) return base;
  return {
    bestWave: Number(raw.bestWave) || 0,
    bestScore: Number(raw.bestScore) || 0,
    totalChips: Math.max(0, Number(raw.totalChips) || 0),
    runsCompleted: Math.max(0, Number(raw.runsCompleted) || 0),
    maxAscensionUnlocked: Math.max(0, Math.min(4, Number(raw.maxAscensionUnlocked) || 0)),
    dailyBestScores:
      raw.dailyBestScores && typeof raw.dailyBestScores === 'object' ? { ...raw.dailyBestScores } : {},
    techLevels: {
      firepower: Math.max(0, Math.min(4, Number(raw.techLevels?.firepower) || 0)),
      economy: Math.max(0, Math.min(4, Number(raw.techLevels?.economy) || 0)),
      shield: Math.max(0, Math.min(4, Number(raw.techLevels?.shield) || 0)),
      engineering: Math.max(0, Math.min(4, Number(raw.techLevels?.engineering) || 0)),
    },
    achievements: Array.isArray(raw.achievements)
      ? Array.from(new Set(raw.achievements.filter((x): x is string => typeof x === 'string')))
      : [],
    codex: {
      modulesSeen: Array.isArray(raw.codex?.modulesSeen)
        ? (Array.from(new Set(['laser', ...raw.codex.modulesSeen])) as ModuleKind[])
        : ['laser'],
      protocolsSeen: Array.isArray(raw.codex?.protocolsSeen)
        ? Array.from(new Set(raw.codex.protocolsSeen))
        : [],
      enemiesDefeated: Array.isArray(raw.codex?.enemiesDefeated)
        ? (Array.from(new Set(raw.codex.enemiesDefeated)) as EnemyKind[])
        : [],
    },
  };
}

export function computeMetaBonuses(
  techLevels: Readonly<Record<TechBranch, number>>,
): MetaBonuses {
  const fp = Math.max(0, Math.min(4, techLevels.firepower ?? 0));
  const ec = Math.max(0, Math.min(4, techLevels.economy ?? 0));
  const sh = Math.max(0, Math.min(4, techLevels.shield ?? 0));
  const en = Math.max(0, Math.min(4, techLevels.engineering ?? 0));

  const dmgTable = [1.0, 1.06, 1.12, 1.18, 1.25] as const;
  const tier2Table = [0, 0.06, 0.12, 0.12, 0.15] as const;

  return {
    damageMult: dmgTable[fp] ?? 1.0,
    startingCreditsBonus: ec * 2,
    waveRewardBonus: ec >= 4 ? 2 : 0,
    maxHpBonus: sh * 15,
    breakerHealRatio: sh >= 4 ? 0.65 : 0.45,
    tier2ShopBonusChance: tier2Table[en] ?? 0,
    freeStarterOuterCells: en >= 4 ? 2 : en >= 3 ? 1 : 0,
    freeLockUpgrade: en >= 4,
  };
}

export function purchaseTechUpgrade(
  progress: PersistentProgress,
  branch: TechBranch,
): { readonly progress: PersistentProgress; readonly purchased: boolean } {
  const currentTier = progress.techLevels[branch] ?? 0;
  if (currentTier >= 4) {
    return { progress, purchased: false };
  }
  const nextNode = getTechNode(branch, currentTier + 1);
  if (!nextNode || progress.totalChips < nextNode.cost) {
    return { progress, purchased: false };
  }

  return {
    purchased: true,
    progress: {
      ...progress,
      totalChips: progress.totalChips - nextNode.cost,
      techLevels: {
        ...progress.techLevels,
        [branch]: currentTier + 1,
      },
    },
  };
}

export function computeDailySeed(dateKey: string): number {
  let hash = 2166136261;
  for (let i = 0; i < dateKey.length; i += 1) {
    hash ^= dateKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return (hash >>> 0) || 20261217;
}

export function recordCodexEntries(
  progress: PersistentProgress,
  add: {
    readonly modules?: readonly ModuleKind[];
    readonly protocols?: readonly string[];
    readonly enemies?: readonly EnemyKind[];
  },
): PersistentProgress {
  let changed = false;
  let modulesSeen = progress.codex.modulesSeen;
  let protocolsSeen = progress.codex.protocolsSeen;
  let enemiesDefeated = progress.codex.enemiesDefeated;

  if (add.modules && add.modules.some((m) => !modulesSeen.includes(m))) {
    modulesSeen = Array.from(new Set([...modulesSeen, ...add.modules]));
    changed = true;
  }
  if (add.protocols && add.protocols.some((p) => !protocolsSeen.includes(p))) {
    protocolsSeen = Array.from(new Set([...protocolsSeen, ...add.protocols]));
    changed = true;
  }
  if (add.enemies && add.enemies.some((e) => !enemiesDefeated.includes(e))) {
    enemiesDefeated = Array.from(new Set([...enemiesDefeated, ...add.enemies]));
    changed = true;
  }

  if (!changed) return progress;
  return {
    ...progress,
    codex: {
      modulesSeen,
      protocolsSeen,
      enemiesDefeated,
    },
  };
}

export function evaluateAchievements(state: GameState): {
  readonly progress: PersistentProgress;
  readonly unlockedIds: readonly string[];
} {
  const already = new Set(state.progress.achievements);
  const newlyUnlocked: string[] = [];

  const check = (id: string, cond: boolean): void => {
    if (cond && !already.has(id)) {
      already.add(id);
      newlyUnlocked.push(id);
    }
  };

  check('first_merge', state.maxMergeTierReached >= 2);
  check('tier3_forge', state.maxMergeTierReached >= 3);
  check('mythic_lv4', state.maxMergeTierReached >= 4);
  check('boss_w4', state.progress.codex.enemiesDefeated.includes('boss_overlord'));
  check('boss_w8', state.progress.codex.enemiesDefeated.includes('boss_bastion'));

  const isCleared = state.phase === 'victory' || (state.endless && state.wave >= 13);
  check('campaign_clear', isCleared);
  check('flawless_clear', isCleared && !state.breakerUsed);
  check('endless_16', state.endless && state.wave >= 16);
  check('endless_20', state.endless && state.wave >= 20);
  check('ascension_1', isCleared && state.difficulty >= 1);
  check('ascension_2', isCleared && state.difficulty >= 2);
  check('ascension_3', isCleared && state.difficulty >= 3);
  check('ascension_4', isCleared && state.difficulty >= 4);
  check('dps_1000', state.peakEstimatedDps >= 1000);
  check('dps_5000', state.peakEstimatedDps >= 5000);
  check('synergy_web', state.peakSynergyLinks >= 10);
  check('rich_50', state.peakCreditsHeld >= 50 || state.credits >= 50);
  check('overload_gambler', isCleared && state.overloadContractsTaken >= 2);
  check('daily_clear', isCleared && state.isDailyChallenge);
  check(
    'tech_maxed',
    Object.values(state.progress.techLevels).some((lvl) => lvl >= 4),
  );

  if (newlyUnlocked.length === 0) {
    return { progress: state.progress, unlockedIds: [] };
  }

  let rewardChips = 0;
  for (const id of newlyUnlocked) {
    const def = ACHIEVEMENT_CATALOG.find((a) => a.id === id);
    if (def) rewardChips += def.rewardChips;
  }

  return {
    unlockedIds: newlyUnlocked,
    progress: {
      ...state.progress,
      totalChips: state.progress.totalChips + rewardChips,
      achievements: [...state.progress.achievements, ...newlyUnlocked],
    },
  };
}

export function serializeSaveSlot(
  slotId: SaveSlotId,
  progress: PersistentProgress,
  activeRun: GameState | null,
  nowIso: string = '2026-12-17T00:00:00.000Z',
): string {
  // Strip transient VFX queues before persisting mid-run save for tiny storage footprint
  const compactRun: GameState | null =
    activeRun && (activeRun.phase === 'prep' || activeRun.phase === 'draft')
      ? {
          ...activeRun,
          beams: [],
          rings: [],
          particles: [],
          floatingNumbers: [],
          audioQueue: [],
          newlyUnlockedAchievements: [],
        }
      : null;

  const payload: SaveSlotPayload = {
    schemaVersion: SAVE_SCHEMA_VERSION,
    slotId,
    updatedAtIso: nowIso,
    progress,
    activeRun: compactRun,
  };
  return JSON.stringify(payload);
}

export function deserializeSaveSlot(
  raw: string | null,
  slotId: SaveSlotId,
): SaveSlotPayload {
  if (!raw) {
    return {
      schemaVersion: SAVE_SCHEMA_VERSION,
      slotId,
      updatedAtIso: '',
      progress: createDefaultProgress(),
      activeRun: null,
    };
  }
  try {
    const parsed = JSON.parse(raw) as Partial<SaveSlotPayload> & Partial<PersistentProgress>;
    // Seamless migration from Phase 2 v1 flat progress JSON!
    if (parsed.schemaVersion === SAVE_SCHEMA_VERSION && parsed.progress) {
      return {
        schemaVersion: SAVE_SCHEMA_VERSION,
        slotId,
        updatedAtIso: typeof parsed.updatedAtIso === 'string' ? parsed.updatedAtIso : '',
        progress: normalizeProgress(parsed.progress),
        activeRun: parsed.activeRun ?? null,
      };
    }
    return {
      schemaVersion: SAVE_SCHEMA_VERSION,
      slotId,
      updatedAtIso: '',
      progress: normalizeProgress(parsed),
      activeRun: null,
    };
  } catch {
    return {
      schemaVersion: SAVE_SCHEMA_VERSION,
      slotId,
      updatedAtIso: '',
      progress: createDefaultProgress(),
      activeRun: null,
    };
  }
}
