import { COMPILE_ALLOW_ADS, type EditionType } from '../platform.js';
import { SeededRng } from '../rng.js';
import {
  ACHIEVEMENT_CATALOG,
  BALANCE_CONFIG,
  buildWaveSpawns,
  computeEnemyHpScale,
  ENEMY_CATALOG,
  getAscensionDef,
  getAvailableModuleKinds,
  getCampaignWaves,
  getExpandCellCost,
  getModuleSellValue,
  getRerollCost,
  getWaveActiveLanes,
  MODULE_CATALOG,
  PROTOCOL_CATALOG,
} from './catalog.js';
import {
  computeDailySeed,
  computeMetaBonuses,
  evaluateAchievements,
  normalizeProgress,
  purchaseTechUpgrade,
  recordCodexEntries,
} from './meta.js';
import {
  cellIndex,
  computeBoardSynergies,
  getCell,
  getProtocolStacks,
  isCellExpandable,
  ORTHOGONAL_DIRS,
  type BoardSynergySummary,
} from './synergy.js';
import {
  CENTER_COL,
  CENTER_ROW,
  GRID_SIZE,
  MATRIX_HALF_EXTENT,
  MAX_ASCENSION,
  MAX_MODULE_TIER,
  ORBIT_RADIUS,
  SHIELD_RADIUS,
  type AudioCue,
  type BeamFx,
  type EnemyEntity,
  type EnemyKind,
  type FloatingNumberFx,
  type GameAction,
  type GameState,
  type GridCell,
  type ModuleInstance,
  type ModuleKind,
  type ModuleTier,
  type ParticleFx,
  type PersistentProgress,
  type RingFx,
  type ShopOffer,
  type StepGameOptions,
} from './types.js';

const DEFAULT_SEED = 20261217;
const MAX_BEAMS = 52;
const MAX_RINGS = 30;
const MAX_PARTICLES = 120;
const MAX_FLOATING_NUMBERS = 44;

function deterministicHash01(n: number): number {
  const x = Math.imul((n ^ 0x9e3779b9) >>> 0, 2654435761) >>> 0;
  return x / 4294967296;
}

export function cellToWorld(col: number, row: number): { readonly x: number; readonly y: number } {
  const cellSpan = (MATRIX_HALF_EXTENT * 2) / GRID_SIZE;
  return {
    x: -MATRIX_HALF_EXTENT + (col + 0.5) * cellSpan,
    y: -MATRIX_HALF_EXTENT + (row + 0.5) * cellSpan,
  };
}

function createInitialGrid(): GridCell[] {
  const grid: GridCell[] = [];
  for (let row = 0; row < GRID_SIZE; row += 1) {
    for (let col = 0; col < GRID_SIZE; col += 1) {
      const isCore = col === CENTER_COL && row === CENTER_ROW;
      const inInner3x3 = col >= 1 && col <= 3 && row >= 1 && row <= 3;
      grid.push({
        col,
        row,
        isCore,
        unlocked: inInner3x3 && !isCore,
        module: null,
      });
    }
  }
  return grid;
}

function rollShopOffers(
  wave: number,
  rng: SeededRng,
  existing: readonly ShopOffer[],
  startOfferId: number,
  keepLocked: boolean,
  tier2BonusChance: number,
  edition: EditionType = 'web_playtest',
): { readonly offers: readonly ShopOffer[]; readonly nextOfferId: number } {
  const offers: ShopOffer[] = [];
  const availableKinds = getAvailableModuleKinds(edition);
  let nextId = startOfferId;

  if (wave === 1 && !keepLocked) {
    const starterKinds: readonly ModuleKind[] = ['laser', 'prism', 'arc'];
    for (const kind of starterKinds) {
      offers.push({
        offerId: nextId,
        kind,
        tier: 1,
        cost: MODULE_CATALOG[kind].cost,
        locked: false,
        purchased: false,
      });
      nextId += 1;
    }
    return { offers, nextOfferId: nextId };
  }

  for (let i = 0; i < 3; i += 1) {
    const prev = existing[i];
    if (keepLocked && prev && prev.locked && !prev.purchased) {
      offers.push(prev);
      continue;
    }
    const kind = rng.pick(availableKinds);
    const baseTier2 = wave >= 5 ? Math.min(0.28, (wave - 4) * 0.04) : 0;
    const tier2Chance = Math.min(0.45, baseTier2 + tier2BonusChance);
    const tier: 1 | 2 = rng.next() < tier2Chance ? 2 : 1;
    const cost = MODULE_CATALOG[kind].cost * (tier === 2 ? 2 : 1);
    offers.push({
      offerId: nextId,
      kind,
      tier,
      cost,
      locked: false,
      purchased: false,
    });
    nextId += 1;
  }

  return { offers, nextOfferId: nextId };
}

function rollDraftProtocols(state: GameState, rng: SeededRng): readonly string[] {
  const eligible = PROTOCOL_CATALOG.filter(
    (p) => (state.activeProtocols[p.id] ?? 0) < p.maxStacks,
  );
  const pool = eligible.length >= 3 ? [...eligible] : [...PROTOCOL_CATALOG];
  const picked: string[] = [];

  for (let i = 0; i < 3 && pool.length > 0; i += 1) {
    const idx = rng.nextInt(0, pool.length - 1);
    const item = pool.splice(idx, 1)[0];
    if (item) picked.push(item.id);
  }
  return picked;
}

function unlockRandomAdjacentOuterCells(
  gridIn: readonly GridCell[],
  count: number,
  rng: SeededRng,
): { readonly grid: readonly GridCell[]; readonly unlockedCount: number } {
  const grid = [...gridIn];
  let unlockedCount = 0;

  for (let i = 0; i < count; i += 1) {
    const candidates = grid.filter((c) => isCellExpandable(grid, c.col, c.row));
    if (candidates.length === 0) break;
    const preferred = candidates.filter((c) =>
      ORTHOGONAL_DIRS.some(([dc, dr]) => getCell(grid, c.col + dc, c.row + dr)?.module !== null),
    );
    const chosen = rng.pick(preferred.length > 0 ? preferred : candidates);
    const idx = cellIndex(chosen.col, chosen.row);
    grid[idx] = { ...chosen, unlocked: true };
    unlockedCount += 1;
  }

  return { grid, unlockedCount };
}

function syncProgressAndAchievements(state: GameState, headless: boolean = false): GameState {
  const syn = computeBoardSynergies(state);
  const peakEstimatedDps = Math.max(state.peakEstimatedDps, syn.totalEstimatedDps);
  const peakSynergyLinks = Math.max(state.peakSynergyLinks, syn.links.length);
  const peakCreditsHeld = Math.max(state.peakCreditsHeld, state.credits);

  const enriched: GameState = {
    ...state,
    peakEstimatedDps,
    peakSynergyLinks,
    peakCreditsHeld,
  };

  if (headless) {
    return enriched;
  }

  const evalRes = evaluateAchievements(enriched);
  if (evalRes.unlockedIds.length === 0) {
    return enriched;
  }

  const firstDef = ACHIEVEMENT_CATALOG.find((a) => a.id === evalRes.unlockedIds[0]);
  return {
    ...enriched,
    progress: evalRes.progress,
    newlyUnlockedAchievements: [...enriched.newlyUnlockedAchievements, ...evalRes.unlockedIds],
    achievementToastText: firstDef
      ? `成就解锁：${firstDef.name} (+${firstDef.rewardChips}芯片)`
      : enriched.achievementToastText,
    achievementToastMs: firstDef ? 2800 : enriched.achievementToastMs,
    audioQueue: [...enriched.audioQueue, { id: 'achievement', pitch: 1.15, volume: 0.4 }],
  };
}

export interface CreateGameOptions {
  readonly seed?: number;
  readonly edition?: EditionType;
  readonly startInTitle?: boolean;
  readonly difficulty?: number;
  readonly isDailyChallenge?: boolean;
  readonly dailyDateKey?: string;
  readonly progress?: Partial<PersistentProgress>;
  readonly ignoreMetaBonuses?: boolean;
}

export function createGameState(opts?: CreateGameOptions): GameState {
  const isDailyChallenge = Boolean(opts?.isDailyChallenge);
  const dailyDateKey = opts?.dailyDateKey ?? '2026-12-17';
  const rawSeed = isDailyChallenge
    ? computeDailySeed(dailyDateKey)
    : (opts?.seed ?? DEFAULT_SEED);
  const seed = (rawSeed >>> 0) || DEFAULT_SEED;
  const edition: EditionType = opts?.edition ?? 'web_playtest';
  const isAdEnabled =
    COMPILE_ALLOW_ADS && (edition === 'wechat_iaa' || edition === 'douyin_iaa');
  const maxAllowedDiff = edition === 'steam_demo' ? 0 : MAX_ASCENSION;
  const difficulty = Math.max(0, Math.min(maxAllowedDiff, Math.trunc(opts?.difficulty ?? 0)));
  const asc = getAscensionDef(difficulty);

  const progress = normalizeProgress(opts?.progress);
  const metaBonuses = opts?.ignoreMetaBonuses
    ? computeMetaBonuses({ firepower: 0, economy: 0, shield: 0, engineering: 0 })
    : computeMetaBonuses(progress.techLevels);

  const rng = new SeededRng(seed);
  let grid: readonly GridCell[] = createInitialGrid();

  const starterLaser: ModuleInstance = {
    id: 1,
    kind: 'laser',
    tier: 1,
    col: 2,
    row: 1,
    cooldownMs: 0,
    aimAngle: -Math.PI / 2,
    chargeCount: 0,
    bonusDamagePct: 0,
    lastFiredMs: 0,
    mergeFlashMs: 0,
    totalDamageDealt: 0,
  };
  const starterIdx = cellIndex(2, 1);
  grid = grid.map((c, idx) => (idx === starterIdx ? { ...c, module: starterLaser } : c));

  // Engineering tech tree free outer cells at run start
  let expandedOuterCount = 0;
  if (metaBonuses.freeStarterOuterCells > 0) {
    const ext = unlockRandomAdjacentOuterCells(grid, metaBonuses.freeStarterOuterCells, rng);
    grid = ext.grid;
    expandedOuterCount = ext.unlockedCount;
  }

  const rolled = rollShopOffers(1, rng, [], 10, false, metaBonuses.tier2ShopBonusChance, edition);
  const startingHp = Math.max(50, 100 + asc.startingHpOffset + metaBonuses.maxHpBonus);
  const startingCredits = BALANCE_CONFIG.starterCredits + metaBonuses.startingCreditsBonus;

  return {
    seed,
    rngState: rng.getState(),
    edition,
    isAdEnabled,
    phase: opts?.startInTitle ? 'title' : 'prep',
    wave: 1,
    endless: false,
    difficulty,
    isDailyChallenge,
    dailyDateKey,
    tick: 0,
    elapsedMs: 0,
    waveElapsedMs: 0,
    totalCombatMs: 0,
    credits: startingCredits,
    score: 0,
    chipsEarned: 0,
    totalKills: 0,
    totalDamage: 0,
    waveDamage: 0,
    coreHp: startingHp,
    coreMaxHp: startingHp,
    breakerAvailable: true,
    breakerUsed: false,
    wechatReviveUsed: false,
    adChipsDoubled: false,
    grid,
    expandedOuterCount,
    highVoltageUsesLeft: 3,
    overloadContractUsesLeft: 2,
    overloadContractsTaken: 0,
    nextWaveEnemyHpMult: 1,
    activeWaveEnemyHpMult: 1,
    shop: rolled.offers,
    rerollsThisWave: 0,
    activeProtocols: {},
    draftChoices: [],
    enemies: [],
    spawnQueue: [],
    nextSpawnTimerMs: 0,
    nextWaveLanes: getWaveActiveLanes(1),
    orbitAngle: 0,
    waveOrbitCritBonus: 0,
    maxMergeTierReached: 1,
    peakEstimatedDps: 0,
    peakSynergyLinks: 0,
    peakCreditsHeld: startingCredits,
    beams: [],
    rings: [],
    particles: [],
    floatingNumbers: [],
    screenShakeMs: 0,
    screenShakeMag: 0,
    hitstopMs: 0,
    waveBannerText: isDailyChallenge ? `每日同种子挑战 • ${dailyDateKey}` : '',
    waveBannerMs: isDailyChallenge ? 1500 : 0,
    onboardingStep: progress.runsCompleted > 0 || isDailyChallenge || difficulty > 0 ? 3 : 0,
    coachTipText: '',
    coachTipMs: 0,
    achievementToastText: '',
    achievementToastMs: 0,
    newlyUnlockedAchievements: [],
    speedMultiplier: 1,
    hasStartedFirstWave: false,
    nextEntityId: rolled.nextOfferId + 1,
    audioQueue: [],
    metaBonuses,
    progress,
  };
}

