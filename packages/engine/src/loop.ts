import type { IPlatformHost } from '@my-game/core';

export interface FixedLoopHandlers {
  readonly fixedStepMs: number;
  readonly onUpdate: (dtMs: number) => void;
  readonly onRender: (fps: number) => void;
}

export class FixedTimestepLoop {
  private readonly host: IPlatformHost;
  private readonly handlers: FixedLoopHandlers;
  private rafHandle: number | null = null;
  private lastTimestampMs: number | null = null;
  private accumulatorMs = 0;
  private smoothedFps = 60;
  private running = false;

  constructor(host: IPlatformHost, handlers: FixedLoopHandlers) {
    this.host = host;
    this.handlers = handlers;
  }

  public start(): void {
    if (this.running) {
      return;
    }
    this.running = true;
    this.lastTimestampMs = null;
    this.accumulatorMs = 0;
    this.rafHandle = this.host.requestFrame(this.tick);
  }

  public stop(): void {
    if (!this.running) {
      return;
    }
    this.running = false;
    if (this.rafHandle !== null) {
      this.host.cancelFrame(this.rafHandle);
      this.rafHandle = null;
    }
  }

  private readonly tick = (timestampMs: number): void => {
    if (!this.running) {
      return;
    }

    const nowMs = Number.isFinite(timestampMs) ? timestampMs : this.host.now();
    if (this.lastTimestampMs === null) {
      this.lastTimestampMs = nowMs;
    }

    const rawDelta = Math.max(0, Math.min(100, nowMs - this.lastTimestampMs));
    this.lastTimestampMs = nowMs;

    if (rawDelta > 0.5) {
      const instantFps = 1000 / rawDelta;
      this.smoothedFps = this.smoothedFps * 0.9 + Math.min(240, instantFps) * 0.1;
    }

    this.accumulatorMs += rawDelta;
    const step = this.handlers.fixedStepMs;
    let guard = 0;
    while (this.accumulatorMs >= step && guard < 6) {
      this.handlers.onUpdate(step);
      this.accumulatorMs -= step;
      guard += 1;
    }

    this.handlers.onRender(Math.round(this.smoothedFps));
    this.rafHandle = this.host.requestFrame(this.tick);
  };
}
