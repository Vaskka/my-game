import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';
import { MODULE_CATALOG, MODULE_KINDS, PROTOCOL_CATALOG } from '@my-game/core';
import { SYNERGY_ARCHETYPES, type BotKind, type SynergyArchetype } from './bots.js';
import type { SliceAccumulator, WorkerJobSlice } from './factoryWorker.js';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const simRoot = path.resolve(currentDir, '..');
const workerBundlePath = path.join(simRoot, 'dist', 'factoryWorker.mjs');

function mergeAccumulators(list: readonly SliceAccumulator[]): Map<string, SliceAccumulator> {
  const merged = new Map<string, SliceAccumulator>();

  for (const item of list) {
    const existing = merged.get(item.key);
    if (!existing) {
      merged.set(item.key, {
        ...item,
        failWaveCounts: [...item.failWaveCounts],
        waveCreditsSum: [...item.waveCreditsSum],
        waveDpsSum: [...item.waveDpsSum],
        waveHpSum: [...item.waveHpSum],
        waveSamples: [...item.waveSamples],
        moduleOwnedRuns: { ...item.moduleOwnedRuns },
        moduleOwnedWins: { ...item.moduleOwnedWins },
        protocolOffered: { ...item.protocolOffered },
        protocolOfferedWins: { ...item.protocolOfferedWins },
        protocolPicked: { ...item.protocolPicked },
        protocolPickedWins: { ...item.protocolPickedWins },
      });
      continue;
    }

    existing.runs += item.runs;
    existing.victories += item.victories;
    existing.breakerTriggers += item.breakerTriggers;
    existing.totalWave += item.totalWave;
    existing.totalScore += item.totalScore;
    existing.totalCombatMs += item.totalCombatMs;
    existing.totalPeakDps += item.totalPeakDps;
    existing.crashes += item.crashes;
    existing.deadlocks += item.deadlocks;
    existing.anomalies += item.anomalies;

    for (let w = 0; w <= 12; w += 1) {
      existing.failWaveCounts[w] = (existing.failWaveCounts[w] ?? 0) + (item.failWaveCounts[w] ?? 0);
      existing.waveCreditsSum[w] = (existing.waveCreditsSum[w] ?? 0) + (item.waveCreditsSum[w] ?? 0);
      existing.waveDpsSum[w] = (existing.waveDpsSum[w] ?? 0) + (item.waveDpsSum[w] ?? 0);
      existing.waveHpSum[w] = (existing.waveHpSum[w] ?? 0) + (item.waveHpSum[w] ?? 0);
      existing.waveSamples[w] = (existing.waveSamples[w] ?? 0) + (item.waveSamples[w] ?? 0);
    }

    for (const [k, v] of Object.entries(item.moduleOwnedRuns)) {
      existing.moduleOwnedRuns[k] = (existing.moduleOwnedRuns[k] ?? 0) + v;
    }
    for (const [k, v] of Object.entries(item.moduleOwnedWins)) {
      existing.moduleOwnedWins[k] = (existing.moduleOwnedWins[k] ?? 0) + v;
    }
    for (const [k, v] of Object.entries(item.protocolOffered)) {
      existing.protocolOffered[k] = (existing.protocolOffered[k] ?? 0) + v;
    }
    for (const [k, v] of Object.entries(item.protocolOfferedWins)) {
      existing.protocolOfferedWins[k] = (existing.protocolOfferedWins[k] ?? 0) + v;
    }
    for (const [k, v] of Object.entries(item.protocolPicked)) {
      existing.protocolPicked[k] = (existing.protocolPicked[k] ?? 0) + v;
    }
    for (const [k, v] of Object.entries(item.protocolPickedWins)) {
      existing.protocolPickedWins[k] = (existing.protocolPickedWins[k] ?? 0) + v;
    }
  }

  return merged;
}

