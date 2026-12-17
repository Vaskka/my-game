import {
  applyGameAction,
  computeBoardSynergies,
  computeGameChecksum,
  createGameState,
  getExpandCellCost,
  isCellExpandable,
  MODULE_CATALOG,
  previewModuleDrop,
  stepGame,
  validateGameState,
  type GameState,
} from '@my-game/core';

export interface HexCoreSimConfig {
  readonly runs: number;
  readonly baseSeed: number;
  readonly maxWavesPerRun?: number;
}

export interface HexCoreSimReport {
  readonly runs: number;
  readonly victories: number;
  readonly winRate: number;
  readonly avgWaveReached: number;
  readonly avgScore: number;
  readonly anomalyCount: number;
  readonly sampleChecksum: string;
  readonly elapsedMs: number;
}

function playGreedyPrep(initial: GameState): GameState {
  let state = initial;

  for (let loop = 0; loop < 12; loop += 1) {
    let madeProgress = false;

    // 1. Try to merge any duplicate modules on board
    const occupied = state.grid.filter((c) => c.module !== null);
    outer: for (let i = 0; i < occupied.length; i += 1) {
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
          state = applyGameAction(state, {
            type: 'MOVE_OR_MERGE',
            fromCol: a.col,
            fromRow: a.row,
            toCol: b.col,
            toRow: b.row,
          });
          madeProgress = true;
          break outer;
        }
      }
    }
    if (madeProgress) continue;

    // 2. Try to buy best shop offer (prioritize direct merge, then synergy placement)
    const affordable = state.shop.filter((o) => !o.purchased && state.credits >= o.cost);
    if (affordable.length > 0) {
      let bestMove: { offerId: number; col: number; row: number; score: number } | null = null;
      const unlockedCells = state.grid.filter((c) => c.unlocked && !c.isCore);

      for (const offer of affordable) {
        for (const cell of unlockedCells) {
          const preview = previewModuleDrop(
            state,
            { source: 'shop', kind: offer.kind, tier: offer.tier },
            cell.col,
            cell.row,
          );
          if (preview.action === 'invalid') continue;
          const def = MODULE_CATALOG[offer.kind];
          let moveScore = preview.previewLinks.length * 14 + (def.category === 'weapon' ? 10 : 7);
          if (preview.action === 'merge') moveScore += 45;
          if (offer.kind === 'prism' || offer.kind === 'overclock') moveScore += 8;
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

    // 3. Expand board if nearly full
    const emptyUnlocked = state.grid.filter((c) => c.unlocked && !c.isCore && c.module === null);
    if (emptyUnlocked.length <= 1) {
      if (state.highVoltageUsesLeft > 0 && state.wave >= 3) {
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

    // 4. Free reroll if no affordable/useful cards
    if (state.rerollsThisWave === 0 && state.credits >= 4) {
      state = applyGameAction(state, { type: 'REROLL_SHOP' });
      continue;
    }

    break;
  }

  return state;
}

export function runHexCoreSimulation(config: HexCoreSimConfig): HexCoreSimReport {
  const startMs = Date.now();
  const maxWaves = config.maxWavesPerRun ?? 12;
  let victories = 0;
  let totalWaves = 0;
  let totalScore = 0;
  let anomalyCount = 0;
  let sampleChecksum = '';

  for (let i = 0; i < config.runs; i += 1) {
    const seed = (config.baseSeed + i * 7919) >>> 0;
    let state = createGameState({ seed, edition: 'steam_premium', startInTitle: false });
    state = applyGameAction(state, { type: 'SET_SPEED', speed: 2 });

    let guardSteps = 0;
    while (
      state.phase !== 'victory' &&
      state.phase !== 'gameover' &&
      state.wave <= maxWaves &&
      guardSteps < 40000
    ) {
      if (state.phase === 'prep') {
        state = playGreedyPrep(state);
        state = applyGameAction(state, { type: 'START_WAVE' });
      } else if (state.phase === 'draft') {
        const firstChoice = state.draftChoices[0];
        if (!firstChoice) break;
        state = applyGameAction(state, { type: 'PICK_PROTOCOL', protocolId: firstChoice });
      } else if (state.phase === 'combat') {
        state = stepGame(state, 50, { headless: true });
      }

      const errs = validateGameState(state);
      if (errs.length > 0) {
        anomalyCount += errs.length;
        break;
      }
      guardSteps += 1;
    }

    // Touch synergy computation to ensure zero crashes on final board
    computeBoardSynergies(state);

    if (i === 0) {
      sampleChecksum = computeGameChecksum(state);
    }
    if (state.phase === 'victory') {
      victories += 1;
    }
    totalWaves += state.wave;
    totalScore += state.score;
  }

  return {
    runs: config.runs,
    victories,
    winRate: config.runs > 0 ? Number((victories / config.runs).toFixed(3)) : 0,
    avgWaveReached: config.runs > 0 ? Number((totalWaves / config.runs).toFixed(2)) : 0,
    avgScore: config.runs > 0 ? Math.round(totalScore / config.runs) : 0,
    anomalyCount,
    sampleChecksum,
    elapsedMs: Math.max(1, Date.now() - startMs),
  };
}
