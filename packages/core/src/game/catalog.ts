import type { EditionType } from '../platform.js';
import type { SeededRng } from '../rng.js';
import balanceConfig from './balanceConfig.json' with { type: 'json' };
import {
  CAMPAIGN_WAVES,
  DEMO_CAMPAIGN_WAVES,
  type AchievementDef,
  type AscensionDef,
  type EnemyDef,
  type EnemyKind,
  type ModuleDef,
  type ModuleKind,
  type ModuleTier,
  type ProtocolDef,
  type SpawnEntry,
  type TechBranch,
  type TechNodeDef,
} from './types.js';

export const BALANCE_CONFIG = balanceConfig;

export const TIER_MULTIPLIERS: Readonly<Record<ModuleTier, number>> = {
  1: balanceConfig.tierMultipliers['1'],
  2: balanceConfig.tierMultipliers['2'],
  3: balanceConfig.tierMultipliers['3'],
  4: balanceConfig.tierMultipliers['4'],
};

function tupleToTierMap(values: readonly number[]): Readonly<Record<ModuleTier, number>> {
  return {
    1: values[0] ?? 0,
    2: values[1] ?? 0,
    3: values[2] ?? 0,
    4: values[3] ?? 0,
  };
}

export const PRISM_SPLIT_BY_TIER = tupleToTierMap(balanceConfig.modules.prism.splitByTier);
export const PRISM_DMG_BY_TIER = tupleToTierMap(balanceConfig.modules.prism.dmgByTier);
export const OVERCLOCK_RATE_BY_TIER = tupleToTierMap(balanceConfig.modules.overclock.rateByTier);
export const CAPACITOR_CRIT_BY_TIER = tupleToTierMap(balanceConfig.modules.capacitor.critByTier);
export const BANK_YIELD_BY_TIER = tupleToTierMap(balanceConfig.modules.bank.yieldByTier);
export const RELAY_ECHO_BY_TIER = tupleToTierMap(balanceConfig.modules.relay.echoByTier);
export const GRAVITY_SLOW_BY_TIER = tupleToTierMap(balanceConfig.modules.gravity.globalSlowByTier);
export const GRAVITY_BONUS_BY_TIER = tupleToTierMap(balanceConfig.modules.gravity.slowBonusDmgByTier);

export const ASCENSION_CATALOG: readonly AscensionDef[] = balanceConfig.ascensions;

export function getAscensionDef(difficulty: number): AscensionDef {
  const clamped = Math.max(0, Math.min(ASCENSION_CATALOG.length - 1, Math.trunc(difficulty)));
  return ASCENSION_CATALOG[clamped]!;
}

export const DEMO_MODULE_KINDS: readonly ModuleKind[] = [
  'laser',
  'arc',
  'frost',
  'orbit',
  'prism',
  'overclock',
  'capacitor',
  'bank',
];

export function getCampaignWaves(edition: EditionType): number {
  return edition === 'steam_demo' ? DEMO_CAMPAIGN_WAVES : CAMPAIGN_WAVES;
}

export function getAvailableModuleKinds(edition: EditionType): readonly ModuleKind[] {
  return edition === 'steam_demo' ? DEMO_MODULE_KINDS : MODULE_KINDS;
}

export const MODULE_KINDS: readonly ModuleKind[] = [
  'laser',
  'arc',
  'frost',
  'orbit',
  'pulse',
  'siphon',
  'prism',
  'overclock',
  'capacitor',
  'bank',
  'relay',
  'gravity',
];

export const WEAPON_KINDS: readonly ModuleKind[] = [
  'laser',
  'arc',
  'frost',
  'orbit',
  'pulse',
  'siphon',
];