function pushAudio(state: GameState, cue: AudioCue): readonly AudioCue[] {
  return [...state.audioQueue, cue];
}

function applySingleProtocol(state: GameState, protocolId: string, rng: SeededRng): GameState {
  const currentStacks = state.activeProtocols[protocolId] ?? 0;
  const nextProtocols: Record<string, number> = {
    ...state.activeProtocols,
    [protocolId]: currentStacks + 1,
  };

  let nextState: GameState = {
    ...state,
    activeProtocols: nextProtocols,
    progress: recordCodexEntries(state.progress, { protocols: [protocolId] }),
  };

  if (protocolId === 'shield_matrix') {
    const newMax = nextState.coreMaxHp + 25;
    nextState = {
      ...nextState,
      coreMaxHp: newMax,
      coreHp: Math.min(newMax, nextState.coreHp + 35),
    };
  } else if (protocolId === 'free_expansion') {
    const res = unlockRandomAdjacentOuterCells(nextState.grid, 2, rng);
    nextState = {
      ...nextState,
      grid: res.grid,
      expandedOuterCount: nextState.expandedOuterCount + res.unlockedCount,
      credits: nextState.credits + 5,
    };
  } else if (protocolId === 'merchant_vip') {
    nextState = { ...nextState, credits: nextState.credits + 7 };
  } else if (protocolId === 'bank_dividend') {
    nextState = { ...nextState, credits: nextState.credits + 6 };
  } else if (protocolId === 'reactive_barrier') {
    const newMax = nextState.coreMaxHp + 15;
    nextState = {
      ...nextState,
      coreMaxHp: newMax,
      coreHp: Math.min(newMax, nextState.coreHp + 15),
    };
  } else if (protocolId === 'breaker_recharge') {
    nextState = {
      ...nextState,
      coreHp: Math.min(nextState.coreMaxHp, nextState.coreHp + 25),
      breakerAvailable: true,
    };
  }

  return nextState;
}

function finishDraftIntoNextPrep(state: GameState, rng: SeededRng): GameState {
  const nextWave = state.wave + 1;
  const summary = computeBoardSynergies(state);
  const interestStacks = getProtocolStacks(state, 'compound_interest');
  const interest =
    interestStacks > 0
      ? Math.min(14 * interestStacks, Math.floor(state.credits * 0.16 * interestStacks))
      : 0;
  const vipBonus = getProtocolStacks(state, 'merchant_vip') * 5;

  const waveReward =
    BALANCE_CONFIG.baseWaveReward +
    state.wave +
    state.metaBonuses.waveRewardBonus +
    summary.totalBankYield +
    interest +
    vipBonus;

  const rolled = rollShopOffers(
    nextWave,
    rng,
    state.shop,
    state.nextEntityId,
    true,
    state.metaBonuses.tier2ShopBonusChance,
    state.edition,
  );

  const next: GameState = {
    ...state,
    rngState: rng.getState(),
    phase: 'prep',
    wave: nextWave,
    credits: state.credits + waveReward,
    shop: rolled.offers,
    rerollsThisWave: 0,
    draftChoices: [],
    nextWaveLanes: getWaveActiveLanes(nextWave),
    waveElapsedMs: 0,
    waveDamage: 0,
    waveOrbitCritBonus: 0,
    nextEntityId: rolled.nextOfferId + 1,
    waveBannerText: nextWave % 4 === 0 ? `第 ${nextWave} 波 • BOSS 来袭警告` : `第 ${nextWave} 波 • 布阵阶段`,
    waveBannerMs: 1400,
    audioQueue: pushAudio(state, { id: 'click', pitch: 1.1 }),
  };

  return syncProgressAndAchievements(next);
}

