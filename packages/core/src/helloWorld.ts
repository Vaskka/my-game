import { SeededRng } from './rng.js';

export type ArenaMode = 'drift' | 'orbit';

export interface OrbEntity {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly radius: number;
  readonly hueIndex: number;
  readonly energy: number;
}

export interface PulseRing {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly maxRadius: number;
  readonly alpha: number;
  readonly hueIndex: number;
}

export interface HelloWorldState {
  readonly seed: number;
  readonly rngState: number;
  readonly tick: number;
  readonly elapsedMs: number;
  readonly score: number;
  readonly combo: number;
  readonly comboTimerMs: number;
  readonly interactions: number;
  readonly mode: ArenaMode;
  readonly orbs: readonly OrbEntity[];
  readonly pulses: readonly PulseRing[];
  readonly nextEntityId: number;
}

export type HelloWorldAction =
  | { readonly type: 'TAP'; readonly x: number; readonly y: number }
  | { readonly type: 'PULSE_BURST' }
  | { readonly type: 'TOGGLE_MODE' }
  | { readonly type: 'RESET'; readonly seed?: number };

const DEFAULT_SEED = 20260401;
const INITIAL_ORB_COUNT = 12;
const MAX_PULSES = 24;
const COMBO_WINDOW_MS = 2600;

function clamp01(value: number): number {
  if (!Number.isFinite(value)) {
    return 0.5;
  }
  return Math.max(0.04, Math.min(0.96, value));
}

function clampSpeed(value: number, maxSpeed: number): number {
  if (value > maxSpeed) return maxSpeed;
  if (value < -maxSpeed) return -maxSpeed;
  return value;
}

export function createHelloWorldState(seed: number = DEFAULT_SEED): HelloWorldState {
  const normalizedSeed = (Math.trunc(seed) || DEFAULT_SEED) >>> 0;
  const rng = new SeededRng(normalizedSeed);
  const orbs: OrbEntity[] = [];

  for (let i = 0; i < INITIAL_ORB_COUNT; i += 1) {
    const angle = rng.nextRange(0, Math.PI * 2);
    const speed = rng.nextRange(0.08, 0.22);
    orbs.push({
      id: i + 1,
      x: rng.nextRange(0.12, 0.88),
      y: rng.nextRange(0.14, 0.86),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: rng.nextRange(0.022, 0.036),
      hueIndex: i % 4,
      energy: 0.4,
    });
  }

  return {
    seed: normalizedSeed,
    rngState: rng.getState(),
    tick: 0,
    elapsedMs: 0,
    score: 0,
    combo: 0,
    comboTimerMs: 0,
    interactions: 0,
    mode: 'drift',
    orbs,
    pulses: [],
    nextEntityId: INITIAL_ORB_COUNT + 1,
  };
}

export function applyHelloWorldAction(
  state: HelloWorldState,
  action: HelloWorldAction,
): HelloWorldState {
  switch (action.type) {
    case 'RESET': {
      return createHelloWorldState(action.seed ?? state.seed);
    }
    case 'TOGGLE_MODE': {
      const nextMode: ArenaMode = state.mode === 'drift' ? 'orbit' : 'drift';
      return {
        ...state,
        mode: nextMode,
        interactions: state.interactions + 1,
      };
    }
    case 'PULSE_BURST': {
      return triggerPulse(state, 0.5, 0.5, 0.42, 20);
    }
    case 'TAP': {
      const tx = clamp01(action.x);
      const ty = clamp01(action.y);
      return triggerPulse(state, tx, ty, 0.28, 10);
    }
  }
}

function triggerPulse(
  state: HelloWorldState,
  originX: number,
  originY: number,
  blastRadius: number,
  baseScore: number,
): HelloWorldState {
  const rng = SeededRng.fromState(state.rngState);
  let hitCount = 0;

  const nextOrbs = state.orbs.map((orb) => {
    const dx = orb.x - originX;
    const dy = orb.y - originY;
    const distSq = dx * dx + dy * dy;
    const dist = Math.sqrt(distSq);

    if (dist <= blastRadius + orb.radius) {
      hitCount += 1;
      const safeDist = dist > 0.0001 ? dist : 0.0001;
      const nx = dist > 0.0001 ? dx / safeDist : Math.cos(rng.nextRange(0, Math.PI * 2));
      const ny = dist > 0.0001 ? dy / safeDist : Math.sin(rng.nextRange(0, Math.PI * 2));
      const impulse = (1 - Math.min(1, dist / (blastRadius + orb.radius))) * 0.48 + 0.14;
      return {
        ...orb,
        vx: clampSpeed(orb.vx + nx * impulse, 0.85),
        vy: clampSpeed(orb.vy + ny * impulse, 0.85),
        energy: 1,
      };
    }
    return orb;
  });

  const nextCombo = hitCount > 0 ? state.combo + hitCount : Math.max(1, state.combo);
  const earned = baseScore + hitCount * (15 + Math.min(nextCombo, 20) * 3);

  const pulse: PulseRing = {
    id: state.nextEntityId,
    x: originX,
    y: originY,
    radius: 0.018,
    maxRadius: blastRadius,
    alpha: 0.95,
    hueIndex: state.interactions % 4,
  };

  const trimmedPulses =
    state.pulses.length >= MAX_PULSES
      ? [...state.pulses.slice(state.pulses.length - MAX_PULSES + 1), pulse]
      : [...state.pulses, pulse];

  return {
    ...state,
    rngState: rng.getState(),
    score: state.score + earned,
    combo: nextCombo,
    comboTimerMs: COMBO_WINDOW_MS,
    interactions: state.interactions + 1,
    orbs: nextOrbs,
    pulses: trimmedPulses,
    nextEntityId: state.nextEntityId + 1,
  };
}