export const MODULE_CATALOG: Readonly<Record<ModuleKind, ModuleDef>> = {
  laser: {
    kind: 'laser',
    name: '激光塔',
    shortName: '激光',
    category: 'weapon',
    categoryLabel: '武器',
    color: '#38BDF8',
    cost: balanceConfig.modules.laser.cost,
    roleTag: '高伤激光',
    plainSummary: '射激光打怪，同名可合体',
    description: '瞬发精准能量光束，放棱镜旁可裂变多道激光。',
    baseDamage: balanceConfig.modules.laser.baseDamage,
    baseFireRate: balanceConfig.modules.laser.baseFireRate,
    baseCritChance: balanceConfig.modules.laser.baseCritChance,
    baseRange: balanceConfig.modules.laser.baseRange,
  },
  arc: {
    kind: 'arc',
    name: '电弧塔',
    shortName: '电弧',
    category: 'weapon',
    categoryLabel: '武器',
    color: '#34D399',
    cost: balanceConfig.modules.arc.cost,
    roleTag: '连锁闪电',
    plainSummary: '闪电自动连劈多名敌人',
    description: '发射连锁闪电跳跃多名敌人，打减速怪伤害+30%。',
    baseDamage: balanceConfig.modules.arc.baseDamage,
    baseFireRate: balanceConfig.modules.arc.baseFireRate,
    baseCritChance: balanceConfig.modules.arc.baseCritChance,
    baseRange: balanceConfig.modules.arc.baseRange,
  },
  frost: {
    kind: 'frost',
    name: '寒冰节点',
    shortName: '寒冰',
    category: 'weapon',
    categoryLabel: '武器',
    color: '#60A5FA',
    cost: balanceConfig.modules.frost.cost,
    roleTag: '范围减速',
    plainSummary: '范围冰爆，减速成群敌人',
    description: '冰霜脉冲范围打击并减速35%，配合电弧/重力清场。',
    baseDamage: balanceConfig.modules.frost.baseDamage,
    baseFireRate: balanceConfig.modules.frost.baseFireRate,
    baseCritChance: balanceConfig.modules.frost.baseCritChance,
    baseRange: balanceConfig.modules.frost.baseRange,
  },
  orbit: {
    kind: 'orbit',
    name: '轨道刃',
    shortName: '轨道',
    category: 'weapon',
    categoryLabel: '武器',
    color: '#FB7185',
    cost: balanceConfig.modules.orbit.cost,
    roleTag: '外圈切怪',
    plainSummary: '基地外环旋刃自动切割',
    description: '外环持续高速旋转能量刃，切割所有贴近防线的敌人。',
    baseDamage: balanceConfig.modules.orbit.baseDamage,
    baseFireRate: balanceConfig.modules.orbit.baseFireRate,
    baseCritChance: balanceConfig.modules.orbit.baseCritChance,
    baseRange: balanceConfig.modules.orbit.baseRange,
  },
  pulse: {
    kind: 'pulse',
    name: '重炮脉冲',
    shortName: '重炮',
    category: 'weapon',
    categoryLabel: '武器',
    color: '#F97316',
    cost: balanceConfig.modules.pulse.cost,
    roleTag: '重爆范围',
    plainSummary: '慢速重炮，命中大范围核爆',
    description: '高单发能量炮弹，命中后引发大范围溅射爆炸并震碎重甲。',
    baseDamage: balanceConfig.modules.pulse.baseDamage,
    baseFireRate: balanceConfig.modules.pulse.baseFireRate,
    baseCritChance: balanceConfig.modules.pulse.baseCritChance,
    baseRange: balanceConfig.modules.pulse.baseRange,
  },
  siphon: {
    kind: 'siphon',
    name: '虹吸光矛',
    shortName: '虹吸',
    category: 'weapon',
    categoryLabel: '武器',
    color: '#C084FC',
    cost: balanceConfig.modules.siphon.cost,
    roleTag: '斩杀回盾',
    plainSummary: '专狙高血怪，暴击/击杀回护盾',
    description: '优先锁定最高血量目标（克制Boss/重甲），无视护甲且击杀恢复基地护盾。',
    baseDamage: balanceConfig.modules.siphon.baseDamage,
    baseFireRate: balanceConfig.modules.siphon.baseFireRate,
    baseCritChance: balanceConfig.modules.siphon.baseCritChance,
    baseRange: balanceConfig.modules.siphon.baseRange,
  },
  prism: {
    kind: 'prism',
    name: '折射棱镜',
    shortName: '棱镜',
    category: 'support',
    categoryLabel: '辅助',
    color: '#F59E0B',
    cost: balanceConfig.modules.prism.cost,
    roleTag: '多射+增伤',
    plainSummary: '放武器旁：多射+1道且增伤',
    description: '不直接攻击；放武器上下左右让其多打+1/2/3/4目标并增伤。',
    baseDamage: 0,
    baseFireRate: 0,
    baseCritChance: 0,
    baseRange: 0,
  },
  overclock: {
    kind: 'overclock',
    name: '超频核心',
    shortName: '超频',
    category: 'support',
    categoryLabel: '辅助',
    color: '#FB923C',
    cost: balanceConfig.modules.overclock.cost,
    roleTag: '疯狂加速',
    plainSummary: '放武器旁：攻速暴涨+35%',
    description: '不直接攻击；放武器上下左右让其攻速+35%/65%/105%/160%。',
    baseDamage: 0,
    baseFireRate: 0,
    baseCritChance: 0,
    baseRange: 0,
  },
  capacitor: {
    kind: 'capacitor',
    name: '蓄能电容',
    shortName: '电容',
    category: 'support',
    categoryLabel: '辅助',
    color: '#A78BFA',
    cost: balanceConfig.modules.capacitor.cost,
    roleTag: '暴击+核爆',
    plainSummary: '放武器旁：加暴击+满5枪核爆',
    description: '不直接攻击；相邻武器每开火5次自动引爆全屏冲击波并加暴击。',
    baseDamage: balanceConfig.modules.capacitor.baseDamage,
    baseFireRate: 0,
    baseCritChance: 0,
    baseRange: 1.35,
  },
  bank: {
    kind: 'bank',
    name: '复利节点',
    shortName: '复利',
    category: 'support',
    categoryLabel: '经济',
    color: '#FACC15',
    cost: balanceConfig.modules.bank.cost,
    roleTag: '波次赚金',
    plainSummary: '放任意格：每波白赚+4金币',
    description: '每波结束产出+4/9/17/30金币；放Lv.2+模块旁额外+2金。',
    baseDamage: 0,
    baseFireRate: 0,
    baseCritChance: 0,
    baseRange: 0,
  },
  relay: {
    kind: 'relay',
    name: '镜像转发',
    shortName: '转发',
    category: 'support',
    categoryLabel: '辅助',
    color: '#22D3EE',
    cost: balanceConfig.modules.relay.cost,
    roleTag: '跨格放大',
    plainSummary: '放辅助与武器间：跨格转发增幅',
    description: '把自身相邻所有辅助模块的效果按45%/68%/95%/130%转发给相邻武器。',
    baseDamage: 0,
    baseFireRate: 0,
    baseCritChance: 0,
    baseRange: 0,
  },
  gravity: {
    kind: 'gravity',
    name: '重力井',
    shortName: '重力',
    category: 'support',
    categoryLabel: '辅助',
    color: '#818CF8',
    cost: balanceConfig.modules.gravity.cost,
    roleTag: '全场减速',
    plainSummary: '全场减速+相邻武器打减速怪增伤',
    description: '全场敌人移速降低8%/13%/20%/28%，且相邻武器对减速目标增伤+22%~96%。',
    baseDamage: 0,
    baseFireRate: 0,
    baseCritChance: 0,
    baseRange: 0,
  },
};

