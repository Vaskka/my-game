import { parentPort, workerData } from 'node:worker_threads';
import {
  applyGameAction,
  computeBoardSynergies,
  createGameState,
  SeededRng,
  stepGame,
  validateGameState,
  type ModuleKind,
} from '@my-game/core';
import {
  playBotDraft,
  playBotPrep,
  type BotKind,
  type SynergyArchetype,
} from './bots.js';

export interface WorkerJobSlice {
  readonly bot: BotKind;
  readonly archetype?: SynergyArchetype;
  readonly difficulty: number;
  readonly runs: number;
  readonly baseSeed: number;
}

export interface SliceAccumulator {
  readonly key: string;
  readonly bot: BotKind;
  readonly archetype: SynergyArchetype | 'none';
  readonly difficulty: number;
  runs: number;
  victories: number;
  breakerTriggers: number;
  totalWave: number;
  totalScore: number;
  totalCombatMs: number;
  totalPeakDps: number;
  crashes: number;
  deadlocks: number;
  anomalies: number;
  failWaveCounts: number[]; // index 0..12
  waveCreditsSum: number[]; // index 1..12
  waveDpsSum: number[]; // index 1..12
  waveHpSum: number[]; // index 1..12
  waveSamples: number[]; // index 1..12
  moduleOwnedRuns: Record<string, number>;
  moduleOwnedWins: Record<string, number>;
  protocolOffered: Record<string, number>;
  protocolOfferedWins: Record<string, number>;
  protocolPicked: Record<string, number>;
  protocolPickedWins: Record<string, number>;
}

function createAccumulator(job: WorkerJobSlice): SliceAccumulator {
  return {
    key: `${job.bot}:${job.archetype ?? 'none'}:A${job.difficulty}`,
    bot: job.bot,
    archetype: job.archetype ?? 'none',
    difficulty: job.difficulty,
    runs: 0,
    victories: 0,
    breakerTriggers: 0,
    totalWave: 0,
    totalScore: 0,
    totalCombatMs: 0,
    totalPeakDps: 0,
    crashes: 0,
    deadlocks: 0,
    anomalies: 0,
    failWaveCounts: new Array<number>(13).fill(0),
    waveCreditsSum: new Array<number>(13).fill(0),
    waveDpsSum: new Array<number>(13).fill(0),
    waveHpSum: new Array<number>(13).fill(0),
    waveSamples: new Array<number>(13).fill(0),
    moduleOwnedRuns: {},
    moduleOwnedWins: {},
    protocolOffered: {},
    protocolOfferedWins: {},
    protocolPicked: {},
    protocolPickedWins: {},
  };
}

