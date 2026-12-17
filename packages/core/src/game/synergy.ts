import {
  BANK_YIELD_BY_TIER,
  CAPACITOR_CRIT_BY_TIER,
  GRAVITY_BONUS_BY_TIER,
  GRAVITY_SLOW_BY_TIER,
  MODULE_CATALOG,
  OVERCLOCK_RATE_BY_TIER,
  PRISM_DMG_BY_TIER,
  PRISM_SPLIT_BY_TIER,
  RELAY_ECHO_BY_TIER,
  TIER_MULTIPLIERS,
} from './catalog.js';
import {
  CENTER_COL,
  CENTER_ROW,
  GRID_SIZE,
  MAX_MODULE_TIER,
  type ComputedModuleStats,
  type DropPreview,
  type GameState,
  type GridCell,
  type MetaBonuses,
  type ModuleInstance,
  type ModuleKind,
  type ModuleTier,
  type SynergyLink,
} from './types.js';

export const ORTHOGONAL_DIRS: readonly (readonly [number, number])[] = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

export function cellIndex(col: number, row: number): number {
  return row * GRID_SIZE + col;
}

export function isValidCoord(col: number, row: number): boolean {
  return col >= 0 && col < GRID_SIZE && row >= 0 && row < GRID_SIZE;
}

export function isOuterRingCell(col: number, row: number): boolean {
  return col === 0 || col === GRID_SIZE - 1 || row === 0 || row === GRID_SIZE - 1;
}

export function getCell(grid: readonly GridCell[], col: number, row: number): GridCell | undefined {
  if (!isValidCoord(col, row)) {
    return undefined;
  }
  return grid[cellIndex(col, row)];
}

export function isCellExpandable(grid: readonly GridCell[], col: number, row: number): boolean {
  const cell = getCell(grid, col, row);
  if (!cell || cell.unlocked || cell.isCore) {
    return false;
  }
  for (const [dc, dr] of ORTHOGONAL_DIRS) {
    const neighbor = getCell(grid, col + dc, row + dr);
    if (neighbor && (neighbor.unlocked || neighbor.isCore)) {
      return true;
    }
  }
  return false;
}

export function getProtocolStacks(state: GameState, id: string): number {
  return state.activeProtocols[id] ?? 0;
}

export interface BoardSynergySummary {
  readonly links: readonly SynergyLink[];
  readonly statsByCell: ReadonlyMap<number, ComputedModuleStats>;
  readonly totalEstimatedDps: number;
  readonly totalBankYield: number;
  readonly globalGravitySlow: number;
}

const DEFAULT_META_BONUSES: MetaBonuses = {
  damageMult: 1,
  startingCreditsBonus: 0,
  waveRewardBonus: 0,
  maxHpBonus: 0,
  breakerHealRatio: 0.45,
  tier2ShopBonusChance: 0,
  freeStarterOuterCells: 0,
  freeLockUpgrade: false,
};

export function computeBoardSynergies(state: GameState): BoardSynergySummary {
  return computeSynergiesForGrid(
    state.grid,
    state.activeProtocols,
    state.waveOrbitCritBonus,
    state.credits,
    state.metaBonuses,
  );
}

