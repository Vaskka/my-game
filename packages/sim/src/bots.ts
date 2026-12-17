import {
  applyGameAction,
  getCell,
  getExpandCellCost,
  getRerollCost,
  isCellExpandable,
  MODULE_CATALOG,
  ORTHOGONAL_DIRS,
  SeededRng,
  type GameState,
  type GridCell,
  type ModuleKind,
} from '@my-game/core';

function quickCountLinks(
  grid: readonly GridCell[],
  kind: ModuleKind,
  col: number,
  row: number,
): number {
  const def = MODULE_CATALOG[kind];
  let links = 0;
  for (const [dc, dr] of ORTHOGONAL_DIRS) {
    const nb = getCell(grid, col + dc, row + dr);
    if (!nb) continue;
    if (def.category === 'weapon') {
      if (nb.isCore) links += 1;
      else if (nb.module && MODULE_CATALOG[nb.module.kind].category === 'support' && nb.module.kind !== 'bank') {
        links += 1;
      }
    } else if (kind === 'bank') {
      if (nb.module && nb.module.tier >= 2) links += 1;
    } else if (kind === 'relay') {
      if (nb.module) links += 1;
    } else {
      if (nb.module && (MODULE_CATALOG[nb.module.kind].category === 'weapon' || nb.module.kind === 'relay')) {
        links += 1;
      }
    }
  }
  return links;
}

export type BotKind = 'random' | 'greedy' | 'synergy';

export type SynergyArchetype =
  | 'laser_prism'
  | 'arc_frost'
  | 'orbit_overclock'
  | 'pulse_capacitor'
  | 'siphon_gravity'
  | 'relay_econ';

export const SYNERGY_ARCHETYPES: readonly SynergyArchetype[] = [
  'laser_prism',
  'arc_frost',
  'orbit_overclock',
  'pulse_capacitor',
  'siphon_gravity',
  'relay_econ',
];

const ARCHETYPE_MODULES: Readonly<Record<SynergyArchetype, readonly ModuleKind[]>> = {
  laser_prism: ['laser', 'prism', 'overclock', 'relay'],
  arc_frost: ['arc', 'frost', 'gravity', 'capacitor'],
  orbit_overclock: ['orbit', 'overclock', 'prism', 'capacitor'],
  pulse_capacitor: ['pulse', 'capacitor', 'overclock', 'prism'],
  siphon_gravity: ['siphon', 'gravity', 'prism', 'overclock'],
  relay_econ: ['bank', 'relay', 'laser', 'prism', 'overclock'],
};

const ARCHETYPE_PROTOCOLS: Readonly<Record<SynergyArchetype, readonly string[]>> = {
  laser_prism: [
    'refraction_cascade',
    'laser_focus',
    'prism_harmonics',
    'core_overdrive',
    'precision_optics',
    'glass_cannon',
    'synergy_resonance',
  ],
  arc_frost: [
    'high_voltage_arc',
    'thermal_shatter',
    'deep_freeze',
    'arc_overload',
    'gravity_singularity',
    'chain_capacitor',
    'shield_breaker',
  ],
  orbit_overclock: [
    'orbital_resonance',
    'twin_blades',
    'overclock_surge',
    'crit_cascade',
    'precision_optics',
    'executioner_protocol',
  ],
  pulse_capacitor: [
    'pulse_aftershock',
    'hyper_nova',
    'chain_capacitor',
    'first_strike',
    'crit_cascade',
    'glass_cannon',
  ],
  siphon_gravity: [
    'siphon_overheal',
    'gravity_singularity',
    'shield_breaker',
    'precision_optics',
    'executioner_protocol',
    'reactive_barrier',
  ],
  relay_econ: [
    'relay_superconduct',
    'compound_interest',
    'bank_dividend',
    'merchant_vip',
    'rapid_merge',
    'synergy_resonance',
    'inner_citadel',
  ],
};

export interface BotContext {
  readonly bot: BotKind;
  readonly archetype?: SynergyArchetype;
  readonly rng: SeededRng;
}

export function playBotPrep(initial: GameState, ctx: BotContext): GameState {
  if (ctx.bot === 'random') {
    return playRandomPrep(initial, ctx.rng);
  }
  if (ctx.bot === 'greedy') {
    return playGreedyPrep(initial);
  }
  return playSynergyPrep(initial, ctx.archetype ?? 'laser_prism');
}

