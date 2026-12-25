import type { EditionType } from '../platform.js';

export const GRID_SIZE = 5;
export const CENTER_COL = 2;
export const CENTER_ROW = 2;
export const MAX_MODULE_TIER = 4;
export const CAMPAIGN_WAVES = 12;
export const DEMO_CAMPAIGN_WAVES = 8;
export const MAX_ASCENSION = 4;
export const MATRIX_HALF_EXTENT = 0.53;
export const SHIELD_RADIUS = 0.6;
export const ORBIT_RADIUS = 0.69;

export type GamePhase = 'title' | 'prep' | 'combat' | 'draft' | 'victory' | 'gameover';

export type ModuleKind =
  | 'laser'
  | 'arc'
  | 'frost'
  | 'orbit'
  | 'pulse'
  | 'siphon'
  | 'prism'
  | 'overclock'
  | 'capacitor'
  | 'bank'
  | 'relay'
  | 'gravity';

export type ModuleCategory = 'weapon' | 'support';

export type ModuleTier = 1 | 2 | 3 | 4;

export type EnemyKind =
  | 'runner'
  | 'tank'
  | 'splitter'
  | 'shielder'
  | 'rusher'
  | 'swarm'
  | 'healer'
  | 'armored'
  | 'phaser'
  | 'leech'
  | 'carrier'
  | 'boss_overlord'
  | 'boss_bastion'
  | 'boss_prism'
  | 'boss_phantom'
  | 'boss_singularity';

export interface AscensionDef {
  readonly level: number;
  readonly name: string;
  readonly description: string;
  readonly enemyHpMult: number;
  readonly enemySpeedMult: number;
  readonly bossShieldMult: number;
  readonly extraElitesPerWave: number;
  readonly startingHpOffset: number;
  readonly rerollBaseExtra: number;
  readonly chipRewardMult: number;
}

export interface ModuleDef {
  readonly kind: ModuleKind;
  readonly name: string;
  readonly shortName: string;
  readonly category: ModuleCategory;
  readonly categoryLabel: '武器' | '辅助' | '经济';
  readonly color: string;
  readonly cost: number;
  readonly roleTag: string;
  readonly plainSummary: string;
  readonly description: string;
  readonly baseDamage: number;
  readonly baseFireRate: number;
  readonly baseCritChance: number;
  readonly baseRange: number;
}

export interface ModuleInstance {
  readonly id: number;
  readonly kind: ModuleKind;
  readonly tier: ModuleTier;
  readonly col: number;
  readonly row: number;
  readonly cooldownMs: number;
  readonly aimAngle: number;
  readonly chargeCount: number;
  readonly bonusDamagePct: number;
  readonly lastFiredMs: number;
  readonly mergeFlashMs: number;
  readonly totalDamageDealt: number;
}

export interface GridCell {
  readonly col: number;
  readonly row: number;
  readonly isCore: boolean;
  readonly unlocked: boolean;
  readonly module: ModuleInstance | null;
}

export interface ShopOffer {
  readonly offerId: number;
  readonly kind: ModuleKind;
  readonly tier: 1 | 2;
  readonly cost: number;
  readonly locked: boolean;
  readonly purchased: boolean;
}

export interface ProtocolDef {
  readonly id: string;
  readonly name: string;
  readonly tag: string;
  readonly accent: string;
  readonly description: string;
  readonly maxStacks: number;
}

export interface SynergyLink {
  readonly fromCol: number;
  readonly fromRow: number;
  readonly toCol: number;
  readonly toRow: number;
  readonly kind: 'core' | 'prism' | 'overclock' | 'capacitor' | 'bank' | 'relay' | 'gravity';
  readonly label: string;
  readonly color: string;
}

export interface ComputedModuleStats {
  readonly damage: number;
  readonly fireRate: number;
  readonly multiTargets: number;
  readonly critChance: number;
  readonly critMultiplier: number;
  readonly range: number;
  readonly estimatedDps: number;
  readonly capacitorThreshold: number;
  readonly capacitorNovaDamage: number;
  readonly bankYield: number;
  readonly gravitySlowBonus: number;
  readonly incomingLinks: readonly SynergyLink[];
}

export interface EnemyDef {
  readonly kind: EnemyKind;
  readonly name: string;
  readonly isBoss: boolean;
  readonly color: string;
  readonly trait: string;
  readonly baseHp: number;
  readonly baseShield: number;
  readonly speed: number;
  readonly radius: number;
  readonly reward: number;
  readonly coreDamage: number;
}

