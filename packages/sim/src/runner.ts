import {
  applyHelloWorldAction,
  computeStateHash,
  createHelloWorldState,
  SeededRng,
  stepHelloWorld,
  validateHelloWorldState,
  type HelloWorldAction,
} from '@my-game/core';

export interface SimConfig {
  readonly episodes: number;
  readonly stepsPerEpisode: number;
  readonly baseSeed: number;
  readonly stepMs?: number;
}

export interface SimReport {
  readonly episodes: number;
  readonly totalSteps: number;
  readonly anomalyCount: number;
  readonly averageScore: number;
  readonly maxScore: number;
  readonly sampleChecksum: string;
  readonly elapsedMs: number;
}

export function runHelloWorldSimulation(config: SimConfig): SimReport {
  const startMs = Date.now();
  const stepMs = config.stepMs ?? 16.6667;
  let totalScore = 0;
  let maxScore = 0;
  let anomalyCount = 0;
  let sampleChecksum = '';

  for (let ep = 0; ep < config.episodes; ep += 1) {
    const seed = (config.baseSeed + ep * 7919) >>> 0;
    const botRng = new SeededRng(seed ^ 0xa5a5a5a5);
    let state = createHelloWorldState(seed);

    for (let step = 0; step < config.stepsPerEpisode; step += 1) {
      if (step % 15 === 0) {
        const roll = botRng.next();
        let action: HelloWorldAction;
        if (roll < 0.7) {
          action = {
            type: 'TAP',
            x: botRng.nextRange(0.1, 0.9),
            y: botRng.nextRange(0.1, 0.9),
          };
        } else if (roll < 0.9) {
          action = { type: 'PULSE_BURST' };
        } else {
          action = { type: 'TOGGLE_MODE' };
        }
        state = applyHelloWorldAction(state, action);
      }

      state = stepHelloWorld(state, stepMs);
      const errors = validateHelloWorldState(state);
      if (errors.length > 0) {
        anomalyCount += errors.length;
        break;
      }
    }

    if (ep === 0) {
      sampleChecksum = computeStateHash(state);
    }

    totalScore += state.score;
    if (state.score > maxScore) {
      maxScore = state.score;
    }
  }

  return {
    episodes: config.episodes,
    totalSteps: config.episodes * config.stepsPerEpisode,
    anomalyCount,
    averageScore: config.episodes > 0 ? Math.round(totalScore / config.episodes) : 0,
    maxScore,
    sampleChecksum,
    elapsedMs: Math.max(1, Date.now() - startMs),
  };
}