export function applyGameAction(state: GameState, action: GameAction): GameState {
  if (COMPILE_ALLOW_ADS) {
    if (action.type === 'WECHAT_AD_EXPAND') {
      if (state.phase !== 'prep' || !state.isAdEnabled || state.highVoltageUsesLeft <= 0) {
        return state;
      }
      const rng = SeededRng.fromState(state.rngState);
      const res = unlockRandomAdjacentOuterCells(state.grid, 2, rng);
      if (res.unlockedCount === 0) return state;
      return {
        ...state,
        rngState: rng.getState(),
        grid: res.grid,
        expandedOuterCount: state.expandedOuterCount + res.unlockedCount,
        highVoltageUsesLeft: state.highVoltageUsesLeft - 1,
        audioQueue: pushAudio(state, { id: 'expand', pitch: 1.25 }),
      };
    }
    if (action.type === 'WECHAT_AD_TAKE_ALL_PROTOCOLS') {
      if (state.phase !== 'draft' || !state.isAdEnabled || state.overloadContractUsesLeft <= 0) {
        return state;
      }
      const rng = SeededRng.fromState(state.rngState);
      let nextState: GameState = {
        ...state,
        overloadContractUsesLeft: state.overloadContractUsesLeft - 1,
        overloadContractsTaken: state.overloadContractsTaken + 1,
      };
      for (const pid of state.draftChoices) {
        nextState = applySingleProtocol(nextState, pid, rng);
      }
      return finishDraftIntoNextPrep(nextState, rng);
    }
    if (action.type === 'WECHAT_AD_REVIVE') {
      if (state.phase !== 'gameover' || !state.isAdEnabled || state.wechatReviveUsed) {
        return state;
      }
      return {
        ...state,
        phase: 'combat',
        coreHp: state.coreMaxHp,
        wechatReviveUsed: true,
        enemies: state.enemies.filter((e) => e.isBoss),
        waveBannerText: '紧急护盾重启 • 满血再战!',
        waveBannerMs: 1300,
        audioQueue: pushAudio(state, { id: 'breaker', pitch: 1.2 }),
      };
    }
    if (action.type === 'WECHAT_AD_DOUBLE_CHIPS') {
      if (
        (state.phase !== 'victory' && state.phase !== 'gameover') ||
        !state.isAdEnabled ||
        state.adChipsDoubled ||
        state.chipsEarned <= 0
      ) {
        return state;
      }
      const bonus = state.chipsEarned;
      return {
        ...state,
        chipsEarned: state.chipsEarned + bonus,
        adChipsDoubled: true,
        progress: {
          ...state.progress,
          totalChips: state.progress.totalChips + bonus,
        },
        audioQueue: pushAudio(state, { id: 'achievement', pitch: 1.15 }),
      };
    }
  }

  switch (action.type) {
    case 'DRAIN_AUDIO': {
      if (state.audioQueue.length === 0) return state;
      return { ...state, audioQueue: [] };
    }

    case 'DRAIN_ACHIEVEMENTS': {
      if (state.newlyUnlockedAchievements.length === 0) return state;
      return { ...state, newlyUnlockedAchievements: [] };
    }

    case 'SKIP_ONBOARDING': {
      return { ...state, onboardingStep: 3, coachTipText: '', coachTipMs: 0 };
    }

    case 'RETURN_TO_TITLE': {
      return { ...state, phase: 'title' };
    }

    case 'SET_DIFFICULTY': {
      const cap = state.edition === 'steam_demo' ? 0 : Math.min(state.progress.maxAscensionUnlocked, MAX_ASCENSION);
      const clamped = Math.max(0, Math.min(cap, Math.trunc(action.difficulty)));
      return {
        ...state,
        difficulty: clamped,
        audioQueue: pushAudio(state, { id: 'click', pitch: 1 + clamped * 0.08 }),
      };
    }

    case 'BUY_TECH_NODE': {
      const res = purchaseTechUpgrade(state.progress, action.branch);
      if (!res.purchased) {
        return { ...state, audioQueue: pushAudio(state, { id: 'error', pitch: 0.7 }) };
      }
      const nextBonuses = computeMetaBonuses(res.progress.techLevels);
      const updated: GameState = {
        ...state,
        progress: res.progress,
        metaBonuses: nextBonuses,
        audioQueue: pushAudio(state, { id: 'merge', pitch: 1.15 }),
      };
      return syncProgressAndAchievements(updated);
    }

    case 'START_RUN': {
      const nextSeed = action.seed ?? ((state.seed + 104729) >>> 0);
      return createGameState({
        seed: nextSeed,
        edition: state.edition,
        startInTitle: false,
        difficulty: action.difficulty ?? state.difficulty,
        isDailyChallenge: Boolean(action.isDailyChallenge),
        ...(action.dailyDateKey !== undefined ? { dailyDateKey: action.dailyDateKey } : {}),
        progress: state.progress,
      });
    }

    case 'SET_SPEED': {
      return {
        ...state,
        speedMultiplier: action.speed,
        audioQueue: pushAudio(state, { id: 'click', pitch: action.speed === 2 ? 1.25 : 0.95 }),
      };
    }

    case 'TOGGLE_LOCK_OFFER': {
      if (state.phase !== 'prep' && state.phase !== 'combat') return state;
      const shop = state.shop.map((o) =>
        o.offerId === action.offerId && !o.purchased ? { ...o, locked: !o.locked } : o,
      );
      return { ...state, shop, audioQueue: pushAudio(state, { id: 'click', pitch: 1.15 }) };
    }

    case 'REROLL_SHOP': {
      if (state.phase !== 'prep') return state;
      const useAd = Boolean(action.viaAd && state.isAdEnabled);
      const tierDiscount = getProtocolStacks(state, 'tier_discount');
      const cost = useAd ? 0 : getRerollCost(state.rerollsThisWave, state.difficulty, tierDiscount);
      if (state.credits < cost) {
        return { ...state, audioQueue: pushAudio(state, { id: 'error', pitch: 0.7 }) };
      }
      const rng = SeededRng.fromState(state.rngState);
      const rolled = rollShopOffers(
        state.wave,
        rng,
        state.shop,
        state.nextEntityId,
        true,
        state.metaBonuses.tier2ShopBonusChance,
        state.edition,
      );
      return {
        ...state,
        rngState: rng.getState(),
        credits: state.credits - cost,
        shop: rolled.offers,
        rerollsThisWave: state.rerollsThisWave + 1,
        nextEntityId: rolled.nextOfferId + 1,
        audioQueue: pushAudio(state, { id: 'click', pitch: 1.05 }),
      };
    }

    case 'UNLOCK_CELL': {
      if (state.phase !== 'prep') return state;
      if (!isCellExpandable(state.grid, action.col, action.row)) {
        return { ...state, audioQueue: pushAudio(state, { id: 'error', pitch: 0.7 }) };
      }
      const cost = getExpandCellCost(state.expandedOuterCount);
      if (state.credits < cost) {
        return { ...state, audioQueue: pushAudio(state, { id: 'error', pitch: 0.7 }) };
      }
      const idx = cellIndex(action.col, action.row);
      const target = state.grid[idx]!;
      const grid = state.grid.map((c, i) => (i === idx ? { ...target, unlocked: true } : c));
      const world = cellToWorld(action.col, action.row);
      const ring: RingFx = {
        id: state.nextEntityId,
        x: world.x,
        y: world.y,
        radius: 0.02,
        maxRadius: 0.14,
        color: '#38BDF8',
        ttlMs: 360,
        maxTtlMs: 360,
      };
      return {
        ...state,
        grid,
        credits: state.credits - cost,
        expandedOuterCount: state.expandedOuterCount + 1,
        rings: [...state.rings.slice(-(MAX_RINGS - 1)), ring],
        nextEntityId: state.nextEntityId + 1,
        audioQueue: pushAudio(state, { id: 'expand', pitch: 1.1 }),
      };
    }

    case 'HIGH_VOLTAGE_EXPAND': {
      if (state.phase !== 'prep' || state.isAdEnabled || state.highVoltageUsesLeft <= 0) {
        return state;
      }
      const rng = SeededRng.fromState(state.rngState);
      const res = unlockRandomAdjacentOuterCells(state.grid, 2, rng);
      if (res.unlockedCount === 0) {
        return { ...state, audioQueue: pushAudio(state, { id: 'error', pitch: 0.7 }) };
      }
      return {
        ...state,
        rngState: rng.getState(),
        grid: res.grid,
        expandedOuterCount: state.expandedOuterCount + res.unlockedCount,
        highVoltageUsesLeft: state.highVoltageUsesLeft - 1,
        nextWaveEnemyHpMult: Number((state.nextWaveEnemyHpMult + 0.15).toFixed(2)),
        waveBannerText: `高压扩容 +${res.unlockedCount} 格（下波敌血 +15%）`,
        waveBannerMs: 1300,
        audioQueue: pushAudio(state, { id: 'expand', pitch: 1.25 }),
      };
    }

    case 'BUY_AND_PLACE': {
      if (state.phase !== 'prep') return state;
      const offer = state.shop.find((o) => o.offerId === action.offerId && !o.purchased);
      if (!offer || state.credits < offer.cost) {
        return { ...state, audioQueue: pushAudio(state, { id: 'error', pitch: 0.7 }) };
      }
      const cell = getCell(state.grid, action.col, action.row);
      if (!cell || !cell.unlocked || cell.isCore) {
        return { ...state, audioQueue: pushAudio(state, { id: 'error', pitch: 0.7 }) };
      }

      const idx = cellIndex(action.col, action.row);
      const world = cellToWorld(action.col, action.row);
      let nextModule: ModuleInstance;
      let isMerge = false;
      let bonusCredits = 0;

      if (cell.module === null) {
        nextModule = {
          id: state.nextEntityId,
          kind: offer.kind,
          tier: offer.tier,
          col: action.col,
          row: action.row,
          cooldownMs: 0,
          aimAngle: -Math.PI / 2,
          chargeCount: 0,
          bonusDamagePct: 0,
          lastFiredMs: 0,
          mergeFlashMs: 220,
          totalDamageDealt: 0,
        };
      } else if (
        cell.module.kind === offer.kind &&
        cell.module.tier === offer.tier &&
        cell.module.tier < MAX_MODULE_TIER
      ) {
        isMerge = true;
        const rapidMergeStacks = getProtocolStacks(state, 'rapid_merge');
        bonusCredits = rapidMergeStacks * 3;
        nextModule = {
          ...cell.module,
          tier: (cell.module.tier + 1) as ModuleTier,
          bonusDamagePct: cell.module.bonusDamagePct + rapidMergeStacks * 0.2,
          mergeFlashMs: 360,
        };
      } else {
        return { ...state, audioQueue: pushAudio(state, { id: 'error', pitch: 0.7 }) };
      }

      const grid = state.grid.map((c, i) => (i === idx ? { ...c, module: nextModule } : c));
      const shop = state.shop.map((o) =>
        o.offerId === offer.offerId ? { ...o, purchased: true, locked: false } : o,
      );
      const ring: RingFx = {
        id: state.nextEntityId + 1,
        x: world.x,
        y: world.y,
        radius: 0.02,
        maxRadius: isMerge ? 0.19 : 0.11,
        color: isMerge ? '#F59E0B' : MODULE_CATALOG[offer.kind].color,
        ttlMs: isMerge ? 380 : 240,
        maxTtlMs: isMerge ? 380 : 240,
      };
      const floatLabel: FloatingNumberFx | null = isMerge
        ? {
            id: state.nextEntityId + 2,
            x: world.x,
            y: world.y - 0.04,
            text: `合体 LV.${nextModule.tier}!`,
            color: '#F59E0B',
            scale: 1.25,
            ttlMs: 850,
            maxTtlMs: 850,
          }
        : null;

      const hasAdjacentWeapon = ORTHOGONAL_DIRS.some(([dc, dr]) => {
        const nb = getCell(grid, action.col + dc, action.row + dr);
        return nb?.module
          ? MODULE_CATALOG[nb.module.kind].category === 'weapon' || nb.module.kind === 'relay'
          : false;
      });
      const isNonBankSupport =
        MODULE_CATALOG[offer.kind].category === 'support' &&
        offer.kind !== 'bank' &&
        offer.kind !== 'gravity';

      let onboardingStep = state.onboardingStep;
      let coachTipText = state.coachTipText;
      let coachTipMs = state.coachTipMs;

      if (isMerge) {
        coachTipText = `合体成功！${MODULE_CATALOG[offer.kind].name} 升至 LV.${nextModule.tier}，伤害暴涨！`;
        coachTipMs = 2800;
        if (onboardingStep === 0) onboardingStep = 1;
      } else if (isNonBankSupport && !hasAdjacentWeapon) {
        coachTipText = `提示：${MODULE_CATALOG[offer.kind].name}是辅助模块，需紧邻【武器】上下左右才能连线生效！`;
        coachTipMs = 3800;
      } else if (isNonBankSupport && hasAdjacentWeapon) {
        coachTipText = `连线激活！${MODULE_CATALOG[offer.kind].name}已为相邻武器提供强力增幅！`;
        coachTipMs = 2800;
        if (onboardingStep <= 1) onboardingStep = 2;
      } else if (onboardingStep === 0 && offer.kind === 'laser') {
        coachTipText = '小提示：把两个【激光L1】拖到一起可以直接合体升阶成【激光L2】！';
        coachTipMs = 3400;
      }

      const nextState: GameState = {
        ...state,
        grid,
        shop,
        credits: state.credits - offer.cost + bonusCredits,
        maxMergeTierReached: Math.max(state.maxMergeTierReached, nextModule.tier) as ModuleTier,
        rings: [...state.rings.slice(-(MAX_RINGS - 1)), ring],
        floatingNumbers: floatLabel
          ? [...state.floatingNumbers.slice(-(MAX_FLOATING_NUMBERS - 1)), floatLabel]
          : state.floatingNumbers,
        onboardingStep,
        coachTipText,
        coachTipMs,
        progress: recordCodexEntries(state.progress, { modules: [offer.kind] }),
        nextEntityId: state.nextEntityId + 3,
        audioQueue: pushAudio(state, {
          id: isMerge ? 'merge' : 'buy',
          pitch: isMerge ? 1 + (nextModule.tier - 1) * 0.15 : 1,
        }),
      };

      return syncProgressAndAchievements(nextState);
    }

    case 'MOVE_OR_MERGE': {
      if (state.phase !== 'prep') return state;
      if (action.fromCol === action.toCol && action.fromRow === action.toRow) return state;

      const fromCell = getCell(state.grid, action.fromCol, action.fromRow);
      const toCell = getCell(state.grid, action.toCol, action.toRow);
      if (!fromCell?.module || !toCell || !toCell.unlocked || toCell.isCore) {
        return { ...state, audioQueue: pushAudio(state, { id: 'error', pitch: 0.7 }) };
      }

      const fromIdx = cellIndex(action.fromCol, action.fromRow);
      const toIdx = cellIndex(action.toCol, action.toRow);
      const srcMod = fromCell.module;
      const dstMod = toCell.module;

      if (dstMod && dstMod.kind === srcMod.kind && dstMod.tier === srcMod.tier && dstMod.tier < MAX_MODULE_TIER) {
        const rapidMergeStacks = getProtocolStacks(state, 'rapid_merge');
        const mergedTier = (dstMod.tier + 1) as ModuleTier;
        const merged: ModuleInstance = {
          ...dstMod,
          tier: mergedTier,
          bonusDamagePct: Math.max(dstMod.bonusDamagePct, srcMod.bonusDamagePct) + rapidMergeStacks * 0.2,
          mergeFlashMs: 380,
          totalDamageDealt: dstMod.totalDamageDealt + srcMod.totalDamageDealt,
        };
        const grid = state.grid.map((c, i) => {
          if (i === fromIdx) return { ...c, module: null };
          if (i === toIdx) return { ...c, module: merged };
          return c;
        });
        const world = cellToWorld(action.toCol, action.toRow);
        const ring: RingFx = {
          id: state.nextEntityId,
          x: world.x,
          y: world.y,
          radius: 0.02,
          maxRadius: 0.21,
          color: '#F59E0B',
          ttlMs: 400,
          maxTtlMs: 400,
        };
        const label: FloatingNumberFx = {
          id: state.nextEntityId + 1,
          x: world.x,
          y: world.y - 0.04,
          text: mergedTier === 4 ? '神话过载 LV.4!' : `合体 LV.${mergedTier}!`,
          color: mergedTier === 4 ? '#A78BFA' : '#F59E0B',
          scale: mergedTier === 4 ? 1.45 : 1.25,
          ttlMs: 900,
          maxTtlMs: 900,
        };
        const nextState: GameState = {
          ...state,
          grid,
          credits: state.credits + rapidMergeStacks * 3,
          maxMergeTierReached: Math.max(state.maxMergeTierReached, mergedTier) as ModuleTier,
          rings: [...state.rings.slice(-(MAX_RINGS - 1)), ring],
          floatingNumbers: [...state.floatingNumbers.slice(-(MAX_FLOATING_NUMBERS - 1)), label],
          screenShakeMs: mergedTier >= 3 ? 160 : 80,
          screenShakeMag: mergedTier >= 3 ? 4 : 2,
          onboardingStep: state.onboardingStep === 0 ? 1 : state.onboardingStep,
          coachTipText: `合体成功！${MODULE_CATALOG[merged.kind].name} 升至 LV.${mergedTier}，战力暴涨！`,
          coachTipMs: 2800,
          nextEntityId: state.nextEntityId + 2,
          audioQueue: pushAudio(state, { id: 'merge', pitch: 1 + (mergedTier - 1) * 0.16 }),
        };
        return syncProgressAndAchievements(nextState);
      }

      const grid = state.grid.map((c, i) => {
        if (i === fromIdx) {
          return {
            ...c,
            module: dstMod ? { ...dstMod, col: action.fromCol, row: action.fromRow } : null,
          };
        }
        if (i === toIdx) {
          return {
            ...c,
            module: { ...srcMod, col: action.toCol, row: action.toRow, mergeFlashMs: 140 },
          };
        }
        return c;
      });

      const isNonBankSupportMoved =
        MODULE_CATALOG[srcMod.kind].category === 'support' &&
        srcMod.kind !== 'bank' &&
        srcMod.kind !== 'gravity';
      const movedHasAdjWeapon = ORTHOGONAL_DIRS.some(([dc, dr]) => {
        const nb = getCell(grid, action.toCol + dc, action.toRow + dr);
        return nb?.module
          ? MODULE_CATALOG[nb.module.kind].category === 'weapon' || nb.module.kind === 'relay'
          : false;
      });
      const nextOnboardingStep =
        isNonBankSupportMoved && movedHasAdjWeapon && state.onboardingStep <= 1
          ? 2
          : state.onboardingStep;
      const coachTipText =
        isNonBankSupportMoved && !movedHasAdjWeapon
          ? `提示：${MODULE_CATALOG[srcMod.kind].name}需紧邻【武器】上下左右才能连线生效！`
          : isNonBankSupportMoved && movedHasAdjWeapon
            ? `连线激活！${MODULE_CATALOG[srcMod.kind].name}正在增幅相邻武器！`
            : state.coachTipText;
      const coachTipMs = isNonBankSupportMoved ? 3000 : state.coachTipMs;

      return syncProgressAndAchievements({
        ...state,
        grid,
        onboardingStep: nextOnboardingStep,
        coachTipText,
        coachTipMs,
        audioQueue: pushAudio(state, { id: 'click', pitch: 1.08 }),
      });
    }

    case 'SELL_MODULE': {
      if (state.phase !== 'prep') return state;
      const cell = getCell(state.grid, action.col, action.row);
      if (!cell?.module) return state;
      const tierDiscount = getProtocolStacks(state, 'tier_discount');
      const refund = getModuleSellValue(cell.module.kind, cell.module.tier, tierDiscount);
      const idx = cellIndex(action.col, action.row);
      const grid = state.grid.map((c, i) => (i === idx ? { ...c, module: null } : c));
      const world = cellToWorld(action.col, action.row);
      const label: FloatingNumberFx = {
        id: state.nextEntityId,
        x: world.x,
        y: world.y,
        text: `+${refund}⚡`,
        color: '#FACC15',
        scale: 1.05,
        ttlMs: 650,
        maxTtlMs: 650,
      };
      return {
        ...state,
        grid,
        credits: state.credits + refund,
        floatingNumbers: [...state.floatingNumbers.slice(-(MAX_FLOATING_NUMBERS - 1)), label],
        nextEntityId: state.nextEntityId + 1,
        audioQueue: pushAudio(state, { id: 'sell', pitch: 0.95 }),
      };
    }

    case 'START_WAVE': {
      if (state.phase !== 'prep') return state;
      const rng = SeededRng.fromState(state.rngState);
      const spawnQueue = buildWaveSpawns(state.wave, state.difficulty, rng);
      const firstDelay = spawnQueue[0]?.delayMs ?? 0;

      return {
        ...state,
        rngState: rng.getState(),
        phase: 'combat',
        hasStartedFirstWave: true,
        onboardingStep: 3,
        coachTipText: '',
        coachTipMs: 0,
        activeWaveEnemyHpMult: state.nextWaveEnemyHpMult,
        nextWaveEnemyHpMult: 1,
        enemies: [],
        spawnQueue,
        nextSpawnTimerMs: firstDelay,
        waveElapsedMs: 0,
        waveDamage: 0,
        waveOrbitCritBonus: 0,
        waveBannerText:
          state.wave % 4 === 0 ? `BOSS 波次 ${state.wave} 启动!` : `第 ${state.wave} 波 • 敌潮来袭`,
        waveBannerMs: 1100,
        audioQueue: pushAudio(state, { id: 'click', pitch: 1.3 }),
      };
    }

    case 'PICK_PROTOCOL': {
      if (state.phase !== 'draft') return state;
      if (!state.draftChoices.includes(action.protocolId)) return state;
      const rng = SeededRng.fromState(state.rngState);
      const applied = applySingleProtocol(state, action.protocolId, rng);
      return finishDraftIntoNextPrep(applied, rng);
    }

    case 'OVERLOAD_TAKE_ALL_PROTOCOLS': {
      if (state.phase !== 'draft' || state.isAdEnabled || state.overloadContractUsesLeft <= 0) {
        return state;
      }
      if (state.coreMaxHp <= 40) {
        return { ...state, audioQueue: pushAudio(state, { id: 'error', pitch: 0.7 }) };
      }
      const rng = SeededRng.fromState(state.rngState);
      const nextMaxHp = Math.max(35, Math.round(state.coreMaxHp * 0.75));
      let nextState: GameState = {
        ...state,
        coreMaxHp: nextMaxHp,
        coreHp: Math.min(nextMaxHp, state.coreHp),
        overloadContractUsesLeft: state.overloadContractUsesLeft - 1,
        overloadContractsTaken: state.overloadContractsTaken + 1,
      };
      for (const pid of state.draftChoices) {
        nextState = applySingleProtocol(nextState, pid, rng);
      }
      const done = finishDraftIntoNextPrep(nextState, rng);
      return {
        ...done,
        waveBannerText: '过载契约达成 • 3 条协议全部激活!',
        waveBannerMs: 1500,
        audioQueue: pushAudio(done, { id: 'merge', pitch: 1.35 }),
      };
    }

    case 'CONTINUE_ENDLESS': {
      if (state.phase !== 'victory' || state.edition === 'steam_demo') return state;
      const rng = SeededRng.fromState(state.rngState);
      const choices = rollDraftProtocols(state, rng);
      return {
        ...state,
        rngState: rng.getState(),
        endless: true,
        phase: 'draft',
        draftChoices: choices,
        waveBannerText: '进入无尽过载模式!',
        waveBannerMs: 1400,
        audioQueue: pushAudio(state, { id: 'merge', pitch: 1.2 }),
      };
    }

    default:
      return state;
  }
}