export const ENEMY_KINDS: readonly EnemyKind[] = [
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
  'boss_phantom',
  'boss_singularity',
];

export const ENEMY_CATALOG: Readonly<Record<EnemyKind, EnemyDef>> = {
  runner: {
    kind: 'runner',
    name: '冲锋三角',
    isBoss: false,
    color: '#FB7185',
    trait: '常规高速单位',
    ...balanceConfig.enemies.runner,
  },
  tank: {
    kind: 'tank',
    name: '重甲六边',
    isBoss: false,
    color: '#F97316',
    trait: '高血量慢速坦克',
    ...balanceConfig.enemies.tank,
  },
  splitter: {
    kind: 'splitter',
    name: '裂变方块',
    isBoss: false,
    color: '#E879F9',
    trait: '死亡分裂为 2 个小型冲锋体',
    ...balanceConfig.enemies.splitter,
  },
  shielder: {
    kind: 'shielder',
    name: '护盾菱形',
    isBoss: false,
    color: '#38BDF8',
    trait: '自带高额能量护盾壳',
    ...balanceConfig.enemies.shielder,
  },
  rusher: {
    kind: 'rusher',
    name: '极速折线',
    isBoss: false,
    color: '#FACC15',
    trait: '极高移速突袭防线',
    ...balanceConfig.enemies.rusher,
  },
  swarm: {
    kind: 'swarm',
    name: '蜂群微点',
    isBoss: false,
    color: '#FDA4AF',
    trait: '成簇涌入，极易触发连锁清屏',
    ...balanceConfig.enemies.swarm,
  },
  healer: {
    kind: 'healer',
    name: '修复十字',
    isBoss: false,
    color: '#4ADE80',
    trait: '每 2.4 秒治疗附近敌军 8% 生命',
    ...balanceConfig.enemies.healer,
  },
  armored: {
    kind: 'armored',
    name: '泰坦八边',
    isBoss: false,
    color: '#FB923C',
    trait: '厚重装甲减免 25% 非虹吸/非暴击伤害',
    ...balanceConfig.enemies.armored,
  },
  phaser: {
    kind: 'phaser',
    name: '相位双角',
    isBoss: false,
    color: '#C084FC',
    trait: '每 2.8 秒向基地瞬移闪现一小段距离',
    ...balanceConfig.enemies.phaser,
  },
  leech: {
    kind: 'leech',
    name: '干扰菱核',
    isBoss: false,
    color: '#F43F5E',
    trait: '撞击基地造成高额护盾破坏',
    ...balanceConfig.enemies.leech,
  },
  carrier: {
    kind: 'carrier',
    name: '蜂巢母舰',
    isBoss: false,
    color: '#A78BFA',
    trait: '推进时每 3.2 秒释放 2 只蜂群微点',
    ...balanceConfig.enemies.carrier,
  },
  boss_overlord: {
    kind: 'boss_overlord',
    name: '过载母核 BOSS',
    isBoss: true,
    color: '#F43F5E',
    trait: '第 4 波首领：周期召唤冲锋护卫群',
    ...balanceConfig.enemies.boss_overlord,
  },
  boss_bastion: {
    kind: 'boss_bastion',
    name: '堡垒巨构 BOSS',
    isBoss: true,
    color: '#38BDF8',
    trait: '第 8 波首领：巨额能量盾且周期再生护盾',
    ...balanceConfig.enemies.boss_bastion,
  },
  boss_prism: {
    kind: 'boss_prism',
    name: '裂变主脑 BOSS',
    isBoss: true,
    color: '#F59E0B',
    trait: '第 12 波终极首领：半血狂暴加速并释放蜂群',
    ...balanceConfig.enemies.boss_prism,
  },
  boss_phantom: {
    kind: 'boss_phantom',
    name: '相位幽影 BOSS',
    isBoss: true,
    color: '#C084FC',
    trait: '无尽第 16 波首领：周期相位折跃突进',
    ...balanceConfig.enemies.boss_phantom,
  },
  boss_singularity: {
    kind: 'boss_singularity',
    name: '奇点吞噬者 BOSS',
    isBoss: true,
    color: '#FB7185',
    trait: '无尽第 20+ 波终极首领：护盾再生+护卫齐发',
    ...balanceConfig.enemies.boss_singularity,
  },
};

