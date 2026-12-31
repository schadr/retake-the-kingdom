// SPDX-License-Identifier: GPL-3.0-only
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CAMPAIGN_SEED,
  DEFAULT_SETTINGS,
  DEFAULT_TICK_RATE_HZ,
  MAX_CAMPAIGN_NAME_LENGTH,
  MAX_SEED_LENGTH,
  SAVE_FORMAT_ID,
  SAVE_FORMAT_VERSION,
  SETTINGS_SCHEMA_VERSION,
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
  normalizeCampaignName,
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
    expect(toGridCoord(worldPoint(3, -4))).toEqual({ x: 3, y: -4 });
    expect(gridCoord(2.9, -2.9)).toEqual({ x: 2, y: -2 });
    expect(pointsEqual(camp, worldPoint(2.75, -1.2))).toBe(true);
    expect(pointsEqual(camp, worldPoint(2.75, -1.3))).toBe(false);
    expect(pointsEqual(camp, worldPoint(2.0, -1.2))).toBe(false);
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
  it('normalizes blank, numeric, oversized, or invalid seeds deterministically', () => {
    expect(normalizeSeed('')).toBe(DEFAULT_CAMPAIGN_SEED);
    expect(normalizeSeed('   ')).toBe(DEFAULT_CAMPAIGN_SEED);
    expect(normalizeSeed(undefined)).toBe(DEFAULT_CAMPAIGN_SEED);
    expect(normalizeSeed(Number.NaN)).toBe(DEFAULT_CAMPAIGN_SEED);
    expect(normalizeSeed(Number.POSITIVE_INFINITY)).toBe(DEFAULT_CAMPAIGN_SEED);
    expect(normalizeSeed(Number.NEGATIVE_INFINITY)).toBe(DEFAULT_CAMPAIGN_SEED);
    expect(normalizeSeed(42.9)).toBe('42');
    expect(normalizeSeed(-7.8)).toBe('-7');
    expect(normalizeSeed(0)).toBe('0');
    expect(normalizeSeed('  IRON-7  ')).toBe('IRON-7');
    const longSeed = 'A'.repeat(MAX_SEED_LENGTH + 20);
    expect(normalizeSeed(longSeed)).toHaveLength(MAX_SEED_LENGTH);
  });

  it('produces identical sequences for identical seeds and diverges for different seeds', () => {
    expect(hashSeedToUint32('VARDUN-1')).toBe(hashSeedToUint32('  VARDUN-1 '));
    expect(hashSeedToUint32(42)).toBe(hashSeedToUint32('42'));
    const a = createPrng('VARDUN-1');
    const b = createPrng('VARDUN-1');
    const c = createPrng('VARDUN-2');

    const initialState = a.getState();
    const seqA = Array.from({ length: 5 }, () => a.nextFloat());
    const seqB = Array.from({ length: 5 }, () => b.nextFloat());
    const seqC = Array.from({ length: 5 }, () => c.nextFloat());

    expect(seqA).toEqual(seqB);
    expect(seqA).not.toEqual(seqC);
    expect(a.getState()).toBe(b.getState());
    expect(a.getState()).not.toBe(initialState);
    for (const val of seqA) {
      expect(val).toBeGreaterThanOrEqual(0);
      expect(val).toBeLessThan(1);
    }
  });

  it('returns integers within the requested half-open interval and validates bounds', () => {
    const prng = createPrng('RANGE-TEST');
    for (let i = 0; i < 50; i += 1) {
      const value = prng.nextInt(6, 9);
      expect(value).toBeGreaterThanOrEqual(6);
      expect(value).toBeLessThan(9);
      expect(Number.isInteger(value)).toBe(true);
    }
    expect(prng.nextInt(1.2, 3.0)).toBe(2);
    expect(() => prng.nextInt(5, 5)).toThrow(RangeError);
    expect(() => prng.nextInt(6, 5)).toThrow(RangeError);
    expect(() => prng.nextInt(1.2, 1.8)).toThrow(RangeError);
  });
});

