// SPDX-License-Identifier: GPL-3.0-only
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_SETTINGS,
  createCampaign,
  createSaveEnvelope,
  type SaveEnvelope,
} from '../src/sim/index.js';
import {
  MAX_IMPORT_BYTES,
  MemoryKeyValueStorage,
  MemorySaveStore,
  SAVES_DB_NAME,
  SAVES_DB_VERSION,
  SAVES_STORE_NAME,
  SETTINGS_STORAGE_KEY,
  createSaveStore,
  createSettingsStore,
  parseSaveEnvelopeJson,
  serializeSaveEnvelope,
  suggestSaveFilename,
} from '../src/persistence/index.js';

interface MockIdbOptions {
  hasStoreInitially?: boolean;
  openOutcome?: 'success' | 'error' | 'blocked' | 'throw';
  txOutcome?: 'complete' | 'error' | 'abort';
  reqErrorOnRead?: boolean;
  initialRecords?: Map<string, unknown>;
}

function createMockIdbFactory(options: MockIdbOptions = {}): {
  factory: IDBFactory;
  createdStores: Array<{ name: string; keyPath: string | string[] | null | undefined }>;
  records: Map<string, unknown>;
} {
  const records = options.initialRecords ?? new Map<string, unknown>();
  const createdStores: Array<{ name: string; keyPath: string | string[] | null | undefined }> = [];
  let storeExists = options.hasStoreInitially ?? false;

  const makeRequest = <T>(executor: (req: {
    result: T;
    error: DOMException | null;
    onsuccess: ((ev: Event) => void) | null;
    onerror: ((ev: Event) => void) | null;
  }) => void) => {
    const req = {
      result: undefined as unknown as T,
      error: null as DOMException | null,
      onsuccess: null as ((ev: Event) => void) | null,
      onerror: null as ((ev: Event) => void) | null,
    };
    queueMicrotask(() => executor(req));
    return req;
  };

  const mockDb = {
    objectStoreNames: {
      contains: (name: string) => name === SAVES_STORE_NAME && storeExists,
    },
    createObjectStore: (name: string, opts?: IDBObjectStoreParameters) => {
      storeExists = true;
      createdStores.push({ name, keyPath: opts?.keyPath });
      return {} as IDBObjectStore;
    },
    transaction: (_storeName: string, mode: IDBTransactionMode) => {
      const tx = {
        error: null as DOMException | null,
        oncomplete: null as ((ev: Event) => void) | null,
        onerror: null as ((ev: Event) => void) | null,
        onabort: null as ((ev: Event) => void) | null,
        objectStore: () => ({
          getAll: () =>
            makeRequest<unknown[]>((req) => {
              if (options.reqErrorOnRead) {
                req.error = new Error('read all failed') as unknown as DOMException;
                req.onerror?.({} as Event);
                return;
              }
              req.result = Array.from(records.values());
              req.onsuccess?.({} as Event);
            }) as unknown as IDBRequest<unknown[]>,
          get: (id: string) =>
            makeRequest<unknown>((req) => {
              if (options.reqErrorOnRead) {
                req.error = new Error('read one failed') as unknown as DOMException;
                req.onerror?.({} as Event);
                return;
              }
              req.result = records.get(id);
              req.onsuccess?.({} as Event);
            }) as unknown as IDBRequest<unknown>,
          put: (record: { id: string }) => {
            if (mode === 'readwrite' && (options.txOutcome ?? 'complete') === 'complete') {
              records.set(record.id, record);
            }
            queueMicrotask(() => {
              const outcome = options.txOutcome ?? 'complete';
              if (outcome === 'error') {
                tx.error = new Error('tx write failed') as unknown as DOMException;
                tx.onerror?.({} as Event);
              } else if (outcome === 'abort') {
                tx.error = new Error('tx aborted') as unknown as DOMException;
                tx.onabort?.({} as Event);
              } else {
                tx.oncomplete?.({} as Event);
              }
            });
            return {} as IDBRequest<IDBValidKey>;
          },
          delete: (id: string) => {
            if (mode === 'readwrite' && (options.txOutcome ?? 'complete') === 'complete') {
              records.delete(id);
            }
            queueMicrotask(() => {
              const outcome = options.txOutcome ?? 'complete';
              if (outcome === 'error') {
                tx.error = new Error('tx delete failed') as unknown as DOMException;
                tx.onerror?.({} as Event);
              } else if (outcome === 'abort') {
                tx.error = new Error('tx delete aborted') as unknown as DOMException;
                tx.onabort?.({} as Event);
              } else {
                tx.oncomplete?.({} as Event);
              }
            });
            return {} as IDBRequest<undefined>;
          },
        }),
      };
      return tx as unknown as IDBTransaction;
    },
  } as unknown as IDBDatabase;

  const factory = {
    open: (name: string, version?: number) => {
      expect(name).toBe(SAVES_DB_NAME);
      expect(version).toBe(SAVES_DB_VERSION);
      if (options.openOutcome === 'throw') {
        throw new Error('IndexedDB security error');
      }
      const req = {
        result: mockDb,
        error: null as DOMException | null,
        onupgradeneeded: null as ((ev: IDBVersionChangeEvent) => void) | null,
        onsuccess: null as ((ev: Event) => void) | null,
        onerror: null as ((ev: Event) => void) | null,
        onblocked: null as ((ev: Event) => void) | null,
      };
      queueMicrotask(() => {
        if (options.openOutcome === 'error') {
          req.error = new Error('open failed') as unknown as DOMException;
          req.onerror?.({} as Event);
          return;
        }
        if (options.openOutcome === 'blocked') {
          req.onblocked?.({} as Event);
          return;
        }
        req.onupgradeneeded?.({} as IDBVersionChangeEvent);
        req.onsuccess?.({} as Event);
      });
      return req as unknown as IDBOpenDBRequest;
    },
  } as unknown as IDBFactory;

  return { factory, createdStores, records };
}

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

  it('throws when serializing invalid save data and applies filename fallbacks', () => {
    const campaign = createCampaign({
      id: 'slot-2',
      name: '!!!',
      seed: 'S-2',
      timestamp: '2026-12-30T07:00:00.000Z',
    });
    const envelope = createSaveEnvelope(campaign, '2026-12-30T07:05:00.000Z');
    expect(suggestSaveFilename(envelope)).toBe('retake-the-kingdom-vardun-2026-12-30.json');

    const longNameEnvelope: SaveEnvelope = {
      ...envelope,
      savedAt: 'invalid',
      campaign: {
        ...envelope.campaign,
        name: 'A very long dwarven fortress expedition title exceeding limit',
      },
    };
    const filename = suggestSaveFilename(longNameEnvelope);
    expect(filename.startsWith('retake-the-kingdom-a-very-long-dwarven-fortress-exp-')).toBe(true);
    expect(filename.endsWith('-save.json')).toBe(true);

    expect(() =>
      serializeSaveEnvelope({ ...envelope, formatVersion: 99 } as unknown as SaveEnvelope),
    ).toThrow(/Cannot serialize invalid save data/);
  });

  it('rejects empty, oversized, non-string, malformed, and schema-invalid JSON', () => {
    expect(parseSaveEnvelopeJson(null as unknown as string).ok).toBe(false);
    expect(parseSaveEnvelopeJson('').ok).toBe(false);
    expect(parseSaveEnvelopeJson('x'.repeat(MAX_IMPORT_BYTES + 1)).ok).toBe(false);
    expect(parseSaveEnvelopeJson('{not-json').ok).toBe(false);
    expect(parseSaveEnvelopeJson('{"format":"wrong","formatVersion":1}').ok).toBe(false);
  });
});