function spawnEnemyFromEntry(
  id: number,
  kind: EnemyKind,
  lane: 0 | 1 | 2 | 3,
  offset: number,
  hpScale: number,
  speedMult: number,
  bossShieldMult: number,
): EnemyEntity {
  const def = ENEMY_CATALOG[kind];
  const edge = 1.02;
  let x = 0;
  let y = 0;
  if (lane === 0) {
    x = offset;
    y = -edge;
  } else if (lane === 1) {
    x = edge;
    y = offset;
  } else if (lane === 2) {
    x = offset;
    y = edge;
  } else {
    x = -edge;
    y = offset;
  }

  const maxHp = Math.max(8, Math.round(def.baseHp * hpScale));
  const shieldScale = def.isBoss ? hpScale * bossShieldMult : hpScale;
  const maxShield = Math.round(def.baseShield * shieldScale);

  const initSpecialMs =
    kind === 'healer'
      ? 2400
      : kind === 'phaser'
        ? 2800
        : kind === 'carrier'
          ? 3200
          : kind === 'boss_overlord'
            ? 4200
            : kind === 'boss_bastion'
              ? 4600
              : kind === 'boss_prism'
                ? 3800
                : kind === 'boss_phantom'
                  ? 3400
                  : kind === 'boss_singularity'
                    ? 3600
                    : 0;

  return {
    id,
    kind,
    isBoss: def.isBoss,
    x,
    y,
    hp: maxHp,
    maxHp,
    shield: maxShield,
    maxShield,
    speed: def.speed * speedMult,
    radius: def.radius,
    reward: def.reward,
    coreDamage: def.coreDamage,
    chillMs: 0,
    chillStacks: 0,
    hitFlashMs: 0,
    orbitHitCooldownMs: 0,
    lane,
    specialCooldownMs: initSpecialMs,
  };
}

function distance(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return Math.sqrt(dx * dx + dy * dy);
}