export function playBotDraft(state: GameState, ctx: BotContext): GameState {
  if (state.draftChoices.length === 0) return state;

  if (ctx.bot === 'random') {
    const pick = ctx.rng.pick(state.draftChoices);
    return applyGameAction(state, { type: 'PICK_PROTOCOL', protocolId: pick });
  }

  // SynergyBot uses Overload Contract smartly on Waves 3–8 if HP is healthy
  if (
    ctx.bot === 'synergy' &&
    !state.isAdEnabled &&
    state.overloadContractUsesLeft > 0 &&
    state.coreMaxHp >= 80 &&
    state.coreHp >= state.coreMaxHp * 0.7 &&
    state.wave >= 3 &&
    state.wave <= 8
  ) {
    return applyGameAction(state, { type: 'OVERLOAD_TAKE_ALL_PROTOCOLS' });
  }

  const preferred = ctx.archetype ? ARCHETYPE_PROTOCOLS[ctx.archetype] : [];
  let bestId = state.draftChoices[0]!;
  let bestScore = -1;

  for (const pid of state.draftChoices) {
    let score = 10;
    const archIdx = preferred.indexOf(pid);
    if (archIdx >= 0) {
      score += 40 - archIdx * 2;
    }
    if (pid === 'glass_cannon' || pid === 'core_overdrive' || pid === 'overclock_surge' || pid === 'precision_optics') {
      score += 18;
    }
    if (pid === 'shield_matrix' && state.coreHp < state.coreMaxHp * 0.6) {
      score += 32;
    }
    if (pid === 'breaker_recharge' && !state.breakerAvailable) {
      score += 35;
    }
    if (pid === 'free_expansion' && state.expandedOuterCount < 4) {
      score += 16;
    }
    if (score > bestScore) {
      bestScore = score;
      bestId = pid;
    }
  }

  return applyGameAction(state, { type: 'PICK_PROTOCOL', protocolId: bestId });
}

function playRandomPrep(initial: GameState, rng: SeededRng): GameState {
  let state = initial;
  for (let step = 0; step < 6; step += 1) {
    const affordable = state.shop.filter((o) => !o.purchased && state.credits >= o.cost);
    const unlocked = state.grid.filter((c) => c.unlocked && !c.isCore);
    if (affordable.length === 0 || unlocked.length === 0) break;

    const offer = rng.pick(affordable);
    const validTargets = unlocked.filter(
      (c) =>
        !c.module ||
        (c.module.kind === offer.kind && c.module.tier === offer.tier && c.module.tier < 4),
    );
    if (validTargets.length === 0) {
      if (state.highVoltageUsesLeft > 0 && rng.next() < 0.5) {
        state = applyGameAction(state, { type: 'HIGH_VOLTAGE_EXPAND' });
        continue;
      }
      break;
    }
    const target = rng.pick(validTargets);
    state = applyGameAction(state, {
      type: 'BUY_AND_PLACE',
      offerId: offer.offerId,
      col: target.col,
      row: target.row,
    });

    // Occasionally fuzz random swaps/merges or rerolls
    if (rng.next() < 0.2 && state.rerollsThisWave === 0) {
      state = applyGameAction(state, { type: 'REROLL_SHOP' });
    }
  }
  return state;
}

function tryBoardMerges(initial: GameState): { readonly state: GameState; readonly merged: boolean } {
  let state = initial;
  const occupied = state.grid.filter((c) => c.module !== null);
  for (let i = 0; i < occupied.length; i += 1) {
    for (let j = i + 1; j < occupied.length; j += 1) {
      const a = occupied[i]!;
      const b = occupied[j]!;
      if (
        a.module &&
        b.module &&
        a.module.kind === b.module.kind &&
        a.module.tier === b.module.tier &&
        a.module.tier < 4
      ) {
        // Merge onto whichever cell is closer to Center Core!
        const distA = Math.abs(a.col - 2) + Math.abs(a.row - 2);
        const distB = Math.abs(b.col - 2) + Math.abs(b.row - 2);
        const [from, to] = distA >= distB ? [a, b] : [b, a];
        state = applyGameAction(state, {
          type: 'MOVE_OR_MERGE',
          fromCol: from.col,
          fromRow: from.row,
          toCol: to.col,
          toRow: to.row,
        });
        return { state, merged: true };
      }
    }
  }
  return { state, merged: false };
}

function playGreedyPrep(initial: GameState): GameState {
  let state = initial;

  for (let loop = 0; loop < 12; loop += 1) {
    const mergeAttempt = tryBoardMerges(state);
    if (mergeAttempt.merged) {
      state = mergeAttempt.state;
      continue;
    }

    const affordable = state.shop.filter((o) => !o.purchased && state.credits >= o.cost);
    if (affordable.length > 0) {
      let bestMove: { offerId: number; col: number; row: number; score: number } | null = null;
      const unlockedCells = state.grid.filter((c) => c.unlocked && !c.isCore);

      for (const offer of affordable) {
        const def = MODULE_CATALOG[offer.kind];
        for (const cell of unlockedCells) {
          const isMerge = Boolean(
            cell.module &&
              cell.module.kind === offer.kind &&
              cell.module.tier === offer.tier &&
              cell.module.tier < 4,
          );
          if (cell.module && !isMerge) continue;
          const linkCount = quickCountLinks(state.grid, offer.kind, cell.col, cell.row);
          let moveScore = linkCount * 14 + (def.category === 'weapon' ? 11 : 7);
          if (isMerge) moveScore += 44;
          if (offer.tier === 2) moveScore += 14;
          if (offer.kind === 'prism' || offer.kind === 'overclock') moveScore += 7;
          if (offer.kind === 'bank' && state.wave <= 5) moveScore += 10;
          if (!bestMove || moveScore > bestMove.score) {
            bestMove = { offerId: offer.offerId, col: cell.col, row: cell.row, score: moveScore };
          }
        }
      }

      if (bestMove) {
        state = applyGameAction(state, {
          type: 'BUY_AND_PLACE',
          offerId: bestMove.offerId,
          col: bestMove.col,
          row: bestMove.row,
        });
        continue;
      }
    }

    const emptyUnlocked = state.grid.filter((c) => c.unlocked && !c.isCore && c.module === null);
    if (emptyUnlocked.length <= 1) {
      const expandCost = getExpandCellCost(state.expandedOuterCount);
      if (state.credits >= expandCost) {
        const expandable = state.grid.find((c) => isCellExpandable(state.grid, c.col, c.row));
        if (expandable) {
          state = applyGameAction(state, {
            type: 'UNLOCK_CELL',
            col: expandable.col,
            row: expandable.row,
          });
          continue;
        }
      }
      if (state.highVoltageUsesLeft > 0 && state.wave >= 4) {
        state = applyGameAction(state, { type: 'HIGH_VOLTAGE_EXPAND' });
        continue;
      }
    }

    const rerollCost = getRerollCost(state.rerollsThisWave, state.difficulty);
    if (rerollCost === 0 && state.credits >= 4) {
      state = applyGameAction(state, { type: 'REROLL_SHOP' });
      continue;
    }

    break;
  }

  return state;
}