export const PROTOCOL_CATALOG: readonly ProtocolDef[] = [
  // Original 18 core protocols
  {
    id: 'refraction_cascade',
    name: '光束折射链',
    tag: '激光流',
    accent: '#38BDF8',
    description: '所有激光命中后额外折射至附近 1 名敌人（造成 72% 伤害）。',
    maxStacks: 2,
  },
  {
    id: 'high_voltage_arc',
    name: '高压无衰电弧',
    tag: '电弧流',
    accent: '#34D399',
    description: '电弧连锁跳数 +2，且每次跳跃伤害提升 +15% 而非衰减。',
    maxStacks: 2,
  },
  {
    id: 'thermal_shatter',
    name: '寒霜碎裂引爆',
    tag: '寒冰流',
    accent: '#60A5FA',
    description: '被减速敌人死亡时爆炸，对周围造成其最大生命 22% 范围伤害。',
    maxStacks: 2,
  },
  {
    id: 'orbital_resonance',
    name: '轨道共振暴击',
    tag: '轨道流',
    accent: '#FB7185',
    description: '轨道刃每次命中使本波全图暴击率 +2%（上限 +50%）且刃伤 +28%。',
    maxStacks: 2,
  },
  {
    id: 'core_overdrive',
    name: '主核超导共振',
    tag: '拓扑流',
    accent: '#34D399',
    description: '紧邻中心基地的 4 个模块获得 +40% 伤害与 +25% 攻速。',
    maxStacks: 2,
  },
  {
    id: 'prism_harmonics',
    name: '棱镜暴伤倍增',
    tag: '棱镜流',
    accent: '#F59E0B',
    description: '所有棱镜额外赋予相邻模块 +35% 暴击伤害倍率。',
    maxStacks: 3,
  },
  {
    id: 'chain_capacitor',
    name: '电容雷暴联动',
    tag: '电容流',
    accent: '#A78BFA',
    description: '蓄能电容引爆阈值降低 1 次，并额外释放 3 道连锁电弧。',
    maxStacks: 2,
  },
  {
    id: 'overclock_surge',
    name: '全频超频协议',
    tag: '超频流',
    accent: '#FB923C',
    description: '全场所有进攻模块攻速永久 +24%。',
    maxStacks: 3,
  },
  {
    id: 'compound_interest',
    name: '矩阵复利协议',
    tag: '经济流',
    accent: '#FACC15',
    description: '每波结束按结余金币发放 16% 利息（单波上限 +14 金币）。',
    maxStacks: 2,
  },
  {
    id: 'rapid_merge',
    name: '热插拔合体',
    tag: '合成流',
    accent: '#F59E0B',
    description: '每次合体升阶立即返还 +3 金币，并使成品永久伤害 +20%。',
    maxStacks: 2,
  },
  {
    id: 'shield_matrix',
    name: '护盾扩容修复',
    tag: '生存',
    accent: '#38BDF8',
    description: '立即恢复 35 点核心护盾，并将最大护盾上限永久 +25。',
    maxStacks: 3,
  },
  {
    id: 'glass_cannon',
    name: '赤红过载极限',
    tag: '高风险',
    accent: '#FB7185',
    description: '全模块伤害永久 +30%，但敌人突破防线造成伤害 +30%。',
    maxStacks: 2,
  },
  {
    id: 'free_expansion',
    name: '空间折叠扩展',
    tag: '扩格',
    accent: '#A78BFA',
    description: '立即免费解锁 2 个外圈相邻格子并获得 +5 金币。',
    maxStacks: 3,
  },
  {
    id: 'magnetic_salvage',
    name: '磁力残骸回收',
    tag: '经济流',
    accent: '#FACC15',
    description: '击杀敌人有 25% 概率额外掉落 +1 金币。',
    maxStacks: 2,
  },
  {
    id: 'precision_optics',
    name: '精密锁敌光学',
    tag: '通用',
    accent: '#38BDF8',
    description: '全场暴击率 +14%，暴击伤害倍率 +32%。',
    maxStacks: 3,
  },
  {
    id: 'deep_freeze',
    name: '绝对零度脉冲',
    tag: '寒冰流',
    accent: '#60A5FA',
    description: '寒冰脉冲范围 +35%，减速效果提升至 52% 并延长至 4 秒。',
    maxStacks: 2,
  },
  {
    id: 'twin_blades',
    name: '双联轨道扩展',
    tag: '轨道流',
    accent: '#FB7185',
    description: '每个轨道刃模块额外增加 +1 枚旋转光刃且转速 +25%。',
    maxStacks: 2,
  },
  {
    id: 'shield_breaker',
    name: '破盾穿甲波',
    tag: '克制',
    accent: '#34D399',
    description: '所有攻击对敌人能量护盾、重甲与 Boss 造成 +42% 额外伤害。',
    maxStacks: 2,
  },

  // 18 NEW Phase 3 Protocols (Total = 36!)
  {
    id: 'pulse_aftershock',
    name: '重炮余震波',
    tag: '重炮流',
    accent: '#F97316',
    description: '重炮脉冲爆炸范围 +35%，伤害 +30%，并对震中造成二次余震。',
    maxStacks: 2,
  },
  {
    id: 'siphon_overheal',
    name: '虹吸超充能',
    tag: '虹吸流',
    accent: '#C084FC',
    description: '虹吸光矛伤害 +35%，每次暴击与击杀额外回复基地护盾并永久提升暴伤。',
    maxStacks: 2,
  },
  {
    id: 'relay_superconduct',
    name: '超导镜像桥',
    tag: '拓扑流',
    accent: '#22D3EE',
    description: '所有镜像转发器的跨格转发倍率额外 +40%，且附带 +15% 相邻伤害。',
    maxStacks: 2,
  },
  {
    id: 'gravity_singularity',
    name: '深空引力塌缩',
    tag: '引力流',
    accent: '#818CF8',
    description: '重力井全场减速效果额外 +6%，受减速普通敌人每秒损失 1.2% 最大生命（Boss 0.5%）。',
    maxStacks: 2,
  },
  {
    id: 'laser_focus',
    name: '聚能超频光束',
    tag: '激光流',
    accent: '#38BDF8',
    description: '激光塔基础伤害 +30%，暴击率 +12%。',
    maxStacks: 2,
  },
  {
    id: 'arc_overload',
    name: '静电风暴场',
    tag: '电弧流',
    accent: '#34D399',
    description: '电弧塔伤害 +28%，每次电弧命中附带 1.2 秒微弱减速。',
    maxStacks: 2,
  },
  {
    id: 'outer_fortress',
    name: '外环堡垒协议',
    tag: '拓扑流',
    accent: '#22D3EE',
    description: '放置在 5×5 最外圈格子上的所有武器获得 +45% 伤害。',
    maxStacks: 2,
  },
  {
    id: 'inner_citadel',
    name: '内环密阵协议',
    tag: '拓扑流',
    accent: '#F59E0B',
    description: '中央 3×3 区域内每有 1 个 Lv.2+ 模块，全场武器伤害 +4.5%。',
    maxStacks: 2,
  },
  {
    id: 'executioner_protocol',
    name: '斩杀处决模块',
    tag: '通用',
    accent: '#FB7185',
    description: '对生命低于 35% 的所有敌人造成 +45% 斩杀伤害。',
    maxStacks: 2,
  },
  {
    id: 'first_strike',
    name: '首击破防脉冲',
    tag: '通用',
    accent: '#F97316',
    description: '对生命高于 80% 的满血目标造成 +40% 首发重击伤害。',
    maxStacks: 2,
  },
  {
    id: 'merchant_vip',
    name: '黑市贵宾折扣',
    tag: '经济流',
    accent: '#FACC15',
    description: '每波结束额外发放 +5 金币，且立即获得 +7 金币启动资金。',
    maxStacks: 2,
  },
  {
    id: 'tier_discount',
    name: '量产模块补贴',
    tag: '经济流',
    accent: '#FACC15',
    description: '每波自动免费赠送 1 次额外商店刷新，且出售返还比例提至 90%。',
    maxStacks: 2,
  },
  {
    id: 'reactive_barrier',
    name: '反击电浆护盾',
    tag: '生存',
    accent: '#38BDF8',
    description: '基地护盾受击时立刻释放反击冲击波，击伤周围所有敌人并恢复 15 护盾上限。',
    maxStacks: 2,
  },
  {
    id: 'breaker_recharge',
    name: '双备份熔断器',
    tag: '生存',
    accent: '#34D399',
    description: '立即恢复 25 护盾；若紧急熔断器已消耗，立即重新充能就绪！',
    maxStacks: 2,
  },
  {
    id: 'synergy_resonance',
    name: '电路网共鸣',
    tag: '拓扑流',
    accent: '#A78BFA',
    description: '棋盘上每存在 1 条生效的协同连线，全场武器伤害 +2%（单层上限 +34%）。',
    maxStacks: 2,
  },
  {
    id: 'crit_cascade',
    name: '暴击充能链',
    tag: '通用',
    accent: '#F59E0B',
    description: '全场暴击伤害倍率 +45%，暴击时有 25% 概率额外为最近电容充能。',
    maxStacks: 2,
  },
  {
    id: 'bank_dividend',
    name: '高息复利红利',
    tag: '经济流',
    accent: '#FACC15',
    description: '立即获得 +6 金币，且每持有 10 金币使全场武器伤害 +6%（上限 +48%）。',
    maxStacks: 2,
  },
  {
    id: 'hyper_nova',
    name: '超新星电容核',
    tag: '电容流',
    accent: '#A78BFA',
    description: '蓄能电容引爆伤害 +65%，引爆范围扩大 +35%。',
    maxStacks: 2,
  },
];

