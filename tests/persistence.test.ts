// SPDX-License-Identifier: GPL-3.0-only
import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_SETTINGS,
  createCampaign,
  createSaveEnvelope,
} from '../src/sim/index.js';
import {
  MemoryKeyValueStorage,
  MemorySaveStore,
  createSaveStore,
  createSettingsStore,
  parseSaveEnvelopeJson,
  serializeSaveEnvelope,
  suggestSaveFilename,
} from '../src/persistence/index.js';

describe('save serialization', () => {
  it('serializes and parses versioned JSON envelopes', () => {
    const campaign = createCampaign({
      id: 'slot-1',
      name: "Vardun's Vanguard",
      seed: 'EMBER-42',
      timestamp: '2026-12-30T07:00:00.000Z',
    });
    const envelope = createSaveEnvelope(campaign, '2026-12-30T07:05:00.000Z');
    const json = serializeSaveEnvelope(envelope);
    const parsed = parseSaveEnvelopeJson(json);

    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.value).toEqual(envelope);
    }
    expect(suggestSaveFilename(envelope)).toBe(
      'retake-the-kingdom-vardun-s-vanguard-2026-12-30.json',
    );
  });

  it('rejects empty, malformed, and schema-invalid JSON', () => {
    expect(parseSaveEnvelopeJson('').ok).toBe(false);
    expect(parseSaveEnvelopeJson('{not-json').ok).toBe(false);
    expect(parseSaveEnvelopeJson('{"format":"wrong","formatVersion":1}').ok).toBe(false);
  });
});

describe('save store fallback', () => {
  it('falls back to MemorySaveStore when IndexedDB is unavailable', async () => {
    const onFallback = vi.fn();
    const store = await createSaveStore({ indexedDB: undefined, onFallback });
    expect(store.backend).toBe('memory');
    expect(onFallback).toHaveBeenCalledTimes(1);
  });

  it('supports list (sorted newest first), get, put, and delete in MemorySaveStore', async () => {
    const store = new MemorySaveStore();
    const older = createSaveEnvelope(
      createCampaign({
        id: 'old',
        name: 'Old Expedition',
        seed: 'OLD-1',
        timestamp: '2026-12-28T10:00:00.000Z',
      }),
      '2026-12-28T12:00:00.000Z',
    );
    const newer = createSaveEnvelope(
      createCampaign({
        id: 'new',
        name: 'New Expedition',
        seed: 'NEW-2',
        timestamp: '2026-12-29T10:00:00.000Z',
      }),
      '2026-12-29T15:00:00.000Z',
    );

    await store.put(older);
    await store.put(newer);

    const list = await store.list();
    expect(list.map((s) => s.id)).toEqual(['new', 'old']);
    expect((await store.get('old'))?.campaign.name).toBe('Old Expedition');
    expect(await store.get('missing')).toBeNull();

    await store.delete('new');
    expect((await store.list()).map((s) => s.id)).toEqual(['old']);
  });
});

describe('settings persistence', () => {
  it('loads defaults, persists valid preferences, and resets cleanly', () => {
    const kv = new MemoryKeyValueStorage();
    const store = createSettingsStore(kv);

    expect(store.load()).toEqual(DEFAULT_SETTINGS);
    const saved = store.save({
      masterVolume: 35,
      muted: true,
      reducedMotion: true,
      highContrast: true,
      viewMode: 'top-down',
    });
    expect(store.load()).toEqual(saved);

    const reset = store.reset();
    expect(reset).toEqual(DEFAULT_SETTINGS);
    expect(store.load()).toEqual(DEFAULT_SETTINGS);
  });

  it('degrades gracefully when underlying storage throws', () => {
    const failingStorage = {
      getItem() {
        throw new Error('blocked');
      },
      setItem() {
        throw new Error('quota exceeded');
      },
      removeItem() {
        throw new Error('blocked');
      },
    };
    const store = createSettingsStore(failingStorage);
    expect(store.load()).toEqual(DEFAULT_SETTINGS);
    store.save({ ...DEFAULT_SETTINGS, reducedMotion: true });
    expect(store.persistent).toBe(false);
    expect(store.load().reducedMotion).toBe(true);
  });
});