describe('settings validation', () => {
  it('clamps out-of-range volume and rejects malformed fields', () => {
    expect(SETTINGS_SCHEMA_VERSION).toBe(1);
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

  it('handles non-object input, non-finite numbers, custom fallbacks, and immutable updates', () => {
    expect(validateSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(validateSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(validateSettings([])).toEqual(DEFAULT_SETTINGS);
    expect(validateSettings('invalid')).toEqual(DEFAULT_SETTINGS);

    const customFallback = { ...DEFAULT_SETTINGS, masterVolume: 45, highContrast: true };
    expect(
      validateSettings({ masterVolume: Number.NaN, viewMode: 'top-down' }, customFallback),
    ).toEqual(customFallback);
    expect(
      validateSettings({ masterVolume: Number.POSITIVE_INFINITY }, customFallback).masterVolume,
    ).toBe(45);

    const updated = updateSettings(DEFAULT_SETTINGS, { masterVolume: -12, muted: true });
    expect(updated.masterVolume).toBe(0);
    expect(updated.muted).toBe(true);
    expect(getEffectiveVolume(updated)).toBe(0);
    expect(getEffectiveVolume({ ...DEFAULT_SETTINGS, masterVolume: 55, muted: false })).toBe(55);
    expect(DEFAULT_SETTINGS.masterVolume).toBe(70);
  });
});

describe('campaign initialization and save envelope validation', () => {
  const timestamp = '2026-12-30T07:00:00.000Z';

  it('normalizes campaign names and creates deterministic campaigns with fallback ids', () => {
    expect(normalizeCampaignName(undefined, 'VARDUN-1')).toBe('Vardun Gate (VARDUN-1)');
    expect(normalizeCampaignName('   ', 'LONGSEEDVALUE12345')).toBe('Vardun Gate (LONGSEEDVALU)');
    expect(normalizeCampaignName('  Iron Citadel  ', 'SEED')).toBe('Iron Citadel');
    expect(normalizeCampaignName('X'.repeat(MAX_CAMPAIGN_NAME_LENGTH + 10), 'SEED')).toHaveLength(
      MAX_CAMPAIGN_NAME_LENGTH,
    );

    const c1 = createCampaign({ id: 'camp-1', name: 'Deepwatch', seed: 'KH-101', timestamp });
    const c2 = createCampaign({ id: 'camp-1', name: 'Deepwatch', seed: 'KH-101', timestamp });
    expect(c1).toEqual(c2);
    expect(c1.tick).toBe(0);
    expect(c1.tickRateHz).toBe(DEFAULT_TICK_RATE_HZ);
    expect(c1.gateStatus).toBe('sealed');
    expect(c1.campOrigin).toEqual({ x: 0, y: 0 });
    expect(c1.dwarvesCount).toBeGreaterThanOrEqual(6);
    expect(c1.dwarvesCount).toBeLessThanOrEqual(8);
    expect(c1.reclaimedTiles).toBe(16);
    expect(c1.tributeSent).toEqual({ ore: 0, gems: 0, artifacts: 0 });

    const blankIdCampaign = createCampaign({ id: '   ', seed: '  ', timestamp });
    expect(blankIdCampaign.id).toBe(`campaign-${DEFAULT_CAMPAIGN_SEED}`);
    expect(blankIdCampaign.name).toBe(`Vardun Gate (${DEFAULT_CAMPAIGN_SEED})`);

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

  it('accepts unbarred gateStatus and trims validated string fields', () => {
    const campaign = createCampaign({ id: '  camp-unbarred ', name: ' Gatefall ', seed: ' S-1 ', timestamp });
    const valid = createSaveEnvelope({ ...campaign, gateStatus: 'unbarred', tick: 120 }, timestamp);
    const checked = validateSaveEnvelope(valid);
    expect(checked.ok).toBe(true);
    if (checked.ok) {
      expect(checked.value.campaign.id).toBe('camp-unbarred');
      expect(checked.value.campaign.name).toBe('Gatefall');
      expect(checked.value.campaign.seed).toBe('S-1');
      expect(checked.value.campaign.gateStatus).toBe('unbarred');
    }
  });

  it('rejects malformed envelopes, versions, timestamps, and campaign fields', () => {
    const campaign = createCampaign({ id: 'camp-2', seed: 'TEST', timestamp });
    const valid = createSaveEnvelope(campaign, timestamp);

    expect(validateSaveEnvelope(null).ok).toBe(false);
    expect(validateSaveEnvelope([]).ok).toBe(false);
    expect(validateSaveEnvelope({ ...valid, format: 'other-game' }).ok).toBe(false);
    expect(validateSaveEnvelope({ ...valid, formatVersion: 99 }).ok).toBe(false);
    expect(validateSaveEnvelope({ ...valid, savedAt: 'not-a-date' }).ok).toBe(false);
    expect(validateSaveEnvelope({ ...valid, savedAt: '' }).ok).toBe(false);
    expect(validateSaveEnvelope({ ...valid, campaign: null }).ok).toBe(false);
    expect(validateSaveEnvelope({ ...valid, campaign: { ...valid.campaign, id: '' } }).ok).toBe(false);
    expect(
      validateSaveEnvelope({ ...valid, campaign: { ...valid.campaign, name: '   ' } }).ok,
    ).toBe(false);
    expect(
      validateSaveEnvelope({
        ...valid,
        campaign: { ...valid.campaign, name: 'A'.repeat(MAX_CAMPAIGN_NAME_LENGTH + 1) },
      }).ok,
    ).toBe(false);
    expect(
      validateSaveEnvelope({ ...valid, campaign: { ...valid.campaign, seed: '' } }).ok,
    ).toBe(false);
    expect(
      validateSaveEnvelope({ ...valid, campaign: { ...valid.campaign, tick: -1 } }).ok,
    ).toBe(false);
    expect(
      validateSaveEnvelope({ ...valid, campaign: { ...valid.campaign, tick: 1.5 } }).ok,
    ).toBe(false);
    expect(
      validateSaveEnvelope({ ...valid, campaign: { ...valid.campaign, tickRateHz: 0 } }).ok,
    ).toBe(false);
    expect(
      validateSaveEnvelope({ ...valid, campaign: { ...valid.campaign, gateStatus: 'destroyed' } }).ok,
    ).toBe(false);
    expect(
      validateSaveEnvelope({
        ...valid,
        campaign: { ...valid.campaign, campOrigin: { x: Number.NaN, y: 0 } },
      }).ok,
    ).toBe(false);
    expect(
      validateSaveEnvelope({
        ...valid,
        campaign: { ...valid.campaign, campOrigin: { x: 0, y: Number.POSITIVE_INFINITY } },
      }).ok,
    ).toBe(false);
    expect(
      validateSaveEnvelope({ ...valid, campaign: { ...valid.campaign, dwarvesCount: -2 } }).ok,
    ).toBe(false);
    expect(
      validateSaveEnvelope({ ...valid, campaign: { ...valid.campaign, reclaimedTiles: 2.5 } }).ok,
    ).toBe(false);
    expect(
      validateSaveEnvelope({
        ...valid,
        campaign: { ...valid.campaign, tributeSent: { ore: -1, gems: 0, artifacts: 0 } },
      }).ok,
    ).toBe(false);
    expect(
      validateSaveEnvelope({
        ...valid,
        campaign: { ...valid.campaign, tributeSent: { ore: 0, gems: 1.2, artifacts: 0 } },
      }).ok,
    ).toBe(false);
    expect(
      validateSaveEnvelope({
        ...valid,
        campaign: { ...valid.campaign, createdAt: 'invalid' },
      }).ok,
    ).toBe(false);
    expect(
      validateSaveEnvelope({
        ...valid,
        campaign: { ...valid.campaign, updatedAt: '' },
      }).ok,
    ).toBe(false);

    expect(resolveBackScreen('main')).toBe('main');
    expect(resolveBackScreen('new-game')).toBe('main');
    expect(resolveBackScreen('load-game')).toBe('main');
    expect(resolveBackScreen('settings')).toBe('main');
    expect(resolveBackScreen('campaign')).toBe('main');
  });
});
