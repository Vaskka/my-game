import { runHexCoreSimulation } from './hexCoreRunner.js';

const report = runHexCoreSimulation({
  runs: 30,
  baseSeed: 20261217,
  maxWavesPerRun: 12,
});

console.log(JSON.stringify(report, null, 2));

if (report.anomalyCount > 0) {
  console.error(`Hex-Core simulation failed with ${report.anomalyCount} anomalies.`);
  process.exit(1);
}
