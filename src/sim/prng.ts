// SPDX-License-Identifier: GPL-3.0-only

export const DEFAULT_CAMPAIGN_SEED = 'VARDUN-1';
export const MAX_SEED_LENGTH = 64;

export interface SeededPrng {
  /** Returns a deterministic pseudo-random float in [0, 1). */
  nextFloat(): number;
  /** Returns a deterministic integer in [minInclusive, maxExclusive). */
  nextInt(minInclusive: number, maxExclusive: number): number;
  /** Exposes current 32-bit unsigned PRNG state for reproducible snapshots. */
  getState(): number;
}

/**
 * Normalizes user-provided seed text while keeping empty input deterministic.
 */
export function normalizeSeed(raw: string | number | undefined): string {
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) {
      return DEFAULT_CAMPAIGN_SEED;
    }
    return String(Math.trunc(raw));
  }
  if (typeof raw !== 'string') {
    return DEFAULT_CAMPAIGN_SEED;
  }
  const trimmed = raw.trim().slice(0, MAX_SEED_LENGTH);
  return trimmed.length > 0 ? trimmed : DEFAULT_CAMPAIGN_SEED;
}

/**
 * FNV-1a 32-bit hash converting any normalized seed string into an unsigned seed integer.
 */
export function hashSeedToUint32(seed: string | number): number {
  const normalized = normalizeSeed(seed);
  let hash = 0x811c9dc5;
  for (let i = 0; i < normalized.length; i += 1) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Deterministic Mulberry32 PRNG for reproducible simulation ticks and tests.
 */
export function createPrng(seed: string | number): SeededPrng {
  let state = hashSeedToUint32(seed);

  const nextUint32 = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) >>> 0;
  };

  return {
    nextFloat(): number {
      return nextUint32() / 0x100000000;
    },
    nextInt(minInclusive: number, maxExclusive: number): number {
      const min = Math.ceil(minInclusive);
      const max = Math.floor(maxExclusive);
      if (max <= min) {
        throw new RangeError(
          `Expected maxExclusive (${maxExclusive}) > minInclusive (${minInclusive})`,
        );
      }
      const span = max - min;
      return min + Math.floor((nextUint32() / 0x100000000) * span);
    },
    getState(): number {
      return state >>> 0;
    },
  };
}