function playSynergyPrep(initial: GameState, archetype: SynergyArchetype): GameState {
  let state = initial;
  const preferredKinds = ARCHETYPE_MODULES[archetype];
  let rerollsDone = 0;

  for (let loop = 0; loop < 16; loop += 1) {
    const mergeAttempt = tryBoardMerges(state);
    if (mergeAttempt.merged) {
      state = mergeAttempt.state;
      continue;
    }

    const affordable = state.shop.filter((o) => !o.purchased && state.credits >= o.cost);
    const unlockedCells = state.grid.filter((c) => c.unlocked && !c.isCore);
    const weaponCount = state.grid.filter(
      (c) => c.module && MODULE_CATALOG[c.module.kind].category === 'weapon',
    ).length;

    let bestMove: { offerId: number; col: number; row: number; score: number } | null = null;
    for (const offer of affordable) {
      const def = MODULE_CATALOG[offer.kind];
      const prefIdx = preferredKinds.indexOf(offer.kind);
      // Avoid flooding board with supports before having at least 2 weapons
      if (def.category === 'support' && offer.kind !== 'bank' && weaponCount < 2 && state.wave >= 2) {
        continue;
      }
      for (const cell of unlockedCells) {
        const isMerge = Boolean(
          cell.module &&
            cell.module.kind === offer.kind &&
            cell.module.tier === offer.tier &&
            cell.module.tier < 4,
        );
        if (cell.module && !isMerge) continue;
        const linkCount = quickCountLinks(state.grid, offer.kind, cell.col, cell.row);
        let moveScore = linkCount * 18 + (def.category === 'weapon' ? 12 : 8);
        if (prefIdx >= 0) moveScore += 28 - prefIdx * 4;
        if (isMerge) moveScore += 55 + (prefIdx >= 0 ? 15 : 0);
        if (offer.tier === 2) moveScore += 18;
        const distCenter = Math.abs(cell.col - 2) + Math.abs(cell.row - 2);
        if (distCenter === 1 && def.category === 'weapon') moveScore += 8;
        if (!bestMove || moveScore > bestMove.score) {
          bestMove = { offerId: offer.offerId, col: cell.col, row: cell.row, score: moveScore };
        }
      }
    }

    // Only buy off-archetype card if it merges or gives strong links, else try reroll first!
    const rerollCost = getRerollCost(state.rerollsThisWave, state.difficulty);
    if (
      (!bestMove || bestMove.score < 26) &&
      rerollsDone < 2 &&
      state.credits >= rerollCost + 4
    ) {
      state = applyGameAction(state, { type: 'REROLL_SHOP' });
      rerollsDone += 1;
      continue;
    }

    if (bestMove) {
      state = applyGameAction(state, {
        type: 'BUY_AND_PLACE',
        offerId: bestMove.offerId,
        col: bestMove.col,
        row: bestMove.row,
      });
      continue;
    }

    const emptyUnlocked = unlockedCells.filter((c) => c.module === null);
    if (emptyUnlocked.length <= 1) {
      if (state.highVoltageUsesLeft > 0 && state.wave >= 3 && state.wave <= 9) {
        state = applyGameAction(state, { type: 'HIGH_VOLTAGE_EXPAND' });
        continue;
      }
      const expandCost = getExpandCellCost(state.expandedOuterCount);
      if (state.credits >= expandCost) {
        const expandable = state.grid.find((c) => isCellExpandable(state.grid, c.col, c.row));
        if (expandable) {
          state = applyGameAction(state, {
            type: 'UNLOCK_CELL',
            col: expandable.col,
            row: expandable.row,
          });
          continue;
        }
      }
    }

    break;
  }

  return state;
}
