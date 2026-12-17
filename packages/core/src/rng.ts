export class SeededRng {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  public static fromState(state: number): SeededRng {
    return new SeededRng(state >>> 0);
  }

  public getState(): number {
    return this.state >>> 0;
  }

  /**
   * Mulberry32 deterministic PRNG returning a float in [0, 1).
   */
  public next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  public nextRange(min: number, max: number): number {
    if (!Number.isFinite(min) || !Number.isFinite(max)) {
      throw new Error(`SeededRng.nextRange requires finite bounds: [${min}, ${max}]`);
    }
    if (max < min) {
      throw new Error(`SeededRng.nextRange requires max >= min: [${min}, ${max}]`);
    }
    return min + this.next() * (max - min);
  }

  public nextInt(minInclusive: number, maxInclusive: number): number {
    const low = Math.ceil(minInclusive);
    const high = Math.floor(maxInclusive);
    if (high < low) {
      throw new Error(`SeededRng.nextInt invalid range: [${minInclusive}, ${maxInclusive}]`);
    }
    return low + Math.floor(this.next() * (high - low + 1));
  }

  public pick<T>(items: readonly T[]): T {
    if (items.length === 0) {
      throw new Error('SeededRng.pick cannot pick from an empty array.');
    }
    const index = this.nextInt(0, items.length - 1);
    const picked = items[index];
    if (picked === undefined) {
      throw new Error(`SeededRng.pick index out of range: ${index}`);
    }
    return picked;
  }
}