export function stepHelloWorld(state: HelloWorldState, dtMs: number): HelloWorldState {
  if (!Number.isFinite(dtMs) || dtMs <= 0) {
    return state;
  }
  const safeDtMs = Math.min(dtMs, 100);
  const dtSec = safeDtMs / 1000;

  const nextOrbs = state.orbs.map((orb) => {
    let vx = orb.vx;
    let vy = orb.vy;

    if (state.mode === 'orbit') {
      const cx = 0.5 - orb.x;
      const cy = 0.5 - orb.y;
      const dist = Math.max(0.05, Math.sqrt(cx * cx + cy * cy));
      const pull = 0.45 * dtSec;
      const swirl = 0.32 * dtSec;
      vx += (cx / dist) * pull - (cy / dist) * swirl;
      vy += (cy / dist) * pull + (cx / dist) * swirl;
      vx *= Math.pow(0.92, dtSec * 10);
      vy *= Math.pow(0.92, dtSec * 10);
    } else {
      vx *= Math.pow(0.985, dtSec * 10);
      vy *= Math.pow(0.985, dtSec * 10);
      const speed = Math.sqrt(vx * vx + vy * vy);
      if (speed < 0.08) {
        const scale = speed > 0.0001 ? 0.08 / speed : 1;
        vx = speed > 0.0001 ? vx * scale : 0.08;
        vy = speed > 0.0001 ? vy * scale : 0.04;
      }
    }

    vx = clampSpeed(vx, 0.9);
    vy = clampSpeed(vy, 0.9);

    let x = orb.x + vx * dtSec;
    let y = orb.y + vy * dtSec;
    const minBound = orb.radius + 0.02;
    const maxBound = 1 - orb.radius - 0.02;

    if (x < minBound) {
      x = minBound;
      vx = Math.abs(vx);
    } else if (x > maxBound) {
      x = maxBound;
      vx = -Math.abs(vx);
    }

    if (y < minBound) {
      y = minBound;
      vy = Math.abs(vy);
    } else if (y > maxBound) {
      y = maxBound;
      vy = -Math.abs(vy);
    }

    const energy = Math.max(0.25, orb.energy - dtSec * 0.65);

    return {
      ...orb,
      x,
      y,
      vx,
      vy,
      energy,
    };
  });

  const nextPulses: PulseRing[] = [];
  for (const pulse of state.pulses) {
    const nextRadius = pulse.radius + dtSec * 0.68;
    const progress = nextRadius / pulse.maxRadius;
    if (progress < 1) {
      nextPulses.push({
        ...pulse,
        radius: nextRadius,
        alpha: Math.max(0, (1 - progress) * 0.95),
      });
    }
  }

  const nextComboTimerMs = Math.max(0, state.comboTimerMs - safeDtMs);
  const nextCombo = nextComboTimerMs > 0 ? state.combo : 0;

  return {
    ...state,
    tick: state.tick + 1,
    elapsedMs: state.elapsedMs + safeDtMs,
    combo: nextCombo,
    comboTimerMs: nextComboTimerMs,
    orbs: nextOrbs,
    pulses: nextPulses,
  };
}

export function validateHelloWorldState(state: HelloWorldState): readonly string[] {
  const errors: string[] = [];

  if (!Number.isFinite(state.score) || state.score < 0) {
    errors.push(`Invalid score: ${state.score}`);
  }
  if (!Number.isFinite(state.combo) || state.combo < 0) {
    errors.push(`Invalid combo: ${state.combo}`);
  }
  if (!Number.isFinite(state.elapsedMs) || state.elapsedMs < 0) {
    errors.push(`Invalid elapsedMs: ${state.elapsedMs}`);
  }

  for (const orb of state.orbs) {
    if (
      !Number.isFinite(orb.x) ||
      !Number.isFinite(orb.y) ||
      !Number.isFinite(orb.vx) ||
      !Number.isFinite(orb.vy) ||
      !Number.isFinite(orb.energy)
    ) {
      errors.push(`Orb #${orb.id} has non-finite fields`);
    }
    if (orb.x < 0 || orb.x > 1 || orb.y < 0 || orb.y > 1) {
      errors.push(`Orb #${orb.id} out of bounds: (${orb.x}, ${orb.y})`);
    }
  }

  for (const pulse of state.pulses) {
    if (!Number.isFinite(pulse.radius) || !Number.isFinite(pulse.alpha)) {
      errors.push(`Pulse #${pulse.id} has non-finite fields`);
    }
  }

  return errors;
}

export function computeStateHash(state: HelloWorldState): string {
  let hash = 2166136261;
  const mix = (n: number): void => {
    const quantized = Math.round(n * 10000);
    hash ^= quantized & 0xffffffff;
    hash = Math.imul(hash, 16777619) >>> 0;
  };

  mix(state.seed);
  mix(state.rngState);
  mix(state.tick);
  mix(state.score);
  mix(state.combo);
  mix(state.interactions);
  mix(state.mode === 'orbit' ? 1 : 0);

  for (const orb of state.orbs) {
    mix(orb.id);
    mix(orb.x);
    mix(orb.y);
    mix(orb.vx);
    mix(orb.vy);
  }

  return (hash >>> 0).toString(16).padStart(8, '0');
}