export interface EnemyEntity {
  readonly id: number;
  readonly kind: EnemyKind;
  readonly isBoss: boolean;
  readonly x: number;
  readonly y: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly shield: number;
  readonly maxShield: number;
  readonly speed: number;
  readonly radius: number;
  readonly reward: number;
  readonly coreDamage: number;
  readonly chillMs: number;
  readonly chillStacks: number;
  readonly hitFlashMs: number;
  readonly orbitHitCooldownMs: number;
  readonly lane: 0 | 1 | 2 | 3;
  readonly specialCooldownMs: number;
}

export interface SpawnEntry {
  readonly kind: EnemyKind;
  readonly delayMs: number;
  readonly lane: 0 | 1 | 2 | 3;
  readonly offset: number;
}

export interface BeamFx {
  readonly id: number;
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly color: string;
  readonly width: number;
  readonly style: 'laser' | 'arc' | 'frost' | 'split' | 'pulse' | 'siphon';
  readonly ttlMs: number;
  readonly maxTtlMs: number;
}

export interface RingFx {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly maxRadius: number;
  readonly color: string;
  readonly ttlMs: number;
  readonly maxTtlMs: number;
}

export interface ParticleFx {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly size: number;
  readonly color: string;
  readonly ttlMs: number;
  readonly maxTtlMs: number;
}

export interface FloatingNumberFx {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly text: string;
  readonly color: string;
  readonly scale: number;
  readonly ttlMs: number;
  readonly maxTtlMs: number;
}

export type AudioCueId =
  | 'laser'
  | 'arc'
  | 'frost'
  | 'orbit'
  | 'pulse'
  | 'siphon'
  | 'nova'
  | 'merge'
  | 'buy'
  | 'sell'
  | 'expand'
  | 'hit_core'
  | 'breaker'
  | 'wave_clear'
  | 'boss_kill'
  | 'achievement'
  | 'click'
  | 'error';

export interface AudioCue {
  readonly id: AudioCueId;
  readonly pitch?: number;
  readonly volume?: number;
}

export type TechBranch = 'firepower' | 'economy' | 'shield' | 'engineering';

export interface TechNodeDef {
  readonly id: string;
  readonly branch: TechBranch;
  readonly tier: 1 | 2 | 3 | 4;
  readonly name: string;
  readonly cost: number;
  readonly description: string;
  readonly accent: string;
}

export interface MetaBonuses {
  readonly damageMult: number;
  readonly startingCreditsBonus: number;
  readonly waveRewardBonus: number;
  readonly maxHpBonus: number;
  readonly breakerHealRatio: number;
  readonly tier2ShopBonusChance: number;
  readonly freeStarterOuterCells: number;
  readonly freeLockUpgrade: boolean;
}

export interface CodexState {
  readonly modulesSeen: readonly ModuleKind[];
  readonly protocolsSeen: readonly string[];
  readonly enemiesDefeated: readonly EnemyKind[];
}

export interface AchievementDef {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly rewardChips: number;
  readonly accent: string;
}

export interface PersistentProgress {
  readonly bestWave: number;
  readonly bestScore: number;
  readonly totalChips: number;
  readonly runsCompleted: number;
  readonly maxAscensionUnlocked: number;
  readonly dailyBestScores: Readonly<Record<string, number>>;
  readonly techLevels: Readonly<Record<TechBranch, number>>;
  readonly achievements: readonly string[];
  readonly codex: CodexState;
}

