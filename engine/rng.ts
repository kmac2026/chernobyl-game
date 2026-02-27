// ============================================================
// CHERNOBYL – Seedable RNG  (Mulberry32)
// All randomness in the engine flows through this class.
// The current internal state is stored in GameState.rngState
// so the full game can be replayed from seed + action log.
// ============================================================

export class RNG {
  private state: number;

  constructor(seed: number) {
    // Force 32-bit unsigned
    this.state = seed >>> 0;
    // Warm up
    this.next();
    this.next();
  }

  /** Returns a float in [0, 1) */
  next(): number {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Returns an integer in [lo, hi] inclusive */
  nextInt(lo: number, hi: number): number {
    return lo + Math.floor(this.next() * (hi - lo + 1));
  }

  /** Returns a single die roll 1–6 */
  rollDie(): number {
    return this.nextInt(1, 6);
  }

  /** Returns n independent die rolls */
  rollDice(n: number): number[] {
    return Array.from({ length: n }, () => this.rollDie());
  }

  /** Fisher-Yates shuffle, returns a new array */
  shuffle<T>(arr: readonly T[]): T[] {
    const result = [...arr];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }

  /** Snapshot of current state (store in GameState.rngState) */
  getState(): number {
    return this.state;
  }

  /** Restore from snapshot */
  static fromState(state: number): RNG {
    const rng = new RNG(0);
    rng.state = state;
    return rng;
  }
}
