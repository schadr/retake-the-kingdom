// SPDX-License-Identifier: GPL-3.0-only
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CAMPAIGN_SEED,
  DEFAULT_SETTINGS,
  SAVE_FORMAT_ID,
  SAVE_FORMAT_VERSION,
  addPoints,
  coordKey,
  createCampaign,
  createPrng,
  createSaveEnvelope,
  euclideanDistance,
  extractSaveMetadata,
  getEffectiveVolume,
  gridCoord,
  hashSeedToUint32,
  manhattanDistance,
  normalizeSeed,
  pointsEqual,
  resolveBackScreen,
  toGridCoord,
  updateSettings,
  validateSaveEnvelope,
  validateSettings,
  worldPoint,
} from '../src/sim/index.js';
import { createTopDownProjection } from '../src/render/projection.js';

describe('sim coordinates', () => {
  it('performs projection-agnostic point and grid arithmetic', () => {
    const origin = worldPoint(0, 0);
    const camp = addPoints(origin, worldPoint(2.75, -1.2));
    expect(camp).toEqual({ x: 2.75, y: -1.2 });
    expect(toGridCoord(camp)).toEqual({ x: 2, y: -2 });
    expect(pointsEqual(camp, worldPoint(2.75, -1.2))).toBe(true);
    expect(manhattanDistance(gridCoord(0, 0), gridCoord(3, -4))).toBe(7);
    expect(euclideanDistance(worldPoint(0, 0), worldPoint(3, 4))).toBe(5);
    expect(coordKey(gridCoord(-2, 5))).toBe('-2,5');
  });

  it('round-trips coordinates cleanly through the 2D top-down projection adapter', () => {
    const proj = createTopDownProjection({ tileSize: 48, originPx: 640, originPy: 360 });
    const pt = worldPoint(3.5, -2.25);
    const screen = proj.worldToScreen(pt);
    expect(screen).toEqual({ px: 808, py: 252 });
    expect(proj.screenToWorld(screen)).toEqual(pt);
    expect(proj.mode).toBe('top-down');
  });
});

describe('seeded PRNG', () => {
  it('normalizes blank or invalid seeds deterministically', () => {
    expect(normalizeSeed('')).toBe(DEFAULT_CAMPAIGN_SEED);
    expect(normalizeSeed('   ')).toBe(DEFAULT_CAMPAIGN_SEED);
    expect(normalizeSeed(undefined)).toBe(DEFAULT_CAMPAIGN_SEED);
    expect(normalizeSeed(Number.NaN)).toBe(DEFAULT_CAMPAIGN_SEED);
    expect(normalizeSeed(42.9)).toBe('42');
    expect(normalizeSeed('  IRON-7  ')).toBe('IRON-7');
  });

  it('produces identical sequences for identical seeds and diverges for different seeds', () => {
    expect(hashSeedToUint32('VARDUN-1')).toBe(hashSeedToUint32('  VARDUN-1 '));
    const a = createPrng('VARDUN-1');
    const b = createPrng('VARDUN-1');
    const c = createPrng('VARDUN-2');

    const seqA = Array.from({ length: 5 }, () => a.nextFloat());
    const seqB = Array.from({ length: 5 }, () => b.nextFloat());
    const seqC = Array.from({ length: 5 }, () => c.nextFloat());

    expect(seqA).toEqual(seqB);
    expect(seqA).not.toEqual(seqC);
    expect(a.getState()).toBe(b.getState());
  });

  it('returns integers within the requested half-open interval', () => {
    const prng = createPrng('RANGE-TEST');
    for (let i = 0; i < 50; i += 1) {
      const value = prng.nextInt(6, 9);
      expect(value).toBeGreaterThanOrEqual(6);
      expect(value).toBeLessThan(9);
    }
    expect(() => prng.nextInt(5, 5)).toThrow(RangeError);
  });
});

describe('settings validation', () => {
  it('clamps out-of-range volume and rejects malformed fields', () => {
    const validated = validateSettings({
      masterVolume: 145.6,
      muted: 'yes',
      reducedMotion: true,
      highContrast: 'no',
      viewMode: '3d-experimental',
    });
    expect(validated).toEqual({
      masterVolume: 100,
      muted: false,
      reducedMotion: true,
      highContrast: false,
      viewMode: 'top-down',
    });
  });

  it('handles non-object input and updates immutably', () => {
    expect(validateSettings(null)).toEqual(DEFAULT_SETTINGS);
    const updated = updateSettings(DEFAULT_SETTINGS, { masterVolume: -12, muted: true });
    expect(updated.masterVolume).toBe(0);
    expect(updated.muted).toBe(true);
    expect(getEffectiveVolume(updated)).toBe(0);
    expect(DEFAULT_SETTINGS.masterVolume).toBe(70);
  });
});

describe('campaign initialization and save envelope validation', () => {
  const timestamp = '2026-12-30T07:00:00.000Z';

  it('creates deterministic campaigns and round-trips save metadata', () => {
    const c1 = createCampaign({ id: 'camp-1', name: 'Deepwatch', seed: 'KH-101', timestamp });
    const c2 = createCampaign({ id: 'camp-1', name: 'Deepwatch', seed: 'KH-101', timestamp });
    expect(c1).toEqual(c2);
    expect(c1.gateStatus).toBe('sealed');
    expect(c1.campOrigin).toEqual({ x: 0, y: 0 });
    expect(c1.dwarvesCount).toBeGreaterThanOrEqual(6);
    expect(c1.dwarvesCount).toBeLessThanOrEqual(8);

    const envelope = createSaveEnvelope(c1, timestamp);
    expect(envelope.format).toBe(SAVE_FORMAT_ID);
    expect(envelope.formatVersion).toBe(SAVE_FORMAT_VERSION);

    const checked = validateSaveEnvelope(envelope);
    expect(checked.ok).toBe(true);
    if (checked.ok) {
      expect(extractSaveMetadata(checked.value)).toEqual({
        id: 'camp-1',
        name: 'Deepwatch',
        seed: 'KH-101',
        tick: 0,
        dwarvesCount: c1.dwarvesCount,
        reclaimedTiles: 16,
        createdAt: timestamp,
        updatedAt: timestamp,
        savedAt: timestamp,
        formatVersion: SAVE_FORMAT_VERSION,
      });
    }
  });

  it('rejects invalid versions, wrong formats, and malformed coordinates', () => {
    const campaign = createCampaign({ id: 'camp-2', seed: 'TEST', timestamp });
    const valid = createSaveEnvelope(campaign, timestamp);

    expect(validateSaveEnvelope({ ...valid, format: 'other-game' }).ok).toBe(false);
    expect(validateSaveEnvelope({ ...valid, formatVersion: 99 }).ok).toBe(false);
    expect(
      validateSaveEnvelope({
        ...valid,
        campaign: { ...valid.campaign, campOrigin: { x: Number.NaN, y: 0 } },
      }).ok,
    ).toBe(false);
    expect(
      validateSaveEnvelope({
        ...valid,
        campaign: { ...valid.campaign, tributeSent: { ore: -1, gems: 0, artifacts: 0 } },
      }).ok,
    ).toBe(false);
    expect(resolveBackScreen('settings')).toBe('main');
    expect(resolveBackScreen('campaign')).toBe('main');
  });
});