export const TECH_TREE_CATALOG: readonly TechNodeDef[] = [
  // Firepower branch (4 tiers)
  { id: 'fp_1', branch: 'firepower', tier: 1, name: '火力校准 I', cost: 40, description: '全武器基础伤害永久 +6%', accent: '#FB7185' },
  { id: 'fp_2', branch: 'firepower', tier: 2, name: '火力校准 II', cost: 85, description: '全武器基础伤害永久 +12%', accent: '#FB7185' },
  { id: 'fp_3', branch: 'firepower', tier: 3, name: '火力校准 III', cost: 150, description: '全武器基础伤害永久 +18%', accent: '#FB7185' },
  { id: 'fp_4', branch: 'firepower', tier: 4, name: '过载武库 IV', cost: 240, description: '全武器基础伤害永久 +25%', accent: '#FB7185' },

  // Economy branch (4 tiers)
  { id: 'ec_1', branch: 'economy', tier: 1, name: '启动资金 I', cost: 40, description: '开局初始金币 +2', accent: '#FACC15' },
  { id: 'ec_2', branch: 'economy', tier: 2, name: '启动资金 II', cost: 85, description: '开局初始金币 +4', accent: '#FACC15' },
  { id: 'ec_3', branch: 'economy', tier: 3, name: '启动资金 III', cost: 150, description: '开局初始金币 +6', accent: '#FACC15' },
  { id: 'ec_4', branch: 'economy', tier: 4, name: '军工补贴 IV', cost: 240, description: '开局初始金币 +8，且每波赏金 +2', accent: '#FACC15' },

  // Shield branch (4 tiers)
  { id: 'sh_1', branch: 'shield', tier: 1, name: '护盾强化 I', cost: 35, description: '基地最大护盾永久 +15', accent: '#38BDF8' },
  { id: 'sh_2', branch: 'shield', tier: 2, name: '护盾强化 II', cost: 80, description: '基地最大护盾永久 +30', accent: '#38BDF8' },
  { id: 'sh_3', branch: 'shield', tier: 3, name: '护盾强化 III', cost: 140, description: '基地最大护盾永久 +45', accent: '#38BDF8' },
  { id: 'sh_4', branch: 'shield', tier: 4, name: '超级熔断 IV', cost: 220, description: '最大护盾 +60，紧急熔断回血提至 65%', accent: '#38BDF8' },

  // Engineering branch (4 tiers)
  { id: 'en_1', branch: 'engineering', tier: 1, name: '高阶货源 I', cost: 45, description: '商店刷新 LV.2 成品率 +6%', accent: '#A78BFA' },
  { id: 'en_2', branch: 'engineering', tier: 2, name: '高阶货源 II', cost: 95, description: '商店刷新 LV.2 成品率 +12%', accent: '#A78BFA' },
  { id: 'en_3', branch: 'engineering', tier: 3, name: '预装扩格 III', cost: 165, description: '每局开局自带 +1 个已解锁外圈格', accent: '#A78BFA' },
  { id: 'en_4', branch: 'engineering', tier: 4, name: '矩阵总师 IV', cost: 260, description: '开局自带 +2 外圈格，高阶成品率 +15%', accent: '#A78BFA' },
];