export interface GameState {
  readonly seed: number;
  readonly rngState: number;
  readonly edition: EditionType;
  readonly isAdEnabled: boolean;
  readonly phase: GamePhase;
  readonly wave: number;
  readonly endless: boolean;
  readonly difficulty: number;
  readonly isDailyChallenge: boolean;
  readonly dailyDateKey: string;
  readonly tick: number;
  readonly elapsedMs: number;
  readonly waveElapsedMs: number;
  readonly totalCombatMs: number;
  readonly credits: number;
  readonly score: number;
  readonly chipsEarned: number;
  readonly totalKills: number;
  readonly totalDamage: number;
  readonly waveDamage: number;
  readonly coreHp: number;
  readonly coreMaxHp: number;
  readonly breakerAvailable: boolean;
  readonly breakerUsed: boolean;
  readonly wechatReviveUsed: boolean;
  readonly adChipsDoubled: boolean;
  readonly grid: readonly GridCell[];
  readonly expandedOuterCount: number;
  readonly highVoltageUsesLeft: number;
  readonly overloadContractUsesLeft: number;
  readonly overloadContractsTaken: number;
  readonly nextWaveEnemyHpMult: number;
  readonly activeWaveEnemyHpMult: number;
  readonly shop: readonly ShopOffer[];
  readonly rerollsThisWave: number;
  readonly activeProtocols: Readonly<Record<string, number>>;
  readonly draftChoices: readonly string[];
  readonly enemies: readonly EnemyEntity[];
  readonly spawnQueue: readonly SpawnEntry[];
  readonly nextSpawnTimerMs: number;
  readonly nextWaveLanes: readonly (0 | 1 | 2 | 3)[];
  readonly orbitAngle: number;
  readonly waveOrbitCritBonus: number;
  readonly maxMergeTierReached: ModuleTier;
  readonly peakEstimatedDps: number;
  readonly peakSynergyLinks: number;
  readonly peakCreditsHeld: number;
  readonly beams: readonly BeamFx[];
  readonly rings: readonly RingFx[];
  readonly particles: readonly ParticleFx[];
  readonly floatingNumbers: readonly FloatingNumberFx[];
  readonly screenShakeMs: number;
  readonly screenShakeMag: number;
  readonly hitstopMs: number;
  readonly waveBannerText: string;
  readonly waveBannerMs: number;
  readonly onboardingStep: 0 | 1 | 2 | 3;
  readonly coachTipText: string;
  readonly coachTipMs: number;
  readonly achievementToastText: string;
  readonly achievementToastMs: number;
  readonly newlyUnlockedAchievements: readonly string[];
  readonly speedMultiplier: 1 | 2;
  readonly hasStartedFirstWave: boolean;
  readonly nextEntityId: number;
  readonly audioQueue: readonly AudioCue[];
  readonly metaBonuses: MetaBonuses;
  readonly progress: PersistentProgress;
}

export type GameAction =
  | {
      readonly type: 'START_RUN';
      readonly seed?: number;
      readonly difficulty?: number;
      readonly isDailyChallenge?: boolean;
      readonly dailyDateKey?: string;
    }
  | { readonly type: 'RETURN_TO_TITLE' }
  | { readonly type: 'BUY_AND_PLACE'; readonly offerId: number; readonly col: number; readonly row: number }
  | {
      readonly type: 'MOVE_OR_MERGE';
      readonly fromCol: number;
      readonly fromRow: number;
      readonly toCol: number;
      readonly toRow: number;
    }
  | { readonly type: 'SELL_MODULE'; readonly col: number; readonly row: number }
  | { readonly type: 'REROLL_SHOP'; readonly viaAd?: boolean }
  | { readonly type: 'TOGGLE_LOCK_OFFER'; readonly offerId: number }
  | { readonly type: 'UNLOCK_CELL'; readonly col: number; readonly row: number }
  | { readonly type: 'HIGH_VOLTAGE_EXPAND' }
  | { readonly type: 'WECHAT_AD_EXPAND' }
  | { readonly type: 'START_WAVE' }
  | { readonly type: 'PICK_PROTOCOL'; readonly protocolId: string }
  | { readonly type: 'OVERLOAD_TAKE_ALL_PROTOCOLS' }
  | { readonly type: 'WECHAT_AD_TAKE_ALL_PROTOCOLS' }
  | { readonly type: 'WECHAT_AD_REVIVE' }
  | { readonly type: 'WECHAT_AD_DOUBLE_CHIPS' }
  | { readonly type: 'CONTINUE_ENDLESS' }
  | { readonly type: 'SET_SPEED'; readonly speed: 1 | 2 }
  | { readonly type: 'SET_DIFFICULTY'; readonly difficulty: number }
  | { readonly type: 'BUY_TECH_NODE'; readonly branch: TechBranch }
  | { readonly type: 'SKIP_ONBOARDING' }
  | { readonly type: 'DRAIN_AUDIO' }
  | { readonly type: 'DRAIN_ACHIEVEMENTS' };

export interface DropPreview {
  readonly action: 'place' | 'merge' | 'swap' | 'invalid';
  readonly reason?: string;
  readonly resultingTier?: ModuleTier;
  readonly previewLinks: readonly SynergyLink[];
}

export interface StepGameOptions {
  readonly headless?: boolean;
  readonly cachedSynergies?: unknown;
}
