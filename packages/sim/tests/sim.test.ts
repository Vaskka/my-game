import { describe, expect, it } from 'vitest';
import { runHexCoreSimulation } from '../src/index.js';

describe('@my-game/sim Hex-Core headless simulation', () => {
  it('completes deterministic multi-run Hex-Core simulations with 0 anomalies', () => {
    const reportA = runHexCoreSimulation({ runs: 10, baseSeed: 2026, maxWavesPerRun: 12 });
    const reportB = runHexCoreSimulation({ runs: 10, baseSeed: 2026, maxWavesPerRun: 12 });

    expect(reportA.anomalyCount).toBe(0);
    expect(reportA.avgWaveReached).toBeGreaterThanOrEqual(4);
    expect(reportA.avgScore).toBeGreaterThan(500);
    expect(reportA.sampleChecksum).toBe(reportB.sampleChecksum);
  }, 15_000);
});