export const ACHIEVEMENT_CATALOG: readonly AchievementDef[] = [
  { id: 'first_merge', name: '初次合体', description: '首次将两个相同模块合体升阶至 LV.2。', rewardChips: 15, accent: '#F59E0B' },
  { id: 'tier3_forge', name: '高阶锻造', description: '单局合出任意 LV.3 模块。', rewardChips: 25, accent: '#F59E0B' },
  { id: 'mythic_lv4', name: '神话过载', description: '合出终极 LV.4 神话过载态模块！', rewardChips: 60, accent: '#A78BFA' },
  { id: 'boss_w4', name: '击破母核', description: '击败第 4 波首领【过载母核】。', rewardChips: 20, accent: '#FB7185' },
  { id: 'boss_w8', name: '破盾先锋', description: '击败第 8 波首领【堡垒巨构】。', rewardChips: 35, accent: '#38BDF8' },
  { id: 'campaign_clear', name: '核心净化', description: '通关全部 12 波标准战役！', rewardChips: 50, accent: '#34D399' },
  { id: 'flawless_clear', name: '完美零熔断', description: '未触发紧急熔断器通关 12 波战役。', rewardChips: 65, accent: '#34D399' },
  { id: 'endless_16', name: '无尽初探', description: '在无尽过载模式抵达第 16 波。', rewardChips: 55, accent: '#C084FC' },
  { id: 'endless_20', name: '奇点征服者', description: '在无尽过载模式抵达第 20 波！', rewardChips: 100, accent: '#FB7185' },
  { id: 'ascension_1', name: '高压挑战者', description: '通关过载难度 A1。', rewardChips: 45, accent: '#F59E0B' },
  { id: 'ascension_2', name: '狂潮掌控者', description: '通关过载难度 A2。', rewardChips: 65, accent: '#F97316' },
  { id: 'ascension_3', name: '残盾孤勇者', description: '通关过载难度 A3。', rewardChips: 90, accent: '#FB7185' },
  { id: 'ascension_4', name: '终极过载大师', description: '征服最高过载难度 A4！', rewardChips: 150, accent: '#A78BFA' },
  { id: 'dps_1000', name: '千伤火力网', description: '单局实时预估 DPS 突破 1,000。', rewardChips: 25, accent: '#38BDF8' },
  { id: 'dps_5000', name: '核爆矩阵', description: '单局实时预估 DPS 突破 5,000！', rewardChips: 60, accent: '#F59E0B' },
  { id: 'synergy_web', name: '精密电路师', description: '棋盘同时激活 10 条以上协同连线。', rewardChips: 30, accent: '#22D3EE' },
  { id: 'rich_50', name: '算力大亨', description: '单局同时持有 50 以上能源金币。', rewardChips: 30, accent: '#FACC15' },
  { id: 'overload_gambler', name: '极限赌徒', description: '单局签署 2 次「过载契约」全拿协议并通关。', rewardChips: 50, accent: '#FB7185' },
  { id: 'daily_clear', name: '每日同种子通关', description: '通关任意一天的【每日同种子挑战】。', rewardChips: 45, accent: '#34D399' },
  { id: 'tech_maxed', name: '科技树圆满', description: '将任意一条局外科技树分支升至满级（4 级）。', rewardChips: 50, accent: '#A78BFA' },
];