export function computeSynergiesForGrid(
  grid: readonly GridCell[],
  protocols: Readonly<Record<string, number>>,
  waveOrbitCritBonus: number = 0,
  credits: number = 0,
  metaBonuses: MetaBonuses = DEFAULT_META_BONUSES,
): BoardSynergySummary {
  const links: SynergyLink[] = [];
  const statsByCell = new Map<number, ComputedModuleStats>();

  const pCoreOverdrive = protocols.core_overdrive ?? 0;
  const pPrismHarmonics = protocols.prism_harmonics ?? 0;
  const pOverclockSurge = protocols.overclock_surge ?? 0;
  const pGlassCannon = protocols.glass_cannon ?? 0;
  const pPrecisionOptics = protocols.precision_optics ?? 0;
  const pChainCapacitor = protocols.chain_capacitor ?? 0;
  const pOrbitResonance = protocols.orbital_resonance ?? 0;
  const pTwinBlades = protocols.twin_blades ?? 0;
  const pPulseAftershock = protocols.pulse_aftershock ?? 0;
  const pSiphonOverheal = protocols.siphon_overheal ?? 0;
  const pRelaySuper = protocols.relay_superconduct ?? 0;
  const pGravitySing = protocols.gravity_singularity ?? 0;
  const pLaserFocus = protocols.laser_focus ?? 0;
  const pArcOverload = protocols.arc_overload ?? 0;
  const pOuterFortress = protocols.outer_fortress ?? 0;
  const pInnerCitadel = protocols.inner_citadel ?? 0;
  const pSynergyResonance = protocols.synergy_resonance ?? 0;
  const pCritCascade = protocols.crit_cascade ?? 0;
  const pBankDividend = protocols.bank_dividend ?? 0;
  const pHyperNova = protocols.hyper_nova ?? 0;

  // Global passive scans (gravity field + inner citadel high-tier count)
  let globalGravitySlow = 0;
  let innerHighTierCount = 0;
  for (const c of grid) {
    const m = c.module;
    if (!m) continue;
    if (m.kind === 'gravity') {
      globalGravitySlow += GRAVITY_SLOW_BY_TIER[m.tier] + pGravitySing * 0.06;
    }
    if (!isOuterRingCell(c.col, c.row) && m.tier >= 2) {
      innerHighTierCount += 1;
    }
  }
  globalGravitySlow = Math.min(0.55, globalGravitySlow);

  // First pass: collect all links so synergy_resonance protocol knows total active link count!
  interface RawAccum {
    readonly cell: GridCell;
    readonly mod: ModuleInstance;
    readonly incoming: SynergyLink[];
    prismDmgBonus: number;
    prismSplitBonus: number;
    prismCritMultBonus: number;
    overclockBonus: number;
    capacitorCritBonus: number;
    coreRateBonus: number;
    coreDmgBonus: number;
    gravitySlowBonus: number;
    relayBonusDmg: number;
    adjacentHighTierCount: number;
  }

  const accums: RawAccum[] = [];

  for (const cell of grid) {
    const mod = cell.module;
    if (!mod) continue;

    const def = MODULE_CATALOG[mod.kind];
    const acc: RawAccum = {
      cell,
      mod,
      incoming: [],
      prismDmgBonus: 0,
      prismSplitBonus: 0,
      prismCritMultBonus: 0,
      overclockBonus: 0,
      capacitorCritBonus: 0,
      coreRateBonus: 0,
      coreDmgBonus: 0,
      gravitySlowBonus: 0,
      relayBonusDmg: 0,
      adjacentHighTierCount: 0,
    };

    for (const [dc, dr] of ORTHOGONAL_DIRS) {
      const nc = cell.col + dc;
      const nr = cell.row + dr;
      const neighbor = getCell(grid, nc, nr);
      if (!neighbor) continue;

      if (neighbor.isCore && def.category === 'weapon') {
        acc.coreRateBonus += 0.2 + pCoreOverdrive * 0.25;
        acc.coreDmgBonus += pCoreOverdrive * 0.4;
        const link: SynergyLink = {
          fromCol: CENTER_COL,
          fromRow: CENTER_ROW,
          toCol: cell.col,
          toRow: cell.row,
          kind: 'core',
          label: pCoreOverdrive > 0 ? `+${Math.round(acc.coreRateBonus * 100)}%速` : '+20%速',
          color: '#34D399',
        };
        acc.incoming.push(link);
        links.push(link);
      }

      const nMod = neighbor.module;
      if (!nMod) continue;

      if (def.category === 'weapon') {
        if (nMod.kind === 'prism') {
          const split = PRISM_SPLIT_BY_TIER[nMod.tier];
          const dmg = PRISM_DMG_BY_TIER[nMod.tier];
          acc.prismSplitBonus += split;
          acc.prismDmgBonus += dmg;
          acc.prismCritMultBonus += pPrismHarmonics * 0.35;
          const link: SynergyLink = {
            fromCol: nc,
            fromRow: nr,
            toCol: cell.col,
            toRow: cell.row,
            kind: 'prism',
            label: `+${split}分裂`,
            color: '#F59E0B',
          };
          acc.incoming.push(link);
          links.push(link);
        } else if (nMod.kind === 'overclock') {
          const rate = OVERCLOCK_RATE_BY_TIER[nMod.tier];
          acc.overclockBonus += rate;
          const link: SynergyLink = {
            fromCol: nc,
            fromRow: nr,
            toCol: cell.col,
            toRow: cell.row,
            kind: 'overclock',
            label: `+${Math.round(rate * 100)}%速`,
            color: '#FB923C',
          };
          acc.incoming.push(link);
          links.push(link);
        } else if (nMod.kind === 'capacitor') {
          const crit = CAPACITOR_CRIT_BY_TIER[nMod.tier];
          acc.capacitorCritBonus += crit;
          const link: SynergyLink = {
            fromCol: nc,
            fromRow: nr,
            toCol: cell.col,
            toRow: cell.row,
            kind: 'capacitor',
            label: `暴+${Math.round(crit * 100)}%`,
            color: '#A78BFA',
          };
          acc.incoming.push(link);
          links.push(link);
        } else if (nMod.kind === 'gravity') {
          const bonus = GRAVITY_BONUS_BY_TIER[nMod.tier];
          acc.gravitySlowBonus += bonus;
          const link: SynergyLink = {
            fromCol: nc,
            fromRow: nr,
            toCol: cell.col,
            toRow: cell.row,
            kind: 'gravity',
            label: `减伤+${Math.round(bonus * 100)}%`,
            color: '#818CF8',
          };
          acc.incoming.push(link);
          links.push(link);
        } else if (nMod.kind === 'relay') {
          // Relay echoes all support modules adjacent to the Relay onto this weapon!
          const echoFactor = RELAY_ECHO_BY_TIER[nMod.tier] + pRelaySuper * 0.4;
          let echoedAny = false;
          for (const [rdc, rdr] of ORTHOGONAL_DIRS) {
            const rCell = getCell(grid, nc + rdc, nr + rdr);
            const rMod = rCell?.module;
            if (!rMod || rMod.kind === 'relay' || MODULE_CATALOG[rMod.kind].category !== 'support') {
              continue;
            }
            if (rMod.kind === 'prism') {
              acc.prismSplitBonus += Math.max(1, Math.round(PRISM_SPLIT_BY_TIER[rMod.tier] * echoFactor));
              acc.prismDmgBonus += PRISM_DMG_BY_TIER[rMod.tier] * echoFactor;
              echoedAny = true;
            } else if (rMod.kind === 'overclock') {
              acc.overclockBonus += OVERCLOCK_RATE_BY_TIER[rMod.tier] * echoFactor;
              echoedAny = true;
            } else if (rMod.kind === 'capacitor') {
              acc.capacitorCritBonus += CAPACITOR_CRIT_BY_TIER[rMod.tier] * echoFactor;
              echoedAny = true;
            } else if (rMod.kind === 'gravity') {
              acc.gravitySlowBonus += GRAVITY_BONUS_BY_TIER[rMod.tier] * echoFactor;
              echoedAny = true;
            }
          }
          if (echoedAny || pRelaySuper > 0) {
            acc.relayBonusDmg += pRelaySuper * 0.15;
            const link: SynergyLink = {
              fromCol: nc,
              fromRow: nr,
              toCol: cell.col,
              toRow: cell.row,
              kind: 'relay',
              label: `转发×${echoFactor.toFixed(1)}`,
              color: '#22D3EE',
            };
            acc.incoming.push(link);
            links.push(link);
          }
        }
      }

      if (mod.kind === 'bank' && nMod.tier >= 2) {
        acc.adjacentHighTierCount += 1;
        const link: SynergyLink = {
          fromCol: nc,
          fromRow: nr,
          toCol: cell.col,
          toRow: cell.row,
          kind: 'bank',
          label: '+2金',
          color: '#FACC15',
        };
        acc.incoming.push(link);
        links.push(link);
      }

      // Draw visual relay-intake link from supports into relay so topology is 100% readable!
      if (
        mod.kind === 'relay' &&
        MODULE_CATALOG[nMod.kind].category === 'support' &&
        nMod.kind !== 'relay' &&
        nMod.kind !== 'bank'
      ) {
        const link: SynergyLink = {
          fromCol: nc,
          fromRow: nr,
          toCol: cell.col,
          toRow: cell.row,
          kind: 'relay',
          label: '接入转发',
          color: '#22D3EE',
        };
        acc.incoming.push(link);
        links.push(link);
      }
    }

    accums.push(acc);
  }

  // Second pass: compute final numeric stats incorporating global link-count & economy protocols
  const totalLinkCount = links.length;
  const linkResonanceBonus = Math.min(0.34 * pSynergyResonance, pSynergyResonance * totalLinkCount * 0.02);
  const bankDividendBonus =
    pBankDividend > 0 ? Math.min(0.48 * pBankDividend, Math.floor(credits / 10) * 0.06 * pBankDividend) : 0;
  const innerCitadelBonus = pInnerCitadel * innerHighTierCount * 0.045;
  const globalDmgMult =
    (1 + pGlassCannon * 0.3 + linkResonanceBonus + bankDividendBonus + innerCitadelBonus) *
    metaBonuses.damageMult;

  let totalEstimatedDps = 0;
  let totalBankYield = 0;

  for (const acc of accums) {
    const { cell, mod } = acc;
    const def = MODULE_CATALOG[mod.kind];
    const tierMult = TIER_MULTIPLIERS[mod.tier];

    const outerBonus = pOuterFortress > 0 && isOuterRingCell(cell.col, cell.row) ? pOuterFortress * 0.45 : 0;
    const weaponSpecificDmg =
      (mod.kind === 'orbit' ? pOrbitResonance * 0.28 : 0) +
      (mod.kind === 'pulse' ? pPulseAftershock * 0.3 : 0) +
      (mod.kind === 'siphon' ? pSiphonOverheal * 0.35 : 0) +
      (mod.kind === 'laser' ? pLaserFocus * 0.3 : 0) +
      (mod.kind === 'arc' ? pArcOverload * 0.28 : 0);

    const weaponSpecificCrit = mod.kind === 'laser' ? pLaserFocus * 0.12 : 0;
    const orbitExtraRate = mod.kind === 'orbit' ? pTwinBlades * 0.25 : 0;

    const damage =
      def.category === 'weapon'
        ? def.baseDamage *
          tierMult *
          (1 +
            acc.prismDmgBonus +
            acc.coreDmgBonus +
            acc.relayBonusDmg +
            outerBonus +
            weaponSpecificDmg +
            mod.bonusDamagePct) *
          globalDmgMult
        : 0;

    const fireRate =
      def.category === 'weapon'
        ? def.baseFireRate *
          (1 + acc.coreRateBonus + acc.overclockBonus + pOverclockSurge * 0.24 + orbitExtraRate)
        : 0;

    const multiTargets =
      def.category === 'weapon'
        ? 1 + acc.prismSplitBonus + (mod.kind === 'orbit' ? pTwinBlades : 0)
        : 0;

    const critChance =
      def.category === 'weapon'
        ? Math.min(
            0.95,
            def.baseCritChance +
              acc.capacitorCritBonus +
              pPrecisionOptics * 0.14 +
              weaponSpecificCrit +
              waveOrbitCritBonus,
          )
        : 0;

    const critMultiplier =
      1.75 + acc.prismCritMultBonus + pPrecisionOptics * 0.32 + pCritCascade * 0.45;

    const avgCritFactor = 1 + critChance * (critMultiplier - 1);
    const orbitBlades = mod.kind === 'orbit' ? mod.tier + multiTargets : multiTargets;
    const effectiveHits =
      mod.kind === 'arc'
        ? (2 + mod.tier) * Math.max(1, multiTargets * 0.72)
        : mod.kind === 'orbit'
          ? orbitBlades * 1.15
          : mod.kind === 'pulse'
            ? multiTargets * 1.65
            : multiTargets;

    const gravityEstBonus = globalGravitySlow > 0 ? 1 + acc.gravitySlowBonus * 0.55 : 1;
    const estimatedDps =
      def.category === 'weapon'
        ? Math.round(damage * fireRate * effectiveHits * avgCritFactor * gravityEstBonus)
        : 0;

    const capacitorThreshold = Math.max(2, 5 - pChainCapacitor);
    const capacitorNovaDamage =
      mod.kind === 'capacitor'
        ? def.baseDamage * tierMult * (1 + pHyperNova * 0.65) * globalDmgMult
        : 0;

    const bankYield =
      mod.kind === 'bank' ? BANK_YIELD_BY_TIER[mod.tier] + acc.adjacentHighTierCount * 2 : 0;

    totalEstimatedDps += estimatedDps;
    totalBankYield += bankYield;

    statsByCell.set(cellIndex(cell.col, cell.row), {
      damage,
      fireRate,
      multiTargets,
      critChance,
      critMultiplier,
      range: def.baseRange,
      estimatedDps,
      capacitorThreshold,
      capacitorNovaDamage,
      bankYield,
      gravitySlowBonus: acc.gravitySlowBonus,
      incomingLinks: acc.incoming,
    });
  }

  return {
    links,
    statsByCell,
    totalEstimatedDps,
    totalBankYield,
    globalGravitySlow,
  };
}