describe('save store (MemorySaveStore and IndexedDBSaveStore)', () => {
  const prevIndexedDB = (globalThis as Record<string, unknown>).indexedDB;

  afterEach(() => {
    if (prevIndexedDB === undefined) {
      delete (globalThis as Record<string, unknown>).indexedDB;
    } else {
      (globalThis as Record<string, unknown>).indexedDB = prevIndexedDB;
    }
  });

  it('falls back to MemorySaveStore when IndexedDB is unavailable or fails to open', async () => {
    const onFallback = vi.fn();
    const store = await createSaveStore({ indexedDB: undefined, onFallback });
    expect(store.backend).toBe('memory');
    expect(onFallback).toHaveBeenCalledTimes(1);

    const errFactory = createMockIdbFactory({ openOutcome: 'error' }).factory;
    const onErrFallback = vi.fn();
    const errStore = await createSaveStore({ indexedDB: errFactory, onFallback: onErrFallback });
    expect(errStore.backend).toBe('memory');
    expect(onErrFallback).toHaveBeenCalledWith(expect.stringContaining('open failed'));

    const blockedFactory = createMockIdbFactory({ openOutcome: 'blocked' }).factory;
    const onBlockedFallback = vi.fn();
    const blockedStore = await createSaveStore({
      indexedDB: blockedFactory,
      onFallback: onBlockedFallback,
    });
    expect(blockedStore.backend).toBe('memory');
    expect(onBlockedFallback).toHaveBeenCalledWith(expect.stringContaining('blocked'));

    const throwFactory = createMockIdbFactory({ openOutcome: 'throw' }).factory;
    const throwStore = await createSaveStore({ indexedDB: throwFactory });
    expect(throwStore.backend).toBe('memory');
  });

  it('auto-detects globalThis.indexedDB when options are omitted', async () => {
    const { factory } = createMockIdbFactory();
    (globalThis as Record<string, unknown>).indexedDB = factory;
    const store = await createSaveStore();
    expect(store.backend).toBe('indexeddb');
  });

  it('supports list (sorted newest first), get, put validation/cloning, and delete in MemorySaveStore', async () => {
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
    const loadedOld = await store.get('old');
    expect(loadedOld?.campaign.name).toBe('Old Expedition');
    if (loadedOld) {
      (loadedOld.campaign.tributeSent as { ore: number }).ore = 999;
    }
    expect((await store.get('old'))?.campaign.tributeSent.ore).toBe(0);
    expect(await store.get('missing')).toBeNull();

    await store.delete('new');
    expect((await store.list()).map((s) => s.id)).toEqual(['old']);

    await expect(
      store.put({ ...older, formatVersion: 2 } as unknown as SaveEnvelope),
    ).rejects.toThrow(/Invalid save envelope/);
  });

  it('performs CRUD and schema upgrade in IndexedDBSaveStore', async () => {
    const older = createSaveEnvelope(
      createCampaign({
        id: 'idb-old',
        name: 'Idb Old',
        seed: 'IDB-1',
        timestamp: '2026-12-28T10:00:00.000Z',
      }),
      '2026-12-28T12:00:00.000Z',
    );
    const newer = createSaveEnvelope(
      createCampaign({
        id: 'idb-new',
        name: 'Idb New',
        seed: 'IDB-2',
        timestamp: '2026-12-29T10:00:00.000Z',
      }),
      '2026-12-29T15:00:00.000Z',
    );
    const initialRecords = new Map<string, unknown>([
      ['corrupted', { id: 'corrupted', envelope: { bad: true } }],
      ['raw-legacy', older],
    ]);

    const { factory, createdStores } = createMockIdbFactory({
      hasStoreInitially: false,
      initialRecords,
    });
    const store = await createSaveStore({ indexedDB: factory });
    expect(store.backend).toBe('indexeddb');
    expect(createdStores).toEqual([{ name: SAVES_STORE_NAME, keyPath: 'id' }]);

    await store.put(newer);
    const list = await store.list();
    expect(list.map((item) => item.id)).toEqual(['idb-new', 'idb-old']);

    expect((await store.get('idb-new'))?.campaign.name).toBe('Idb New');
    expect((await store.get('raw-legacy'))?.campaign.id).toBe('idb-old');
    expect(await store.get('corrupted')).toBeNull();
    expect(await store.get('missing')).toBeNull();

    await store.delete('idb-new');
    expect(await store.get('idb-new')).toBeNull();

    await expect(
      store.put({ ...newer, format: 'bad' } as unknown as SaveEnvelope),
    ).rejects.toThrow(/Invalid save envelope/);
  });

  it('rejects IndexedDBSaveStore operations on transaction or request errors', async () => {
    const valid = createSaveEnvelope(
      createCampaign({ id: 'err-id', name: 'Err', seed: 'ERR', timestamp: '2026-12-29T10:00:00.000Z' }),
      '2026-12-29T10:00:00.000Z',
    );

    const readErrFactory = createMockIdbFactory({ hasStoreInitially: true, reqErrorOnRead: true }).factory;
    const readErrStore = await createSaveStore({ indexedDB: readErrFactory });
    await expect(readErrStore.list()).rejects.toThrow(/read all failed/);
    await expect(readErrStore.get('err-id')).rejects.toThrow(/read one failed/);

    const txErrFactory = createMockIdbFactory({ hasStoreInitially: true, txOutcome: 'error' }).factory;
    const txErrStore = await createSaveStore({ indexedDB: txErrFactory });
    await expect(txErrStore.put(valid)).rejects.toThrow(/tx write failed/);
    await expect(txErrStore.delete('err-id')).rejects.toThrow(/tx delete failed/);

    const txAbortFactory = createMockIdbFactory({ hasStoreInitially: true, txOutcome: 'abort' }).factory;
    const txAbortStore = await createSaveStore({ indexedDB: txAbortFactory });
    await expect(txAbortStore.put(valid)).rejects.toThrow(/tx aborted/);
    await expect(txAbortStore.delete('err-id')).rejects.toThrow(/tx delete aborted/);
  });
});