export function stepGame(state: GameState, rawDtMs: number, opts?: StepGameOptions): GameState {
  if (!Number.isFinite(rawDtMs) || rawDtMs <= 0) {
    return state;
  }
  const headless = Boolean(opts?.headless);
  const baseDt = Math.min(rawDtMs, headless ? 60 : 50);

  if (state.phase !== 'combat') {
    if (headless) {
      return {
        ...state,
        tick: state.tick + 1,
        elapsedMs: state.elapsedMs + baseDt,
      };
    }
    const beams = state.beams
      .map((b) => ({ ...b, ttlMs: b.ttlMs - baseDt }))
      .filter((b) => b.ttlMs > 0);
    const rings = state.rings
      .map((r) => {
        const nextTtl = r.ttlMs - baseDt;
        const progress = 1 - Math.max(0, nextTtl) / r.maxTtlMs;
        return { ...r, ttlMs: nextTtl, radius: r.maxRadius * progress };
      })
      .filter((r) => r.ttlMs > 0);
    const dtSec = baseDt / 1000;
    const particles = state.particles
      .map((p) => ({
        ...p,
        x: p.x + p.vx * dtSec,
        y: p.y + p.vy * dtSec,
        vx: p.vx * 0.94,
        vy: p.vy * 0.94,
        ttlMs: p.ttlMs - baseDt,
      }))
      .filter((p) => p.ttlMs > 0);
    const floatingNumbers = state.floatingNumbers
      .map((f) => ({ ...f, y: f.y - dtSec * 0.14, ttlMs: f.ttlMs - baseDt }))
      .filter((f) => f.ttlMs > 0);
    const grid = state.grid.map((c) =>
      c.module && c.module.mergeFlashMs > 0
        ? { ...c, module: { ...c.module, mergeFlashMs: Math.max(0, c.module.mergeFlashMs - baseDt) } }
        : c,
    );

    return {
      ...state,
      tick: state.tick + 1,
      elapsedMs: state.elapsedMs + baseDt,
      beams,
      rings,
      particles,
      floatingNumbers,
      grid,
      screenShakeMs: Math.max(0, state.screenShakeMs - baseDt),
      waveBannerMs: Math.max(0, state.waveBannerMs - baseDt),
      coachTipMs: Math.max(0, state.coachTipMs - baseDt),
      achievementToastMs: Math.max(0, state.achievementToastMs - baseDt),
    };
  }

  if (!headless && state.hitstopMs > 0) {
    return {
      ...state,
      hitstopMs: Math.max(0, state.hitstopMs - baseDt),
      screenShakeMs: Math.max(0, state.screenShakeMs - baseDt),
      waveBannerMs: Math.max(0, state.waveBannerMs - baseDt),
      achievementToastMs: Math.max(0, state.achievementToastMs - baseDt),
    };
  }

  const dtMs = baseDt * state.speedMultiplier;
  const dtSec = dtMs / 1000;
  const rng = SeededRng.fromState(state.rngState);
  const asc = getAscensionDef(state.difficulty);

  let nextEntityId = state.nextEntityId;
  let credits = state.credits;
  let score = state.score;
  let totalKills = state.totalKills;
  let totalDamage = state.totalDamage;
  let waveDamage = state.waveDamage;
  let coreHp = state.coreHp;
  let breakerAvailable = state.breakerAvailable;
  let breakerUsed = state.breakerUsed;
  let screenShakeMs = headless ? 0 : Math.max(0, state.screenShakeMs - baseDt);
  let screenShakeMag = state.screenShakeMag;
  let hitstopMs = 0;
  let waveBannerText = state.waveBannerText;
  let waveBannerMs = headless ? 0 : Math.max(0, state.waveBannerMs - baseDt);
  let achievementToastMs = headless ? 0 : Math.max(0, state.achievementToastMs - baseDt);
  let waveOrbitCritBonus = state.waveOrbitCritBonus;
  const audioQueue: AudioCue[] = headless ? [] : [...state.audioQueue];

  // Visual buffers (skipped entirely in headless mode for 100k-run speed!)
  const beams: BeamFx[] = headless
    ? []
    : state.beams
        .map((b) => ({ ...b, ttlMs: b.ttlMs - dtMs }))
        .filter((b) => b.ttlMs > 0);
  const rings: RingFx[] = headless
    ? []
    : state.rings
        .map((r) => {
          const nextTtl = r.ttlMs - dtMs;
          const progress = 1 - Math.max(0, nextTtl) / r.maxTtlMs;
          return { ...r, ttlMs: nextTtl, radius: r.maxRadius * progress };
        })
        .filter((r) => r.ttlMs > 0);
  const particles: ParticleFx[] = headless
    ? []
    : state.particles
        .map((p) => ({
          ...p,
          x: p.x + p.vx * dtSec,
          y: p.y + p.vy * dtSec,
          vx: p.vx * 0.94,
          vy: p.vy * 0.94,
          ttlMs: p.ttlMs - dtMs,
        }))
        .filter((p) => p.ttlMs > 0);
  const floatingNumbers: FloatingNumberFx[] = headless
    ? []
    : state.floatingNumbers
        .map((f) => ({ ...f, y: f.y - dtSec * 0.14, ttlMs: f.ttlMs - dtMs }))
        .filter((f) => f.ttlMs > 0);

  let fxSeq = state.tick * 97 + 1;
  const addBeam = (b: Omit<BeamFx, 'id'>): void => {
    if (headless) return;
    beams.push({ ...b, id: fxSeq++ });
    if (beams.length > MAX_BEAMS) beams.shift();
  };
  const addRing = (r: Omit<RingFx, 'id'>): void => {
    if (headless) return;
    rings.push({ ...r, id: fxSeq++ });
    if (rings.length > MAX_RINGS) rings.shift();
  };
  const addBurstParticles = (x: number, y: number, color: string, count: number): void => {
    if (headless) return;
    for (let i = 0; i < count; i += 1) {
      const h1 = deterministicHash01(fxSeq++);
      const h2 = deterministicHash01(fxSeq++);
      const angle = h1 * Math.PI * 2;
      const spd = 0.14 + h2 * 0.4;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        size: 2.2 + h1 * 2.4,
        color,
        ttlMs: 220 + h2 * 180,
        maxTtlMs: 400,
      });
    }
    if (particles.length > MAX_PARTICLES) {
      particles.splice(0, particles.length - MAX_PARTICLES);
    }
  };
  const addFloat = (x: number, y: number, text: string, color: string, scale: number): void => {
    if (headless) return;
    const jitterX = (deterministicHash01(fxSeq++) - 0.5) * 0.05;
    floatingNumbers.push({
      id: fxSeq++,
      x: x + jitterX,
      y,
      text,
      color,
      scale,
      ttlMs: 560,
      maxTtlMs: 560,
    });
    if (floatingNumbers.length > MAX_FLOATING_NUMBERS) floatingNumbers.shift();
  };
  const addAudio = (cue: AudioCue): void => {
    if (!headless) audioQueue.push(cue);
  };

  // Protocols lookup
  const pRefraction = getProtocolStacks(state, 'refraction_cascade');
  const pHighVoltageArc = getProtocolStacks(state, 'high_voltage_arc');
  const pThermalShatter = getProtocolStacks(state, 'thermal_shatter');
  const pOrbitResonance = getProtocolStacks(state, 'orbital_resonance');
  const pChainCapacitor = getProtocolStacks(state, 'chain_capacitor');
  const pGlassCannon = getProtocolStacks(state, 'glass_cannon');
  const pMagneticSalvage = getProtocolStacks(state, 'magnetic_salvage');
  const pDeepFreeze = getProtocolStacks(state, 'deep_freeze');
  const pShieldBreaker = getProtocolStacks(state, 'shield_breaker');
  const pPulseAftershock = getProtocolStacks(state, 'pulse_aftershock');
  const pSiphonOverheal = getProtocolStacks(state, 'siphon_overheal');
  const pGravitySing = getProtocolStacks(state, 'gravity_singularity');
  const pArcOverload = getProtocolStacks(state, 'arc_overload');
  const pExecutioner = getProtocolStacks(state, 'executioner_protocol');
  const pFirstStrike = getProtocolStacks(state, 'first_strike');
  const pReactiveBarrier = getProtocolStacks(state, 'reactive_barrier');
  const pCritCascade = getProtocolStacks(state, 'crit_cascade');
  const pHyperNova = getProtocolStacks(state, 'hyper_nova');

  const synergies: BoardSynergySummary =
    opts?.cachedSynergies && pOrbitResonance === 0
      ? (opts.cachedSynergies as BoardSynergySummary)
      : computeBoardSynergies({
          ...state,
          waveOrbitCritBonus,
        });

  const hpScale = computeEnemyHpScale(state.wave, state.difficulty, state.activeWaveEnemyHpMult);

  // 1. Spawn enemies (avoid cloning spawnQueue unless actually spawning; use fresh mutable enemy copies inside tick!)
  type MutableEnemy = { -readonly [K in keyof EnemyEntity]: EnemyEntity[K] };
  let spawnQueue = state.spawnQueue;
  let nextSpawnTimerMs = state.nextSpawnTimerMs - dtMs;
  const enemies: MutableEnemy[] = state.enemies.map((e) => ({ ...e }));

  if (spawnQueue.length > 0 && nextSpawnTimerMs <= 0) {
    const mutableQueue = [...spawnQueue];
    while (mutableQueue.length > 0 && nextSpawnTimerMs <= 0) {
      const entry = mutableQueue.shift()!;
      enemies.push(
        spawnEnemyFromEntry(
          nextEntityId++,
          entry.kind,
          entry.lane,
          entry.offset,
          hpScale,
          asc.enemySpeedMult,
          asc.bossShieldMult,
        ),
      );
      if (mutableQueue.length > 0) {
        nextSpawnTimerMs += mutableQueue[0]!.delayMs;
      }
    }
    spawnQueue = mutableQueue;
  }

  // 2. Move enemies, process special enemy abilities, & check Core Shield impact
  const leakMult = 1 + pGlassCannon * 0.3;
  const chillSlowFactor = pDeepFreeze > 0 ? 0.48 : 0.65;
  const globalGravityMult = Math.max(0.45, 1 - synergies.globalGravitySlow);
  const spawnedChildren: MutableEnemy[] = [];

  for (let i = enemies.length - 1; i >= 0; i -= 1) {
    const e = enemies[i]!;
    const dist = Math.max(0.0001, Math.sqrt(e.x * e.x + e.y * e.y));
    const isEnragedPrism = e.kind === 'boss_prism' && e.hp < e.maxHp * 0.5;
    const speedFactor =
      (e.chillMs > 0 ? chillSlowFactor : 1) * globalGravityMult * (isEnragedPrism ? 1.4 : 1);
    const stepDist = e.speed * speedFactor * dtSec;

    let nx = e.x - (e.x / dist) * stepDist;
    let ny = e.y - (e.y / dist) * stepDist;
    let hp = e.hp;
    let shield = e.shield;

    // Gravity Singularity passive %HP decay on slowed enemies (reduced on Bosses)
    if (pGravitySing > 0 && (e.chillMs > 0 || synergies.globalGravitySlow > 0)) {
      const decayRate = e.isBoss ? 0.005 : 0.012;
      hp -= Math.max(0.1, e.maxHp * decayRate * pGravitySing * dtSec);
    }

    // Enemy Special Abilities
    let specialCd = e.specialCooldownMs;
    if (specialCd > 0) {
      specialCd -= dtMs;
      if (specialCd <= 0) {
        if (e.kind === 'healer') {
          specialCd = 2400;
          addRing({ x: nx, y: ny, radius: 0.02, maxRadius: 0.22, color: '#4ADE80', ttlMs: 260, maxTtlMs: 260 });
          for (let j = 0; j < enemies.length; j += 1) {
            const ally = enemies[j]!;
            if (ally.hp > 0 && distance(nx, ny, ally.x, ally.y) <= 0.24) {
              ally.hp = Math.min(ally.maxHp, ally.hp + Math.round(ally.maxHp * 0.08));
            }
          }
        } else if (e.kind === 'phaser' || e.kind === 'boss_phantom') {
          specialCd = e.kind === 'boss_phantom' ? 3400 : 2800;
          const curDist = Math.max(0.01, Math.sqrt(nx * nx + ny * ny));
          const blinkStep = e.kind === 'boss_phantom' ? 0.14 : 0.11;
          const targetDist = Math.max(SHIELD_RADIUS + 0.04, curDist - blinkStep);
          nx = (nx / curDist) * targetDist;
          ny = (ny / curDist) * targetDist;
          addRing({ x: nx, y: ny, radius: 0.01, maxRadius: 0.1, color: '#C084FC', ttlMs: 220, maxTtlMs: 220 });
        } else if (e.kind === 'carrier' || e.kind === 'boss_overlord' || e.kind === 'boss_prism' || e.kind === 'boss_singularity') {
          specialCd = e.kind === 'carrier' ? 3200 : e.kind === 'boss_overlord' ? 4200 : 3700;
          const spawnKind: EnemyKind = e.kind === 'boss_overlord' ? 'runner' : 'swarm';
          const countSpawn = e.kind === 'boss_prism' ? 3 : 2;
          const sDef = ENEMY_CATALOG[spawnKind];
          const childHp = Math.max(8, Math.round(sDef.baseHp * hpScale * 0.75));
          const curDist = Math.sqrt(nx * nx + ny * ny);
          for (let s = 0; s < countSpawn; s += 1) {
            const offsetAngle = Math.atan2(ny, nx) + (s - (countSpawn - 1) / 2) * 0.32;
            const sr = Math.min(0.98, curDist + 0.07);
            spawnedChildren.push({
              id: nextEntityId++,
              kind: spawnKind,
              isBoss: false,
              x: Math.cos(offsetAngle) * sr,
              y: Math.sin(offsetAngle) * sr,
              hp: childHp,
              maxHp: childHp,
              shield: 0,
              maxShield: 0,
              speed: sDef.speed * asc.enemySpeedMult * 1.05,
              radius: sDef.radius,
              reward: 0,
              coreDamage: sDef.coreDamage,
              chillMs: 0,
              chillStacks: 0,
              hitFlashMs: 0,
              orbitHitCooldownMs: 0,
              lane: e.lane,
              specialCooldownMs: 0,
            });
          }
          if (e.kind === 'boss_singularity') {
            shield = Math.min(e.maxShield, shield + Math.round(e.maxShield * 0.12));
          }
        } else if (e.kind === 'boss_bastion') {
          specialCd = 4600;
          shield = Math.min(e.maxShield, shield + Math.round(e.maxShield * 0.15));
          addRing({ x: nx, y: ny, radius: 0.04, maxRadius: 0.18, color: '#38BDF8', ttlMs: 300, maxTtlMs: 300 });
        }
      }
    }

    const newDist = Math.sqrt(nx * nx + ny * ny);

    if (newDist <= SHIELD_RADIUS + e.radius * 0.35) {
      const dealt = Math.round(e.coreDamage * leakMult);
      coreHp = Math.max(0, coreHp - dealt);
      if (!headless) {
        screenShakeMs = Math.max(screenShakeMs, 180);
        screenShakeMag = Math.max(screenShakeMag, e.isBoss ? 8 : 5);
      }
      addRing({ x: nx, y: ny, radius: 0.02, maxRadius: 0.16, color: '#FB7185', ttlMs: 320, maxTtlMs: 320 });
      addFloat(nx * 0.85, ny * 0.85, `-${dealt}`, '#FB7185', 1.2);
      addAudio({ id: 'hit_core', pitch: e.isBoss ? 0.75 : 1 });

      // Reactive Barrier Protocol counter-shockwave!
      if (pReactiveBarrier > 0) {
        const counterDmg = Math.round((45 + state.wave * 24) * pReactiveBarrier);
        addRing({ x: 0, y: 0, radius: SHIELD_RADIUS, maxRadius: 0.85, color: '#38BDF8', ttlMs: 280, maxTtlMs: 280 });
        for (let j = 0; j < enemies.length; j += 1) {
          const foe = enemies[j]!;
          if (foe.hp > 0 && Math.sqrt(foe.x * foe.x + foe.y * foe.y) < 0.86) {
            foe.hp -= counterDmg;
            if (!headless) foe.hitFlashMs = 110;
          }
        }
      }

      if (e.isBoss) {
        const reboundRatio = 0.84 / Math.max(0.01, newDist);
        e.x = nx * reboundRatio;
        e.y = ny * reboundRatio;
        e.hp = hp;
        e.shield = shield;
        e.chillMs = Math.max(0, e.chillMs - dtMs);
        e.hitFlashMs = Math.max(0, e.hitFlashMs - dtMs);
        e.orbitHitCooldownMs = Math.max(0, e.orbitHitCooldownMs - dtMs);
        e.specialCooldownMs = specialCd;
      } else {
        enemies.splice(i, 1);
      }
      continue;
    }

    e.x = nx;
    e.y = ny;
    e.hp = hp;
    e.shield = shield;
    e.chillMs = Math.max(0, e.chillMs - dtMs);
    e.hitFlashMs = Math.max(0, e.hitFlashMs - dtMs);
    e.orbitHitCooldownMs = Math.max(0, e.orbitHitCooldownMs - dtMs);
    e.specialCooldownMs = specialCd;
  }

  if (spawnedChildren.length > 0) {
    enemies.push(...spawnedChildren);
  }

  // Emergency Circuit Breaker on first lethal hit!
  if (coreHp <= 0 && breakerAvailable) {
    breakerAvailable = false;
    breakerUsed = true;
    coreHp = Math.max(25, Math.round(state.coreMaxHp * state.metaBonuses.breakerHealRatio));
    if (!headless) {
      hitstopMs = 95;
      screenShakeMs = 340;
      screenShakeMag = 9;
      waveBannerText = '紧急熔断器激活 • EMP 清场护盾重启!';
      waveBannerMs = 1700;
    }
    addAudio({ id: 'breaker', pitch: 1 });
    addRing({ x: 0, y: 0, radius: 0.1, maxRadius: 0.98, color: '#38BDF8', ttlMs: 520, maxTtlMs: 520 });

    for (let i = enemies.length - 1; i >= 0; i -= 1) {
      const e = enemies[i]!;
      if (e.isBoss) {
        const d = Math.max(0.01, Math.sqrt(e.x * e.x + e.y * e.y));
        enemies[i] = {
          ...e,
          x: (e.x / d) * 0.9,
          y: (e.y / d) * 0.9,
          hp: Math.max(1, Math.round(e.hp * 0.74)),
        };
      } else if (Math.sqrt(e.x * e.x + e.y * e.y) < 0.9) {
        addBurstParticles(e.x, e.y, '#38BDF8', 6);
        enemies.splice(i, 1);
      }
    }
  }

  // Check Game Over
  if (coreHp <= 0) {
    const chipsEarned = Math.max(
      5,
      Math.round((state.wave * 6 + Math.floor(totalKills * 0.4)) * asc.chipRewardMult),
    );
    const nextDailyScores = state.isDailyChallenge
      ? {
          ...state.progress.dailyBestScores,
          [state.dailyDateKey]: Math.max(state.progress.dailyBestScores[state.dailyDateKey] ?? 0, score),
        }
      : state.progress.dailyBestScores;

    const nextProgress: PersistentProgress = {
      ...state.progress,
      bestWave: Math.max(state.progress.bestWave, state.wave),
      bestScore: Math.max(state.progress.bestScore, score),
      totalChips: state.progress.totalChips + chipsEarned,
      dailyBestScores: nextDailyScores,
    };
    const overState: GameState = {
      ...state,
      rngState: rng.getState(),
      phase: 'gameover',
      coreHp: 0,
      breakerAvailable,
      breakerUsed,
      enemies,
      spawnQueue,
      nextSpawnTimerMs,
      totalCombatMs: state.totalCombatMs + dtMs,
      beams,
      rings,
      particles,
      floatingNumbers,
      screenShakeMs,
      screenShakeMag,
      credits,
      score,
      chipsEarned,
      totalKills,
      totalDamage,
      waveDamage,
      nextEntityId,
      audioQueue,
      progress: nextProgress,
    };
    return syncProgressAndAchievements(overState, headless);
  }

  // Damage resolution helper
  const killedList: EnemyEntity[] = [];
  const pendingCapacitorCharges: number[] = [];

  const grid: GridCell[] = headless
    ? [...state.grid]
    : state.grid.map((c) =>
        c.module && c.module.mergeFlashMs > 0
          ? {
              ...c,
              module: { ...c.module, mergeFlashMs: Math.max(0, c.module.mergeFlashMs - dtMs) },
            }
          : c,
      );

  const capacitorIndices: number[] = [];
  for (let gi = 0; gi < grid.length; gi += 1) {
    if (grid[gi]!.module?.kind === 'capacitor') {
      capacitorIndices.push(gi);
    }
  }

  const dealDamageToEnemy = (
    enemyIdx: number,
    rawDmg: number,
    critChance: number,
    critMult: number,
    color: string,
    optsDmg: {
      readonly applyChill?: boolean;
      readonly chillMsOverride?: number;
      readonly ignoreArmor?: boolean;
      readonly gravitySlowBonus?: number;
      readonly isSiphon?: boolean;
    },
  ): number => {
    const target = enemies[enemyIdx];
    if (!target || target.hp <= 0) return 0;

    const isCrit = rng.next() < critChance;
    let dmg = rawDmg * (isCrit ? critMult : 1);

    if (pShieldBreaker > 0 && (target.shield > 0 || target.isBoss || target.kind === 'armored')) {
      dmg *= 1 + pShieldBreaker * 0.42;
    }
    if (target.kind === 'armored' && !isCrit && !optsDmg.ignoreArmor) {
      dmg *= 0.75;
    }
    if (
      optsDmg.gravitySlowBonus &&
      optsDmg.gravitySlowBonus > 0 &&
      (target.chillMs > 0 || synergies.globalGravitySlow > 0)
    ) {
      dmg *= 1 + optsDmg.gravitySlowBonus;
    }
    if (pExecutioner > 0 && target.hp < target.maxHp * 0.35) {
      dmg *= 1 + pExecutioner * 0.45;
    }
    if (pFirstStrike > 0 && target.hp > target.maxHp * 0.8) {
      dmg *= 1 + pFirstStrike * 0.4;
    }

    const finalDmg = Math.max(1, Math.round(dmg));
    let shield = target.shield;
    let hp = target.hp;
    if (shield > 0) {
      const absorbed = Math.min(shield, finalDmg);
      shield -= absorbed;
      hp -= finalDmg - absorbed;
    } else {
      hp -= finalDmg;
    }

    const chillDuration =
      optsDmg.chillMsOverride ?? (pDeepFreeze > 0 ? 4000 : 2800);
    const shouldChill = Boolean(optsDmg.applyChill);

    target.hp = hp;
    target.shield = shield;
    target.hitFlashMs = headless ? 0 : 110;
    if (shouldChill) {
      target.chillMs = Math.max(target.chillMs, chillDuration);
      target.chillStacks = Math.min(5, target.chillStacks + 1);
    }

    totalDamage += finalDmg;
    waveDamage += finalDmg;

    // Crit Cascade bonus capacitor charge
    if (isCrit && pCritCascade > 0 && capacitorIndices.length > 0 && rng.next() < 0.25 * pCritCascade) {
      pendingCapacitorCharges.push(capacitorIndices[0]!);
    }

    // Siphon Shield Recovery on Crit / Kill
    if (optsDmg.isSiphon && (hp <= 0 || (isCrit && pSiphonOverheal > 0))) {
      const healAmt = hp <= 0 ? 1 + pSiphonOverheal : pSiphonOverheal;
      coreHp = Math.min(state.coreMaxHp, coreHp + healAmt);
    }

    if (!headless && (isCrit || finalDmg >= 35 || deterministicHash01(fxSeq + enemyIdx) < 0.45)) {
      addFloat(
        target.x,
        target.y - target.radius,
        isCrit ? `${finalDmg}!` : `${finalDmg}`,
        isCrit ? '#F59E0B' : color,
        isCrit ? 1.25 : 0.92,
      );
    }

    if (hp <= 0) {
      killedList.push(enemies[enemyIdx]!);
    }

    return finalDmg;
  };

  // 3. Fire modules & update orbit blades
  let orbitTotalRate = 0;
  let orbitModuleCount = 0;
  for (const c of grid) {
    if (c.module?.kind === 'orbit') {
      const st = synergies.statsByCell.get(cellIndex(c.col, c.row));
      orbitTotalRate += st?.fireRate ?? 1;
      orbitModuleCount += 1;
    }
  }
  const avgOrbitRate = orbitModuleCount > 0 ? orbitTotalRate / orbitModuleCount : 1;
  const orbitAngle = (state.orbitAngle + dtSec * (1.85 + avgOrbitRate * 0.85)) % (Math.PI * 2);

  // Precompute living enemy core distances ONCE per tick (instead of per weapon!)
  const enemyCoreDist = new Float64Array(enemies.length);
  const livingSortedByCore: number[] = [];
  for (let ei = 0; ei < enemies.length; ei += 1) {
    const e = enemies[ei]!;
    const cd = Math.sqrt(e.x * e.x + e.y * e.y);
    enemyCoreDist[ei] = cd;
    if (e.hp > 0) livingSortedByCore.push(ei);
  }
  if (livingSortedByCore.length > 1) {
    livingSortedByCore.sort((a, b) => enemyCoreDist[a]! - enemyCoreDist[b]!);
  }

  for (let gi = 0; gi < grid.length; gi += 1) {
    const cell = grid[gi]!;
    const mod = cell.module;
    if (!mod) continue;
    const def = MODULE_CATALOG[mod.kind];
    if (def.category !== 'weapon') continue;

    const stats = synergies.statsByCell.get(gi);
    if (!stats) continue;

    const modWorld = cellToWorld(cell.col, cell.row);

    // Orbit blades
    if (mod.kind === 'orbit') {
      const bladeCount = mod.tier + stats.multiTargets;
      let moduleDmg = 0;
      for (let b = 0; b < bladeCount; b += 1) {
        const theta = orbitAngle + (b * Math.PI * 2) / bladeCount + mod.id * 0.7;
        const bx = Math.cos(theta) * ORBIT_RADIUS;
        const by = Math.sin(theta) * ORBIT_RADIUS;

        for (let ei = 0; ei < enemies.length; ei += 1) {
          const e = enemies[ei]!;
          if (e.hp <= 0 || e.orbitHitCooldownMs > 0) continue;
          if (distance(bx, by, e.x, e.y) <= e.radius + 0.048) {
            const dealt = dealDamageToEnemy(
              ei,
              stats.damage,
              stats.critChance,
              stats.critMultiplier,
              '#FB7185',
              { gravitySlowBonus: stats.gravitySlowBonus },
            );
            moduleDmg += dealt;
            e.orbitHitCooldownMs = 240;
            addBurstParticles(bx, by, '#FB7185', 3);
            if (pOrbitResonance > 0) {
              waveOrbitCritBonus = Math.min(0.5, waveOrbitCritBonus + 0.02 * pOrbitResonance);
            }
            if (!headless && deterministicHash01(fxSeq++) < 0.22) {
              addAudio({ id: 'orbit', pitch: 1.05, volume: 0.2 });
            }
            if (rng.next() < 0.35) {
              for (const [dc, dr] of ORTHOGONAL_DIRS) {
                const nc = cell.col + dc;
                const nr = cell.row + dr;
                const nCell = getCell(grid, nc, nr);
                if (nCell?.module?.kind === 'capacitor') {
                  pendingCapacitorCharges.push(cellIndex(nc, nr));
                }
              }
            }
          }
        }
      }

      if (moduleDmg > 0) {
        grid[gi] = {
          ...cell,
          module: { ...mod, aimAngle: orbitAngle, totalDamageDealt: mod.totalDamageDealt + moduleDmg },
        };
      }
      continue;
    }

    // Cooldown weapons
    const cd = mod.cooldownMs - dtMs;
    if (cd > 0 || livingSortedByCore.length === 0) {
      grid[gi] = { ...cell, module: { ...mod, cooldownMs: Math.max(0, cd) } };
      continue;
    }

    const rangeSq = stats.range * stats.range;
    const candidateIndices: { idx: number; e: EnemyEntity }[] = [];
    for (let li = 0; li < livingSortedByCore.length; li += 1) {
      const idx = livingSortedByCore[li]!;
      const e = enemies[idx]!;
      if (e.hp <= 0) continue;
      const dx = modWorld.x - e.x;
      const dy = modWorld.y - e.y;
      if (dx * dx + dy * dy <= rangeSq) {
        candidateIndices.push({ idx, e });
      }
    }

    if (candidateIndices.length === 0) {
      grid[gi] = { ...cell, module: { ...mod, cooldownMs: 0 } };
      continue;
    }

    // Siphon targets highest-HP/Boss first; others are already pre-sorted closest-to-Core!
    if (mod.kind === 'siphon' && candidateIndices.length > 1) {
      candidateIndices.sort((a, b) => b.e.hp + b.e.shield - (a.e.hp + a.e.shield));
    }

    const fireIntervalMs = Math.max(95, 1000 / Math.max(0.2, stats.fireRate));
    const primary = candidateIndices[0]!;
    const aimAngle = Math.atan2(primary.e.y - modWorld.y, primary.e.x - modWorld.x);
    let dealtTotal = 0;

    if (mod.kind === 'laser') {
      const targetCount = Math.min(candidateIndices.length, Math.max(1, stats.multiTargets));
      for (let t = 0; t < targetCount; t += 1) {
        const targetItem = candidateIndices[t]!;
        dealtTotal += dealDamageToEnemy(
          targetItem.idx,
          stats.damage,
          stats.critChance,
          stats.critMultiplier,
          '#38BDF8',
          { gravitySlowBonus: stats.gravitySlowBonus },
        );
        addBeam({
          x1: modWorld.x,
          y1: modWorld.y,
          x2: targetItem.e.x,
          y2: targetItem.e.y,
          color: t === 0 ? '#38BDF8' : '#F59E0B',
          width: t === 0 ? 2.8 + mod.tier * 0.6 : 2.1,
          style: t === 0 ? 'laser' : 'split',
          ttlMs: 130,
          maxTtlMs: 130,
        });

        if (pRefraction > 0) {
          let bounceSource = targetItem.e;
          const hitSet = new Set<number>([targetItem.idx]);
          for (let b = 0; b < pRefraction; b += 1) {
            let bestIdx = -1;
            let bestDist = 0.42;
            for (let ei = 0; ei < enemies.length; ei += 1) {
              if (hitSet.has(ei) || enemies[ei]!.hp <= 0) continue;
              const d = distance(bounceSource.x, bounceSource.y, enemies[ei]!.x, enemies[ei]!.y);
              if (d < bestDist) {
                bestDist = d;
                bestIdx = ei;
              }
            }
            if (bestIdx === -1) break;
            hitSet.add(bestIdx);
            const nextTarget = enemies[bestIdx]!;
            dealtTotal += dealDamageToEnemy(
              bestIdx,
              stats.damage * 0.72,
              stats.critChance,
              stats.critMultiplier,
              '#7DD3FC',
              { gravitySlowBonus: stats.gravitySlowBonus },
            );
            addBeam({
              x1: bounceSource.x,
              y1: bounceSource.y,
              x2: nextTarget.x,
              y2: nextTarget.y,
              color: '#7DD3FC',
              width: 1.9,
              style: 'split',
              ttlMs: 120,
              maxTtlMs: 120,
            });
            bounceSource = nextTarget;
          }
        }
      }
      if (!headless && deterministicHash01(fxSeq++) < 0.42) {
        addAudio({ id: 'laser', pitch: 0.95 + mod.tier * 0.08, volume: 0.2 });
      }
    } else if (mod.kind === 'arc') {
      const bolts = Math.min(candidateIndices.length, Math.max(1, stats.multiTargets));
      const maxJumps = 2 + mod.tier + pHighVoltageArc * 2;
      for (let b = 0; b < bolts; b += 1) {
        const startItem = candidateIndices[b]!;
        const visited = new Set<number>([startItem.idx]);
        let prevX = modWorld.x;
        let prevY = modWorld.y;
        let currIdx = startItem.idx;

        for (let jump = 0; jump < maxJumps; jump += 1) {
          const curr = enemies[currIdx]!;
          const jumpScale =
            pHighVoltageArc > 0 ? 1 + jump * 0.15 * pHighVoltageArc : Math.pow(0.86, jump);
          const chillBonus = curr.chillMs > 0 || synergies.globalGravitySlow > 0 ? 1.3 : 1;
          dealtTotal += dealDamageToEnemy(
            currIdx,
            stats.damage * jumpScale * chillBonus,
            stats.critChance,
            stats.critMultiplier,
            '#34D399',
            {
              applyChill: pArcOverload > 0,
              ...(pArcOverload > 0 ? { chillMsOverride: 1200 } : {}),
              gravitySlowBonus: stats.gravitySlowBonus,
            },
          );
          addBeam({
            x1: prevX,
            y1: prevY,
            x2: curr.x,
            y2: curr.y,
            color: '#34D399',
            width: Math.max(1.6, 2.6 - jump * 0.2),
            style: 'arc',
            ttlMs: 145,
            maxTtlMs: 145,
          });
          prevX = curr.x;
          prevY = curr.y;

          let nextIdx = -1;
          let bestDist = 0.42;
          for (let ei = 0; ei < enemies.length; ei += 1) {
            if (visited.has(ei) || enemies[ei]!.hp <= 0) continue;
            const d = distance(prevX, prevY, enemies[ei]!.x, enemies[ei]!.y);
            if (d < bestDist) {
              bestDist = d;
              nextIdx = ei;
            }
          }
          if (nextIdx === -1) break;
          visited.add(nextIdx);
          currIdx = nextIdx;
        }
      }
      if (!headless && deterministicHash01(fxSeq++) < 0.42) {
        addAudio({ id: 'arc', pitch: 1 + mod.tier * 0.06, volume: 0.2 });
      }
    } else if (mod.kind === 'frost') {
      const targetCount = Math.min(candidateIndices.length, Math.max(1, stats.multiTargets));
      const aoeRadius = (0.21 + mod.tier * 0.03) * (1 + pDeepFreeze * 0.35);
      for (let t = 0; t < targetCount; t += 1) {
        const centerTarget = candidateIndices[t]!.e;
        addBeam({
          x1: modWorld.x,
          y1: modWorld.y,
          x2: centerTarget.x,
          y2: centerTarget.y,
          color: '#60A5FA',
          width: 2.2,
          style: 'frost',
          ttlMs: 150,
          maxTtlMs: 150,
        });
        addRing({
          x: centerTarget.x,
          y: centerTarget.y,
          radius: 0.02,
          maxRadius: aoeRadius,
          color: '#60A5FA',
          ttlMs: 260,
          maxTtlMs: 260,
        });
        for (let ei = 0; ei < enemies.length; ei += 1) {
          const e = enemies[ei]!;
          if (e.hp <= 0) continue;
          if (distance(centerTarget.x, centerTarget.y, e.x, e.y) <= aoeRadius + e.radius) {
            dealtTotal += dealDamageToEnemy(
              ei,
              stats.damage,
              stats.critChance,
              stats.critMultiplier,
              '#60A5FA',
              { applyChill: true, gravitySlowBonus: stats.gravitySlowBonus },
            );
          }
        }
      }
      if (!headless && deterministicHash01(fxSeq++) < 0.38) {
        addAudio({ id: 'frost', pitch: 0.92, volume: 0.18 });
      }
    } else if (mod.kind === 'pulse') {
      // Heavy Artillery Pulse Cannon: big AoE blast (+ optional aftershock!)
      const targetCount = Math.min(candidateIndices.length, Math.max(1, stats.multiTargets));
      const blastRadius = (0.24 + mod.tier * 0.035) * (1 + pPulseAftershock * 0.35);
      for (let t = 0; t < targetCount; t += 1) {
        const centerTarget = candidateIndices[t]!.e;
        addBeam({
          x1: modWorld.x,
          y1: modWorld.y,
          x2: centerTarget.x,
          y2: centerTarget.y,
          color: '#F97316',
          width: 3.8 + mod.tier * 0.5,
          style: 'pulse',
          ttlMs: 170,
          maxTtlMs: 170,
        });
        addRing({
          x: centerTarget.x,
          y: centerTarget.y,
          radius: 0.03,
          maxRadius: blastRadius,
          color: '#F97316',
          ttlMs: 300,
          maxTtlMs: 300,
        });
        for (let ei = 0; ei < enemies.length; ei += 1) {
          const e = enemies[ei]!;
          if (e.hp <= 0) continue;
          const distToBlast = distance(centerTarget.x, centerTarget.y, e.x, e.y);
          if (distToBlast <= blastRadius + e.radius) {
            const falloff = distToBlast <= blastRadius * 0.55 ? 1 : 0.72;
            const aftershockMult = pPulseAftershock > 0 && distToBlast <= blastRadius * 0.5 ? 1 + 0.35 * pPulseAftershock : 1;
            dealtTotal += dealDamageToEnemy(
              ei,
              stats.damage * falloff * aftershockMult,
              stats.critChance,
              stats.critMultiplier,
              '#F97316',
              { gravitySlowBonus: stats.gravitySlowBonus },
            );
          }
        }
      }
      if (!headless && deterministicHash01(fxSeq++) < 0.5) {
        addAudio({ id: 'pulse', pitch: 0.9 + mod.tier * 0.06, volume: 0.28 });
      }
    } else if (mod.kind === 'siphon') {
      // Armor-piercing Siphon Lance targeting highest HP/Boss + Shield Recovery!
      const targetCount = Math.min(candidateIndices.length, Math.max(1, stats.multiTargets));
      for (let t = 0; t < targetCount; t += 1) {
        const targetItem = candidateIndices[t]!;
        dealtTotal += dealDamageToEnemy(
          targetItem.idx,
          stats.damage,
          stats.critChance,
          stats.critMultiplier,
          '#C084FC',
          { ignoreArmor: true, isSiphon: true, gravitySlowBonus: stats.gravitySlowBonus },
        );
        addBeam({
          x1: modWorld.x,
          y1: modWorld.y,
          x2: targetItem.e.x,
          y2: targetItem.e.y,
          color: '#C084FC',
          width: 3.1 + mod.tier * 0.4,
          style: 'siphon',
          ttlMs: 165,
          maxTtlMs: 165,
        });
      }
      if (!headless && deterministicHash01(fxSeq++) < 0.45) {
        addAudio({ id: 'siphon', pitch: 1.05 + mod.tier * 0.06, volume: 0.24 });
      }
    }

    // Charge orthogonal capacitors (and capacitors connected via relay!)
    for (const [dc, dr] of ORTHOGONAL_DIRS) {
      const nc = cell.col + dc;
      const nr = cell.row + dr;
      const nCell = getCell(grid, nc, nr);
      if (nCell?.module?.kind === 'capacitor') {
        pendingCapacitorCharges.push(cellIndex(nc, nr));
      } else if (nCell?.module?.kind === 'relay') {
        for (const [rdc, rdr] of ORTHOGONAL_DIRS) {
          const rCell = getCell(grid, nc + rdc, nr + rdr);
          if (rCell?.module?.kind === 'capacitor') {
            pendingCapacitorCharges.push(cellIndex(nc + rdc, nr + rdr));
          }
        }
      }
    }

    grid[gi] = {
      ...cell,
      module: {
        ...mod,
        cooldownMs: fireIntervalMs,
        aimAngle,
        lastFiredMs: state.elapsedMs + dtMs,
        totalDamageDealt: mod.totalDamageDealt + dealtTotal,
      },
    };
  }

  // 4. Process Capacitor Nova Discharges
  for (const capIdx of pendingCapacitorCharges) {
    const cell = grid[capIdx]!;
    const mod = cell.module;
    if (!mod || mod.kind !== 'capacitor') continue;
    const stats = synergies.statsByCell.get(capIdx);
    if (!stats) continue;

    let nextCharge = mod.chargeCount + 1;
    let capDmg = 0;
    if (nextCharge >= stats.capacitorThreshold && livingSortedByCore.length > 0) {
      nextCharge = 0;
      const living: number[] = [];
      for (let li = 0; li < livingSortedByCore.length; li += 1) {
        const idx = livingSortedByCore[li]!;
        if (enemies[idx]!.hp > 0) living.push(idx);
      }

      if (living.length > 0) {
        const epic = enemies[living[0]!]!;
        const novaRadius = (0.28 + mod.tier * 0.04) * (1 + pHyperNova * 0.35);
        const capWorld = cellToWorld(cell.col, cell.row);
        addBeam({
          x1: capWorld.x,
          y1: capWorld.y,
          x2: epic.x,
          y2: epic.y,
          color: '#A78BFA',
          width: 3.4,
          style: 'arc',
          ttlMs: 180,
          maxTtlMs: 180,
        });
        addRing({
          x: epic.x,
          y: epic.y,
          radius: 0.02,
          maxRadius: novaRadius,
          color: '#A78BFA',
          ttlMs: 320,
          maxTtlMs: 320,
        });
        addAudio({ id: 'nova', pitch: 1 + mod.tier * 0.08, volume: 0.28 });

        for (let ei = 0; ei < enemies.length; ei += 1) {
          const e = enemies[ei]!;
          if (e.hp <= 0) continue;
          if (distance(epic.x, epic.y, e.x, e.y) <= novaRadius + e.radius) {
            capDmg += dealDamageToEnemy(
              ei,
              stats.capacitorNovaDamage,
              0.25,
              stats.critMultiplier,
              '#A78BFA',
              {},
            );
          }
        }

        if (pChainCapacitor > 0) {
          const extraLimit = Math.min(living.length, 1 + 3 * pChainCapacitor);
          for (let exi = 1; exi < extraLimit; exi += 1) {
            const exIdx = living[exi]!;
            const exEnemy = enemies[exIdx]!;
            if (exEnemy.hp <= 0) continue;
            capDmg += dealDamageToEnemy(
              exIdx,
              stats.capacitorNovaDamage * 0.55,
              0.2,
              stats.critMultiplier,
              '#C4B5FD',
              {},
            );
            addBeam({
              x1: epic.x,
              y1: epic.y,
              x2: exEnemy.x,
              y2: exEnemy.y,
              color: '#C4B5FD',
              width: 2.2,
              style: 'arc',
              ttlMs: 150,
              maxTtlMs: 150,
            });
          }
        }
      }
    }

    grid[capIdx] = {
      ...cell,
      module: {
        ...mod,
        chargeCount: nextCharge,
        mergeFlashMs: !headless && nextCharge === 0 ? 220 : mod.mergeFlashMs,
        totalDamageDealt: mod.totalDamageDealt + capDmg,
      },
    };
  }

  // 5. Resolve Deaths (including any enemies killed by passive Gravity DoT or Reactive Barrier!)
  for (const e of enemies) {
    if (e.hp <= 0) {
      killedList.push(e);
    }
  }

  const processedDeadIds = new Set<number>();
  const defeatedKinds: EnemyKind[] = [];
  const newSplitters: EnemyEntity[] = [];

  for (let k = 0; k < killedList.length; k += 1) {
    const dead = killedList[k]!;
    if (processedDeadIds.has(dead.id)) continue;
    processedDeadIds.add(dead.id);
    defeatedKinds.push(dead.kind);

    totalKills += 1;
    const bonusDrop = pMagneticSalvage > 0 && rng.next() < 0.25 * pMagneticSalvage ? 1 : 0;
    credits += dead.reward + bonusDrop;
    score += dead.isBoss ? 500 + state.wave * 90 : 25 + dead.reward * 15;

    const enemyColor = ENEMY_CATALOG[dead.kind].color;
    addBurstParticles(dead.x, dead.y, enemyColor, dead.isBoss ? 26 : 7);

    if (dead.isBoss) {
      if (!headless) {
        hitstopMs = 85;
        screenShakeMs = Math.max(screenShakeMs, 340);
        screenShakeMag = Math.max(screenShakeMag, 8);
      }
      addRing({ x: dead.x, y: dead.y, radius: 0.04, maxRadius: 0.48, color: '#F59E0B', ttlMs: 460, maxTtlMs: 460 });
      addFloat(dead.x, dead.y, `BOSS 击破 +${dead.reward}⚡`, '#F59E0B', 1.45);
      addAudio({ id: 'boss_kill', pitch: 1, volume: 0.45 });
    }

    if (dead.kind === 'splitter') {
      const miniHp = Math.max(8, Math.round(dead.maxHp * 0.34));
      for (let s = 0; s < 2; s += 1) {
        const shift = s === 0 ? -0.045 : 0.045;
        newSplitters.push({
          id: nextEntityId++,
          kind: 'runner',
          isBoss: false,
          x: dead.x + shift,
          y: dead.y - shift,
          hp: miniHp,
          maxHp: miniHp,
          shield: 0,
          maxShield: 0,
          speed: ENEMY_CATALOG.runner.speed * asc.enemySpeedMult * 1.12,
          radius: 0.02,
          reward: 0,
          coreDamage: 5,
          chillMs: dead.chillMs > 0 ? 1200 : 0,
          chillStacks: 0,
          hitFlashMs: 0,
          orbitHitCooldownMs: 0,
          lane: dead.lane,
          specialCooldownMs: 0,
        });
      }
    }

    if (pThermalShatter > 0 && (dead.chillMs > 0 || synergies.globalGravitySlow > 0)) {
      const shatterDmg = Math.max(12, Math.round(dead.maxHp * 0.22 * pThermalShatter));
      addRing({ x: dead.x, y: dead.y, radius: 0.02, maxRadius: 0.24, color: '#93C5FD', ttlMs: 260, maxTtlMs: 260 });
      for (let ei = 0; ei < enemies.length; ei += 1) {
        const other = enemies[ei]!;
        if (other.hp <= 0 || processedDeadIds.has(other.id)) continue;
        if (distance(dead.x, dead.y, other.x, other.y) <= 0.24 + other.radius) {
          dealDamageToEnemy(ei, shatterDmg, 0.1, 1.5, '#93C5FD', {});
        }
      }
    }
  }

  const remainingEnemies = enemies.filter((e) => e.hp > 0);
  if (newSplitters.length > 0) {
    remainingEnemies.push(...newSplitters);
  }

  const updatedProgress =
    !headless && defeatedKinds.length > 0
      ? recordCodexEntries(state.progress, { enemies: defeatedKinds })
      : state.progress;

  // 6. Check Wave Clear -> Victory (Wave 12) or Protocol Draft!
  if (spawnQueue.length === 0 && remainingEnemies.length === 0) {
    addAudio({ id: 'wave_clear', pitch: 1, volume: 0.38 });
    score += 120 + state.wave * 40;

    if (!state.endless && state.wave >= getCampaignWaves(state.edition)) {
      const flawlessBonus = breakerUsed ? 0 : 35;
      const chipsEarned = Math.round((80 + state.wave * 8 + flawlessBonus) * asc.chipRewardMult);
      const nextAscUnlocked = Math.min(
        MAX_ASCENSION,
        Math.max(updatedProgress.maxAscensionUnlocked, state.difficulty + 1),
      );
      const nextDailyScores = state.isDailyChallenge
        ? {
            ...updatedProgress.dailyBestScores,
            [state.dailyDateKey]: Math.max(updatedProgress.dailyBestScores[state.dailyDateKey] ?? 0, score),
          }
        : updatedProgress.dailyBestScores;

      const nextProgress: PersistentProgress = {
        ...updatedProgress,
        bestWave: Math.max(updatedProgress.bestWave, state.wave),
        bestScore: Math.max(updatedProgress.bestScore, score),
        totalChips: updatedProgress.totalChips + chipsEarned,
        runsCompleted: updatedProgress.runsCompleted + 1,
        maxAscensionUnlocked: nextAscUnlocked,
        dailyBestScores: nextDailyScores,
      };
      const winState: GameState = {
        ...state,
        rngState: rng.getState(),
        phase: 'victory',
        tick: state.tick + 1,
        elapsedMs: state.elapsedMs + dtMs,
        waveElapsedMs: state.waveElapsedMs + dtMs,
        totalCombatMs: state.totalCombatMs + dtMs,
        credits,
        score,
        chipsEarned,
        totalKills,
        totalDamage,
        waveDamage,
        coreHp,
        breakerAvailable,
        breakerUsed,
        grid,
        enemies: [],
        spawnQueue: [],
        nextSpawnTimerMs: 0,
        orbitAngle,
        waveOrbitCritBonus,
        beams,
        rings,
        particles,
        floatingNumbers,
        screenShakeMs,
        screenShakeMag,
        hitstopMs,
        waveBannerText: '战役通关 • 终极母核已净化!',
        waveBannerMs: headless ? 0 : 2200,
        achievementToastMs,
        nextEntityId,
        audioQueue,
        progress: nextProgress,
      };
      return syncProgressAndAchievements(winState, headless);
    }

    const draftChoices = rollDraftProtocols(state, rng);
    const draftState: GameState = {
      ...state,
      rngState: rng.getState(),
      phase: 'draft',
      tick: state.tick + 1,
      elapsedMs: state.elapsedMs + dtMs,
      waveElapsedMs: state.waveElapsedMs + dtMs,
      totalCombatMs: state.totalCombatMs + dtMs,
      credits,
      score,
      totalKills,
      totalDamage,
      waveDamage,
      coreHp,
      breakerAvailable,
      breakerUsed,
      grid,
      draftChoices,
      enemies: [],
      spawnQueue: [],
      nextSpawnTimerMs: 0,
      orbitAngle,
      waveOrbitCritBonus,
      beams,
      rings,
      particles,
      floatingNumbers,
      screenShakeMs,
      screenShakeMag,
      hitstopMs,
      waveBannerText: `第 ${state.wave} 波肃清! 选择过载协议`,
      waveBannerMs: headless ? 0 : 1400,
      achievementToastMs,
      nextEntityId,
      audioQueue,
      progress: updatedProgress,
    };
    return syncProgressAndAchievements(draftState, headless);
  }

  return {
    ...state,
    rngState: rng.getState(),
    tick: state.tick + 1,
    elapsedMs: state.elapsedMs + dtMs,
    waveElapsedMs: state.waveElapsedMs + dtMs,
    totalCombatMs: state.totalCombatMs + dtMs,
    credits,
    score,
    totalKills,
    totalDamage,
    waveDamage,
    coreHp,
    breakerAvailable,
    breakerUsed,
    grid,
    enemies: remainingEnemies,
    spawnQueue,
    nextSpawnTimerMs,
    orbitAngle,
    waveOrbitCritBonus,
    beams,
    rings,
    particles,
    floatingNumbers,
    screenShakeMs,
    screenShakeMag,
    hitstopMs,
    waveBannerText,
    waveBannerMs,
    achievementToastMs,
    nextEntityId,
    audioQueue,
    progress: updatedProgress,
  };
}