function build100kJobPlan(totalTargetRuns: number): WorkerJobSlice[] {
  const scale = totalTargetRuns / 100000;
  const scaled = (n: number): number => Math.max(10, Math.round(n * scale));
  const rawSpecs: { bot: BotKind; archetype?: SynergyArchetype; difficulty: number; runs: number }[] = [
    // RandomBot fuzzing & casual floor (15,000 runs)
    { bot: 'random', difficulty: 0, runs: scaled(15000) },
    // GreedyBot across A0..A4 (35,200 runs)
    { bot: 'greedy', difficulty: 0, runs: scaled(10200) },
    { bot: 'greedy', difficulty: 1, runs: scaled(8000) },
    { bot: 'greedy', difficulty: 2, runs: scaled(7000) },
    { bot: 'greedy', difficulty: 3, runs: scaled(5000) },
    { bot: 'greedy', difficulty: 4, runs: scaled(5000) },
  ];

  // SynergyBot across 6 archetypes × A0..A4 (49,800 runs -> exact 100,000 total!)
  const synByDiff = [12000, 10200, 9600, 9000, 9000];
  for (let diff = 0; diff <= 4; diff += 1) {
    const perArch = Math.round(scaled(synByDiff[diff]!) / SYNERGY_ARCHETYPES.length);
    for (const arch of SYNERGY_ARCHETYPES) {
      rawSpecs.push({ bot: 'synergy', archetype: arch, difficulty: diff, runs: perArch });
    }
  }

  // Split into fine-grained chunks of ~400 runs so all CPU cores stay evenly saturated!
  const slices: WorkerJobSlice[] = [];
  let seedCursor = 1000001;
  for (const spec of rawSpecs) {
    let remaining = spec.runs;
    while (remaining > 0) {
      const chunk = Math.min(400, remaining);
      slices.push({
        bot: spec.bot,
        ...(spec.archetype !== undefined ? { archetype: spec.archetype } : {}),
        difficulty: spec.difficulty,
        runs: chunk,
        baseSeed: seedCursor,
      });
      seedCursor = (seedCursor + chunk * 97 + 131) >>> 0;
      remaining -= chunk;
    }
  }
  return slices;
}

async function runParallel(totalRuns: number): Promise<{
  readonly elapsedMs: number;
  readonly merged: Map<string, SliceAccumulator>;
}> {
  if (!fs.existsSync(workerBundlePath)) {
    throw new Error(`Worker bundle missing at ${workerBundlePath}. Run build:worker first.`);
  }

  const startMs = Date.now();
  const slices = build100kJobPlan(totalRuns);
  const workerCount = Math.max(2, Math.min(11, os.cpus().length - 1));
  const buckets: WorkerJobSlice[][] = Array.from({ length: workerCount }, () => []);

  slices.forEach((slice, idx) => {
    buckets[idx % workerCount]!.push(slice);
  });

  const workerResults = await Promise.all(
    buckets.map(
      (jobs) =>
        new Promise<SliceAccumulator[]>((resolve, reject) => {
          const worker = new Worker(workerBundlePath, { workerData: jobs });
          worker.on('message', (msg: SliceAccumulator[]) => resolve(msg));
          worker.on('error', reject);
          worker.on('exit', (code) => {
            if (code !== 0) reject(new Error(`Worker exited with code ${code}`));
          });
        }),
    ),
  );

  const flat = workerResults.flat();
  return {
    elapsedMs: Math.max(1, Date.now() - startMs),
    merged: mergeAccumulators(flat),
  };
}

function pct(n: number, d: number): string {
  if (d <= 0) return '0.0%';
  return `${((n / d) * 100).toFixed(1)}%`;
}