describe('settings persistence', () => {
  const prevLocalStorage = (globalThis as Record<string, unknown>).localStorage;

  afterEach(() => {
    if (prevLocalStorage === undefined) {
      delete (globalThis as Record<string, unknown>).localStorage;
    } else {
      (globalThis as Record<string, unknown>).localStorage = prevLocalStorage;
    }
  });

  it('loads defaults, persists valid preferences, parses legacy payloads, and resets cleanly', () => {
    const kv = new MemoryKeyValueStorage();
    const store = createSettingsStore(kv);
    expect(store.persistent).toBe(true);

    expect(store.load()).toEqual(DEFAULT_SETTINGS);
    const saved = store.save({
      masterVolume: 35,
      muted: true,
      reducedMotion: true,
      highContrast: true,
      viewMode: 'top-down',
    });
    expect(store.load()).toEqual(saved);

    // Direct un-enveloped settings JSON and malformed JSON
    kv.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({ masterVolume: 50, highContrast: true }));
    expect(store.load()).toEqual({ ...DEFAULT_SETTINGS, masterVolume: 50, highContrast: true });

    kv.setItem(SETTINGS_STORAGE_KEY, '{bad-json');
    expect(store.load()).toEqual(DEFAULT_SETTINGS);

    const reset = store.reset();
    expect(reset).toEqual(DEFAULT_SETTINGS);
    expect(store.load()).toEqual(DEFAULT_SETTINGS);
  });

  it('auto-detects globalThis.localStorage and degrades gracefully when blocked or throwing', () => {
    const kv = new MemoryKeyValueStorage();
    (globalThis as Record<string, unknown>).localStorage = kv;
    const autoStore = createSettingsStore();
    expect(autoStore.persistent).toBe(true);
    autoStore.save({ ...DEFAULT_SETTINGS, masterVolume: 85 });
    expect(kv.getItem(SETTINGS_STORAGE_KEY)).toContain('85');
    expect(kv.getItem(`${SETTINGS_STORAGE_KEY}.__probe`)).toBeNull();

    // Probe failure falls back to non-persistent memory
    (globalThis as Record<string, unknown>).localStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('blocked');
      },
      removeItem: () => undefined,
    };
    const blockedAuto = createSettingsStore();
    expect(blockedAuto.persistent).toBe(false);

    // Custom storage throwing on getItem and setItem degrades cleanly
    const throwingRead = {
      getItem() {
        throw new Error('read blocked');
      },
      setItem() {
        throw new Error('quota exceeded');
      },
      removeItem() {
        throw new Error('blocked');
      },
    };
    const readFailStore = createSettingsStore(throwingRead);
    expect(readFailStore.load()).toEqual(DEFAULT_SETTINGS);
    expect(readFailStore.persistent).toBe(false);

    const throwingWrite = {
      getItem: () => null,
      setItem() {
        throw new Error('quota exceeded');
      },
      removeItem: () => undefined,
    };
    const writeFailStore = createSettingsStore(throwingWrite);
    expect(writeFailStore.persistent).toBe(true);
    writeFailStore.save({ ...DEFAULT_SETTINGS, reducedMotion: true });
    expect(writeFailStore.persistent).toBe(false);
    expect(writeFailStore.load().reducedMotion).toBe(true);
  });
});