export function previewModuleDrop(
  state: GameState,
  source:
    | { readonly source: 'shop'; readonly kind: ModuleKind; readonly tier: ModuleTier }
    | { readonly source: 'board'; readonly fromCol: number; readonly fromRow: number },
  targetCol: number,
  targetRow: number,
): DropPreview {
  const targetCell = getCell(state.grid, targetCol, targetRow);
  if (!targetCell || targetCell.isCore) {
    return { action: 'invalid', reason: '中心基地不可覆盖', previewLinks: [] };
  }
  if (!targetCell.unlocked) {
    return { action: 'invalid', reason: '未解锁格子，点击可扩格', previewLinks: [] };
  }

  let kind: ModuleKind;
  let tier: ModuleTier;

  if (source.source === 'shop') {
    kind = source.kind;
    tier = source.tier;
  } else {
    if (source.fromCol === targetCol && source.fromRow === targetRow) {
      return { action: 'invalid', previewLinks: [] };
    }
    const fromCell = getCell(state.grid, source.fromCol, source.fromRow);
    if (!fromCell?.module) {
      return { action: 'invalid', previewLinks: [] };
    }
    kind = fromCell.module.kind;
    tier = fromCell.module.tier;
  }

  let action: DropPreview['action'] = 'place';
  let resultingTier: ModuleTier = tier;

  if (targetCell.module) {
    if (
      targetCell.module.kind === kind &&
      targetCell.module.tier === tier &&
      tier < MAX_MODULE_TIER
    ) {
      action = 'merge';
      resultingTier = (tier + 1) as ModuleTier;
    } else if (source.source === 'board') {
      action = 'swap';
    } else {
      return { action: 'invalid', reason: '该格已有不同模块', previewLinks: [] };
    }
  }

  const mockMod: ModuleInstance = {
    id: -1,
    kind,
    tier: resultingTier,
    col: targetCol,
    row: targetRow,
    cooldownMs: 0,
    aimAngle: 0,
    chargeCount: 0,
    bonusDamagePct: 0,
    lastFiredMs: 0,
    mergeFlashMs: 0,
    totalDamageDealt: 0,
  };

  const nextGrid = state.grid.map((c) => {
    if (c.col === targetCol && c.row === targetRow) {
      return { ...c, module: mockMod };
    }
    if (source.source === 'board' && c.col === source.fromCol && c.row === source.fromRow) {
      return {
        ...c,
        module:
          action === 'swap' && targetCell.module
            ? { ...targetCell.module, col: source.fromCol, row: source.fromRow }
            : null,
      };
    }
    return c;
  });

  const summary = computeSynergiesForGrid(
    nextGrid,
    state.activeProtocols,
    state.waveOrbitCritBonus,
    state.credits,
    state.metaBonuses,
  );
  const previewLinks = summary.links.filter(
    (l) =>
      (l.toCol === targetCol && l.toRow === targetRow) ||
      (l.fromCol === targetCol && l.fromRow === targetRow),
  );

  return {
    action,
    resultingTier,
    previewLinks,
  };
}