async function main(): Promise<void> {
  const totalArg = Number(process.argv[2]) || 100000;
  const outJsonPath = process.argv[3] || path.join(simRoot, 'dist', 'balance_snapshot.json');

  const { elapsedMs, merged } = await runParallel(totalArg);
  const allSlices = Array.from(merged.values());

  let totalRuns = 0;
  let totalCrashes = 0;
  let totalDeadlocks = 0;
  let totalAnomalies = 0;
  for (const s of allSlices) {
    totalRuns += s.runs;
    totalCrashes += s.crashes;
    totalDeadlocks += s.deadlocks;
    totalAnomalies += s.anomalies;
  }

  // Aggregate by Bot x Difficulty
  const botDiffMap = new Map<string, { runs: number; wins: number; waves: number; combatMs: number; breakers: number; dps: number }>();
  for (const s of allSlices) {
    const k = `${s.bot}|A${s.difficulty}`;
    const cur = botDiffMap.get(k) ?? { runs: 0, wins: 0, waves: 0, combatMs: 0, breakers: 0, dps: 0 };
    cur.runs += s.runs;
    cur.wins += s.victories;
    cur.waves += s.totalWave;
    cur.combatMs += s.totalCombatMs;
    cur.breakers += s.breakerTriggers;
    cur.dps += s.totalPeakDps;
    botDiffMap.set(k, cur);
  }

  // Aggregate Archetypes across A0..A4 (and A0..A2 focus)
  const archStats = SYNERGY_ARCHETYPES.map((arch) => {
    const matching = allSlices.filter((s) => s.bot === 'synergy' && s.archetype === arch);
    const runs = matching.reduce((a, b) => a + b.runs, 0);
    const wins = matching.reduce((a, b) => a + b.victories, 0);
    const a0 = matching.find((s) => s.difficulty === 0);
    const a2 = matching.find((s) => s.difficulty === 2);
    const a4 = matching.find((s) => s.difficulty === 4);
    return {
      archetype: arch,
      runs,
      overallWr: runs > 0 ? Number(((wins / runs) * 100).toFixed(1)) : 0,
      a0Wr: a0 && a0.runs > 0 ? Number(((a0.victories / a0.runs) * 100).toFixed(1)) : 0,
      a2Wr: a2 && a2.runs > 0 ? Number(((a2.victories / a2.runs) * 100).toFixed(1)) : 0,
      a4Wr: a4 && a4.runs > 0 ? Number(((a4.victories / a4.runs) * 100).toFixed(1)) : 0,
    };
  });

  // Module & Protocol Win-Rate Contribution Delta computed on Greedy + Synergy (A0..A4)
  const skillSlices = allSlices.filter((s) => s.bot !== 'random');
  const skillRuns = skillSlices.reduce((a, b) => a + b.runs, 0);
  const skillWins = skillSlices.reduce((a, b) => a + b.victories, 0);
  const skillBaselineWr = skillRuns > 0 ? (skillWins / skillRuns) * 100 : 0;

  // Module Win-Rate Lift (relative to mean module WR to eliminate survival-count bias)
  const rawModuleMetrics = MODULE_KINDS.map((mk) => {
    const owned = skillSlices.reduce((a, b) => a + (b.moduleOwnedRuns[mk] ?? 0), 0);
    const wins = skillSlices.reduce((a, b) => a + (b.moduleOwnedWins[mk] ?? 0), 0);
    const wr = owned > 0 ? (wins / owned) * 100 : 0;
    return { mk, owned, wr };
  });
  const meanModuleWr =
    rawModuleMetrics.reduce((a, b) => a + b.wr, 0) / Math.max(1, rawModuleMetrics.length);

  const moduleStats = rawModuleMetrics
    .map(({ mk, owned, wr }) => {
      const delta = wr - meanModuleWr;
      const flag = delta > 10 ? 'OP' : delta < -10 ? 'WEAK' : 'OK';
      return {
        kind: mk,
        name: MODULE_CATALOG[mk].name,
        category: MODULE_CATALOG[mk].categoryLabel,
        pickRate: Number(((owned / Math.max(1, skillRuns)) * 100).toFixed(1)),
        winRate: Number(wr.toFixed(1)),
        deltaWr: Number(delta.toFixed(1)),
        flag,
      };
    })
    .sort((a, b) => b.deltaWr - a.deltaWr);

  // Protocol Stratified Causal Lift (Mantel-Haenszel across Bot x Archetype x Difficulty strata)
  // Eliminates bot skill, difficulty, archetype, and HP-gated Overload confounding!
  const protocolStats = PROTOCOL_CATALOG.map((p) => {
    let offered = 0;
    let picked = 0;
    let pickedWins = 0;
    let skipped = 0;
    let skippedWins = 0;
    let mhNum = 0;
    let mhDen = 0;
    for (const s of skillSlices) {
      const off = s.protocolOffered[p.id] ?? 0;
      const offW = s.protocolOfferedWins[p.id] ?? 0;
      const pk = s.protocolPicked[p.id] ?? 0;
      const pkW = s.protocolPickedWins[p.id] ?? 0;
      const sk = Math.max(0, off - pk);
      const skW = Math.max(0, offW - pkW);
      offered += off;
      picked += pk;
      pickedWins += pkW;
      skipped += sk;
      skippedWins += skW;
      if (pk >= 5 && sk >= 5) {
        const w = (pk * sk) / (pk + sk);
        const diff = pkW / pk - skW / sk;
        mhNum += w * diff;
        mhDen += w;
      }
    }
    const pickedWr = picked > 0 ? (pickedWins / picked) * 100 : 0;
    const skippedWr = skipped > 0 ? (skippedWins / skipped) * 100 : 0;
    const delta = mhDen > 0 ? (mhNum / mhDen) * 100 : pickedWr - skippedWr;
    const flag = delta > 12 ? 'OP' : delta < -10 ? 'WEAK' : 'OK';
    return {
      id: p.id,
      name: p.name,
      tag: p.tag,
      pickRateWhenOffered: Number(((picked / Math.max(1, offered)) * 100).toFixed(1)),
      pickedRuns: picked,
      winRate: Number(pickedWr.toFixed(1)),
      skippedWinRate: Number(skippedWr.toFixed(1)),
      deltaWr: Number(delta.toFixed(1)),
      flag,
    };
  }).sort((a, b) => b.deltaWr - a.deltaWr);

  // Wave Economy & Choke Points (A0 + A2 Greedy/Synergy combined)
  const waveCurve = [];
  for (let w = 1; w <= 12; w += 1) {
    const samples = skillSlices.reduce((a, b) => a + (b.waveSamples[w] ?? 0), 0);
    const avgCredits = samples > 0 ? Math.round(skillSlices.reduce((a, b) => a + (b.waveCreditsSum[w] ?? 0), 0) / samples) : 0;
    const avgDps = samples > 0 ? Math.round(skillSlices.reduce((a, b) => a + (b.waveDpsSum[w] ?? 0), 0) / samples) : 0;
    const avgHp = samples > 0 ? Math.round(skillSlices.reduce((a, b) => a + (b.waveHpSum[w] ?? 0), 0) / samples) : 0;
    const fails = skillSlices.reduce((a, b) => a + (b.failWaveCounts[w] ?? 0), 0);
    waveCurve.push({ wave: w, samples, avgCredits, avgDps, avgHp, fails });
  }

  const summary = {
    totalRuns,
    elapsedMs,
    throughputRunsPerSec: Math.round((totalRuns / elapsedMs) * 1000),
    crashes: totalCrashes,
    deadlocks: totalDeadlocks,
    anomalies: totalAnomalies,
    skillBaselineWr: Number(skillBaselineWr.toFixed(1)),
    botDifficultyTable: Array.from(botDiffMap.entries()).map(([k, v]) => {
      const avgWave = Number((v.waves / v.runs).toFixed(2));
      // Real-time duration estimate at 1x speed (combat seconds + ~12s prep/draft per wave)
      const avgCombatSec = v.combatMs / v.runs / 1000;
      const estRealMinutes = Number(((avgCombatSec + avgWave * 11) / 60).toFixed(2));
      return {
        group: k,
        runs: v.runs,
        winRate: pct(v.wins, v.runs),
        avgWave,
        estRealMinutes,
        breakerRate: pct(v.breakers, v.runs),
        avgPeakDps: Math.round(v.dps / v.runs),
      };
    }),
    archetypes: archStats,
    modules: moduleStats,
    protocols: protocolStats,
    waveCurve,
  };

  fs.mkdirSync(path.dirname(outJsonPath), { recursive: true });
  fs.writeFileSync(outJsonPath, JSON.stringify(summary, null, 2));

  console.log(
    JSON.stringify(
      {
        totalRuns: summary.totalRuns,
        elapsedMs: summary.elapsedMs,
        throughputRunsPerSec: summary.throughputRunsPerSec,
        crashes: summary.crashes,
        deadlocks: summary.deadlocks,
        anomalies: summary.anomalies,
        skillBaselineWr: summary.skillBaselineWr,
        botDifficultyTable: summary.botDifficultyTable,
        archetypes: summary.archetypes,
        flaggedModules: summary.modules.filter((m) => m.flag !== 'OK'),
        flaggedProtocols: summary.protocols.filter((p) => p.flag !== 'OK'),
        topModules: summary.modules.slice(0, 4),
        bottomModules: summary.modules.slice(-4),
        waveCurve: summary.waveCurve,
      },
      null,
      2,
    ),
  );

  if (totalCrashes > 0 || totalDeadlocks > 0 || totalAnomalies > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
