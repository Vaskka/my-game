import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  applyHelloWorldAction,
  assertValidPlatformAdapter,
  computeStateHash,
  createHelloWorldState,
  SeededRng,
  stepHelloWorld,
  validateHelloWorldState,
  type IPlatformAdapter,
} from '../src/index.js';

const testDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(testDir, '../../..');

function collectTsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectTsFiles(full));
    } else if (entry.name.endsWith('.ts')) {
      out.push(full);
    }
  }
  return out;
}

describe('@my-game/core foundation & architecture guardrails', () => {
  it('SeededRng produces bit-identical sequences for identical seeds', () => {
    const a = new SeededRng(123456);
    const b = new SeededRng(123456);
    for (let i = 0; i < 100; i += 1) {
      expect(a.next()).toBe(b.next());
    }
    expect(a.getState()).toBe(b.getState());
  });

  it('HelloWorld state transitions remain deterministic and valid', () => {
    let s1 = createHelloWorldState(42);
    let s2 = createHelloWorldState(42);
    s1 = stepHelloWorld(applyHelloWorldAction(s1, { type: 'PULSE_BURST' }), 16.6667);
    s2 = stepHelloWorld(applyHelloWorldAction(s2, { type: 'PULSE_BURST' }), 16.6667);
    expect(validateHelloWorldState(s1)).toEqual([]);
    expect(computeStateHash(s1)).toBe(computeStateHash(s2));
  });

  it('assertValidPlatformAdapter rejects Steam builds with ads enabled', () => {
    const fakeCanvas = { width: 100, height: 100, getContext: () => null };
    const badSteamAdapter: IPlatformAdapter = {
      edition: 'steam_premium',
      isAdEnabled: true,
      getCanvas: () => fakeCanvas,
      getViewport: () => ({ width: 1280, height: 720, dpr: 1, orientation: 'landscape' }),
      storageGet: async () => null,
      storageSet: async () => undefined,
      playAudio: () => undefined,
      showRewardedAd: async () => ({ completed: false }),
      unlockAchievement: async () => undefined,
    };

    expect(() => assertValidPlatformAdapter(badSteamAdapter)).toThrow(/must never enable ads/i);
  });

  it('recursively enforces zero DOM / wx globals across packages/core/src and packages/engine/src', () => {
    const forbiddenPattern = /\b(window|document|localStorage|sessionStorage|wx)\s*\./;
    const dirsToScan = [
      path.join(repoRoot, 'packages/core/src'),
      path.join(repoRoot, 'packages/engine/src'),
    ];

    for (const dir of dirsToScan) {
      const files = collectTsFiles(dir);
      expect(files.length).toBeGreaterThan(3);
      for (const file of files) {
        const content = fs.readFileSync(file, 'utf8');
        expect(forbiddenPattern.test(content), `Forbidden global found in ${file}`).toBe(false);
      }
    }
  });
});