export function findMergeTargetsOnBoard(
  state: GameState,
  kind: ModuleKind,
  tier: ModuleTier,
): readonly { readonly col: number; readonly row: number }[] {
  if (tier >= MAX_MODULE_TIER) return [];
  const hits: { col: number; row: number }[] = [];
  for (const cell of state.grid) {
    if (cell.module && cell.module.kind === kind && cell.module.tier === tier) {
      hits.push({ col: cell.col, row: cell.row });
    }
  }
  return hits;
}

export function isSupportUnlinked(state: GameState, col: number, row: number): boolean {
  const cell = getCell(state.grid, col, row);
  if (!cell?.module) return false;
  const mod = cell.module;
  if (MODULE_CATALOG[mod.kind].category !== 'support' || mod.kind === 'bank' || mod.kind === 'gravity') {
    return false;
  }
  if (mod.kind === 'relay') {
    const hasSupport = ORTHOGONAL_DIRS.some(([dc, dr]) => {
      const nb = getCell(state.grid, col + dc, row + dr);
      return nb?.module
        ? MODULE_CATALOG[nb.module.kind].category === 'support' && nb.module.kind !== 'relay' && nb.module.kind !== 'bank'
        : false;
    });
    const hasWeapon = ORTHOGONAL_DIRS.some(([dc, dr]) => {
      const nb = getCell(state.grid, col + dc, row + dr);
      return nb?.module ? MODULE_CATALOG[nb.module.kind].category === 'weapon' : false;
    });
    return !(hasSupport && hasWeapon);
  }
  return !ORTHOGONAL_DIRS.some(([dc, dr]) => {
    const nb = getCell(state.grid, col + dc, row + dr);
    return nb?.module
      ? MODULE_CATALOG[nb.module.kind].category === 'weapon' || nb.module.kind === 'relay'
      : false;
  });
}