export function getProtocolById(id: string): ProtocolDef | undefined {
  return PROTOCOL_CATALOG.find((p) => p.id === id);
}

export function getTechNode(branch: TechBranch, tier: number): TechNodeDef | undefined {
  return TECH_TREE_CATALOG.find((n) => n.branch === branch && n.tier === tier);
}

export function getModuleSellValue(
  kind: ModuleKind,
  tier: ModuleTier,
  tierDiscountStacks: number = 0,
): number {
  const baseCost = MODULE_CATALOG[kind].cost;
  const invested = baseCost * Math.pow(2, tier - 1);
  const ratio = tierDiscountStacks > 0 ? 0.9 : 0.75;
  return Math.max(2, Math.ceil(invested * ratio));
}

export function getExpandCellCost(expandedOuterCount: number): number {
  return balanceConfig.expandBaseCost + expandedOuterCount * balanceConfig.expandCostStep;
}

export function getRerollCost(
  rerollsThisWave: number,
  difficulty: number = 0,
  tierDiscountStacks: number = 0,
): number {
  const freeAllowance = 1 + tierDiscountStacks;
  if (rerollsThisWave < freeAllowance) {
    return 0;
  }
  const extraBase = getAscensionDef(difficulty).rerollBaseExtra;
  return (rerollsThisWave - freeAllowance + 1) * 2 + extraBase;
}