export function validateGameState(state: GameState): readonly string[] {
  const errors: string[] = [];
  if (!Number.isFinite(state.credits) || state.credits < 0) {
    errors.push(`Invalid credits: ${state.credits}`);
  }
  if (!Number.isFinite(state.coreHp) || state.coreHp < 0 || state.coreHp > state.coreMaxHp) {
    errors.push(`Invalid coreHp: ${state.coreHp}/${state.coreMaxHp}`);
  }
  if (!Number.isFinite(state.score) || state.score < 0) {
    errors.push(`Invalid score: ${state.score}`);
  }
  if (state.grid.length !== GRID_SIZE * GRID_SIZE) {
    errors.push(`Invalid grid length: ${state.grid.length}`);
  }
  for (const e of state.enemies) {
    if (!Number.isFinite(e.x) || !Number.isFinite(e.y) || !Number.isFinite(e.hp)) {
      errors.push(`Enemy #${e.id} has non-finite values`);
    }
  }
  return errors;
}

export function computeGameChecksum(state: GameState): string {
  let hash = 2166136261;
  const mix = (n: number): void => {
    const q = Math.round(n * 1000);
    hash ^= q & 0xffffffff;
    hash = Math.imul(hash, 16777619) >>> 0;
  };
  mix(state.seed);
  mix(state.rngState);
  mix(state.wave);
  mix(state.difficulty);
  mix(state.credits);
  mix(state.score);
  mix(state.coreHp);
  mix(state.totalKills);
  for (const c of state.grid) {
    mix(c.unlocked ? 1 : 0);
    if (c.module) {
      mix(c.module.tier);
      mix(c.module.kind.charCodeAt(0));
    }
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}