function runSlice(job: WorkerJobSlice): SliceAccumulator {
  const acc = createAccumulator(job);

  for (let i = 0; i < job.runs; i += 1) {
    const seed = (job.baseSeed + i * 2654435761) >>> 0;
    const botRng = new SeededRng((seed ^ 0x5f3759df) >>> 0);
    const botCtx = {
      bot: job.bot,
      ...(job.archetype !== undefined ? { archetype: job.archetype } : {}),
      rng: botRng,
    };

    try {
      let state = createGameState({
        seed,
        edition: 'steam_premium',
        startInTitle: false,
        difficulty: job.difficulty,
        ignoreMetaBonuses: true,
      });
      state = applyGameAction(state, { type: 'SET_SPEED', speed: 2 });

      const offeredThisRun = new Set<string>();
      const pickedThisRun = new Set<string>();
      const overloadPickedThisRun = new Set<string>();
      let guard = 0;
      const MAX_STEPS = 16000;

      let cachedSynergies: ReturnType<typeof computeBoardSynergies> | null = null;
      while (state.phase !== 'victory' && state.phase !== 'gameover' && guard < MAX_STEPS) {
        if (state.phase === 'prep') {
          state = playBotPrep(state, botCtx);
          const w = Math.min(12, state.wave);
          const syn = computeBoardSynergies(state);
          cachedSynergies = syn;
          acc.waveCreditsSum[w] = (acc.waveCreditsSum[w] ?? 0) + state.credits;
          acc.waveDpsSum[w] = (acc.waveDpsSum[w] ?? 0) + syn.totalEstimatedDps;
          acc.waveHpSum[w] = (acc.waveHpSum[w] ?? 0) + state.coreHp;
          acc.waveSamples[w] = (acc.waveSamples[w] ?? 0) + 1;
          state = applyGameAction(state, { type: 'START_WAVE' });
        } else if (state.phase === 'draft') {
          cachedSynergies = null;
          const choices = state.draftChoices;
          const prevProtocols = state.activeProtocols;
          state = playBotDraft(state, botCtx);
          const newlyPicked: string[] = [];
          for (const pid of Object.keys(state.activeProtocols)) {
            if ((state.activeProtocols[pid] ?? 0) > (prevProtocols[pid] ?? 0)) {
              newlyPicked.push(pid);
            }
          }
          if (newlyPicked.length === 1) {
            for (const pid of choices) offeredThisRun.add(pid);
            pickedThisRun.add(newlyPicked[0]!);
          } else if (newlyPicked.length > 1) {
            // Overload Take-All is gated by high HP, so exclude from 1-of-3 causal draft cohort
            for (const pid of newlyPicked) overloadPickedThisRun.add(pid);
          }
        } else if (state.phase === 'combat') {
          // 60ms base * 2x speed = 120ms sim delta + cached board synergies -> blazing fast!
          state = stepGame(state, 60, { headless: true, cachedSynergies });
        }

        if (guard % 25 === 0) {
          const errs = validateGameState(state);
          if (errs.length > 0) {
            acc.anomalies += errs.length;
            break;
          }
        }
        guard += 1;
      }

      const finalErrs = validateGameState(state);
      if (finalErrs.length > 0) {
        acc.anomalies += finalErrs.length;
      }
      if (guard >= MAX_STEPS) {
        acc.deadlocks += 1;
      }

      const won = state.phase === 'victory';
      acc.runs += 1;
      if (won) acc.victories += 1;
      else {
        const fw = Math.min(12, Math.max(1, state.wave));
        acc.failWaveCounts[fw] = (acc.failWaveCounts[fw] ?? 0) + 1;
      }
      if (state.breakerUsed) acc.breakerTriggers += 1;
      acc.totalWave += state.wave;
      acc.totalScore += state.score;
      acc.totalCombatMs += state.totalCombatMs;
      acc.totalPeakDps += state.peakEstimatedDps;

      // Track modules owned on final board
      const ownedModules = new Set<ModuleKind>();
      for (const c of state.grid) {
        if (c.module) ownedModules.add(c.module.kind);
      }
      for (const mk of ownedModules) {
        acc.moduleOwnedRuns[mk] = (acc.moduleOwnedRuns[mk] ?? 0) + 1;
        if (won) acc.moduleOwnedWins[mk] = (acc.moduleOwnedWins[mk] ?? 0) + 1;
      }

      // Track protocols offered vs picked on standard 1-of-3 choices (exact per-run cohort!)
      for (const pid of offeredThisRun) {
        if (overloadPickedThisRun.has(pid)) continue;
        acc.protocolOffered[pid] = (acc.protocolOffered[pid] ?? 0) + 1;
        if (won) acc.protocolOfferedWins[pid] = (acc.protocolOfferedWins[pid] ?? 0) + 1;
        if (pickedThisRun.has(pid)) {
          acc.protocolPicked[pid] = (acc.protocolPicked[pid] ?? 0) + 1;
          if (won) acc.protocolPickedWins[pid] = (acc.protocolPickedWins[pid] ?? 0) + 1;
        }
      }
    } catch {
      acc.crashes += 1;
      acc.runs += 1;
    }
  }

  return acc;
}

const jobs = workerData as readonly WorkerJobSlice[];
const results = jobs.map((job) => runSlice(job));
parentPort?.postMessage(results);