export function computeEnemyHpScale(wave: number, difficulty: number, contractMult: number): number {
  const w = Math.max(1, wave);
  const wm = w - 1;
  const asc = getAscensionDef(difficulty);
  const base = Math.pow(balanceConfig.waveHpGrowthBase, wm) + wm * balanceConfig.waveHpLinearBonus;
  return base * asc.enemyHpMult * Math.max(1, contractMult);
}

export function getWaveActiveLanes(wave: number): readonly (0 | 1 | 2 | 3)[] {
  if (wave === 1) return [0, 2];
  if (wave === 2) return [0, 1, 2];
  return [0, 1, 2, 3];
}

export function getBossKindForWave(wave: number): EnemyKind | null {
  if (wave % 4 !== 0) return null;
  if (wave === 4) return 'boss_overlord';
  if (wave === 8) return 'boss_bastion';
  if (wave === 12) return 'boss_prism';
  if (wave === 16) return 'boss_phantom';
  return 'boss_singularity';
}

export function buildWaveSpawns(
  wave: number,
  difficulty: number,
  rng: SeededRng,
): readonly SpawnEntry[] {
  const lanes = getWaveActiveLanes(wave);
  const asc = getAscensionDef(difficulty);
  const count = Math.min(54, 8 + wave * 3 + asc.extraElitesPerWave);
  const entries: SpawnEntry[] = [];
  const baseInterval = Math.max(250, 780 - wave * 32);

  const pickKind = (): EnemyKind => {
    const r = rng.next();
    if (wave === 1) return 'runner';
    if (wave === 2) return r < 0.65 ? 'runner' : r < 0.85 ? 'swarm' : 'tank';
    if (wave === 3) {
      if (r < 0.4) return 'runner';
      if (r < 0.62) return 'swarm';
      if (r < 0.82) return 'tank';
      return 'splitter';
    }
    if (wave <= 5) {
      if (r < 0.25) return 'runner';
      if (r < 0.42) return 'swarm';
      if (r < 0.6) return 'tank';
      if (r < 0.78) return 'splitter';
      if (r < 0.92) return 'shielder';
      return 'healer';
    }
    if (wave <= 8) {
      if (r < 0.16) return 'runner';
      if (r < 0.3) return 'swarm';
      if (r < 0.44) return 'tank';
      if (r < 0.58) return 'splitter';
      if (r < 0.72) return 'shielder';
      if (r < 0.82) return 'rusher';
      if (r < 0.91) return 'healer';
      return 'armored';
    }
    // Waves 9+ full roster including phaser, leech, carrier!
    if (r < 0.11) return 'runner';
    if (r < 0.22) return 'swarm';
    if (r < 0.32) return 'tank';
    if (r < 0.43) return 'splitter';
    if (r < 0.54) return 'shielder';
    if (r < 0.64) return 'rusher';
    if (r < 0.73) return 'healer';
    if (r < 0.82) return 'armored';
    if (r < 0.9) return 'phaser';
    if (r < 0.95) return 'leech';
    return 'carrier';
  };

  for (let i = 0; i < count; i += 1) {
    const lane = rng.pick(lanes);
    const kind = pickKind();
    const delayMs = i === 0 ? 220 : Math.round(baseInterval * rng.nextRange(0.75, 1.2));
    entries.push({
      kind,
      delayMs,
      lane,
      offset: rng.nextRange(-0.42, 0.42),
    });
    // Swarm enters as mini-pack of 2 extra dots right behind
    if (kind === 'swarm') {
      entries.push({
        kind: 'swarm',
        delayMs: 80,
        lane,
        offset: rng.nextRange(-0.44, 0.44),
      });
    }
  }

  const bossKind = getBossKindForWave(wave);
  if (bossKind) {
    const bossIndex = Math.min(entries.length, Math.floor(entries.length * 0.45));
    entries.splice(bossIndex, 0, {
      kind: bossKind,
      delayMs: 420,
      lane: 0,
      offset: 0,
    });
  }

  return entries;
}
