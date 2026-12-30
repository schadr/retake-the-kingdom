// SPDX-License-Identifier: GPL-3.0-only
import {
  extractSaveMetadata,
  validateSaveEnvelope,
  type SaveEnvelope,
  type SaveMetadata,
} from '../sim/index.js';

export const SAVES_DB_NAME = 'retake-the-kingdom';
export const SAVES_DB_VERSION = 1;
export const SAVES_STORE_NAME = 'saves';

export type SaveStoreBackend = 'indexeddb' | 'memory';

export interface SaveStore {
  readonly backend: SaveStoreBackend;
  list(): Promise<SaveMetadata[]>;
  get(id: string): Promise<SaveEnvelope | null>;
  put(envelope: SaveEnvelope): Promise<void>;
  delete(id: string): Promise<void>;
}

function cloneEnvelope(envelope: SaveEnvelope): SaveEnvelope {
  return {
    ...envelope,
    campaign: {
      ...envelope.campaign,
      campOrigin: { ...envelope.campaign.campOrigin },
      tributeSent: { ...envelope.campaign.tributeSent },
    },
  };
}

function sortByNewest(items: SaveMetadata[]): SaveMetadata[] {
  return items.sort((a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt));
}

/**
 * In-memory SaveStore fallback used when IndexedDB is unavailable (private browsing,
 * restricted storage contexts, or headless unit tests).
 */
export class MemorySaveStore implements SaveStore {
  readonly backend: SaveStoreBackend = 'memory';
  private readonly entries = new Map<string, SaveEnvelope>();

  async list(): Promise<SaveMetadata[]> {
    const metadata: SaveMetadata[] = [];
    for (const envelope of this.entries.values()) {
      metadata.push(extractSaveMetadata(envelope));
    }
    return sortByNewest(metadata);
  }

  async get(id: string): Promise<SaveEnvelope | null> {
    const entry = this.entries.get(id);
    return entry ? cloneEnvelope(entry) : null;
  }

  async put(envelope: SaveEnvelope): Promise<void> {
    const checked = validateSaveEnvelope(envelope);
    if (!checked.ok) {
      throw new Error(`Invalid save envelope: ${checked.error}`);
    }
    this.entries.set(checked.value.campaign.id, cloneEnvelope(checked.value));
  }

  async delete(id: string): Promise<void> {
    this.entries.delete(id);
  }
}

interface StoredSaveRecord {
  readonly id: string;
  readonly envelope: SaveEnvelope;
}

class IndexedDBSaveStore implements SaveStore {
  readonly backend: SaveStoreBackend = 'indexeddb';
  private readonly db: IDBDatabase;

  constructor(db: IDBDatabase) {
    this.db = db;
  }

  async list(): Promise<SaveMetadata[]> {
    return new Promise<SaveMetadata[]>((resolve, reject) => {
      const tx = this.db.transaction(SAVES_STORE_NAME, 'readonly');
      const store = tx.objectStore(SAVES_STORE_NAME);
      const req = store.getAll();

      req.onsuccess = () => {
        const rawRecords = Array.isArray(req.result) ? req.result : [];
        const items: SaveMetadata[] = [];
        for (const rec of rawRecords) {
          const candidate =
            typeof rec === 'object' && rec !== null && 'envelope' in rec
              ? (rec as StoredSaveRecord).envelope
              : rec;
          const checked = validateSaveEnvelope(candidate);
          if (checked.ok) {
            items.push(extractSaveMetadata(checked.value));
          }
        }
        resolve(sortByNewest(items));
      };
      req.onerror = () => reject(req.error ?? new Error('Failed to list saved games.'));
    });
  }

  async get(id: string): Promise<SaveEnvelope | null> {
    return new Promise<SaveEnvelope | null>((resolve, reject) => {
      const tx = this.db.transaction(SAVES_STORE_NAME, 'readonly');
      const store = tx.objectStore(SAVES_STORE_NAME);
      const req = store.get(id);

      req.onsuccess = () => {
        if (!req.result) {
          resolve(null);
          return;
        }
        const candidate =
          typeof req.result === 'object' && req.result !== null && 'envelope' in req.result
            ? (req.result as StoredSaveRecord).envelope
            : req.result;
        const checked = validateSaveEnvelope(candidate);
        resolve(checked.ok ? checked.value : null);
      };
      req.onerror = () => reject(req.error ?? new Error('Failed to read saved game.'));
    });
  }

  async put(envelope: SaveEnvelope): Promise<void> {
    const checked = validateSaveEnvelope(envelope);
    if (!checked.ok) {
      throw new Error(`Invalid save envelope: ${checked.error}`);
    }
    const record: StoredSaveRecord = {
      id: checked.value.campaign.id,
      envelope: cloneEnvelope(checked.value),
    };

    return new Promise<void>((resolve, reject) => {
      const tx = this.db.transaction(SAVES_STORE_NAME, 'readwrite');
      const store = tx.objectStore(SAVES_STORE_NAME);
      store.put(record);

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to persist saved game.'));
      tx.onabort = () => reject(tx.error ?? new Error('Save transaction aborted.'));
    });
  }

  async delete(id: string): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      const tx = this.db.transaction(SAVES_STORE_NAME, 'readwrite');
      const store = tx.objectStore(SAVES_STORE_NAME);
      store.delete(id);

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to delete saved game.'));
      tx.onabort = () => reject(tx.error ?? new Error('Delete transaction aborted.'));
    });
  }
}

function openDatabase(factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = factory.open(SAVES_DB_NAME, SAVES_DB_VERSION);

    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SAVES_STORE_NAME)) {
        db.createObjectStore(SAVES_STORE_NAME, { keyPath: 'id' });
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB.'));
    req.onblocked = () => reject(new Error('IndexedDB open request was blocked.'));
  });
}

export interface CreateSaveStoreOptions {
  readonly indexedDB?: IDBFactory | undefined;
  readonly onFallback?: (reason: string) => void;
}

/**
 * Opens IndexedDB for client-side save slots, gracefully falling back to
 * MemorySaveStore if IndexedDB is absent or blocked.
 */
export async function createSaveStore(options: CreateSaveStoreOptions = {}): Promise<SaveStore> {
  const factory =
    'indexedDB' in options
      ? options.indexedDB
      : typeof globalThis !== 'undefined' && 'indexedDB' in globalThis
        ? globalThis.indexedDB
        : undefined;

  if (!factory) {
    options.onFallback?.('IndexedDB is unavailable in this environment; using session memory.');
    return new MemorySaveStore();
  }

  try {
    const db = await openDatabase(factory);
    return new IndexedDBSaveStore(db);
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Unable to open IndexedDB.';
    options.onFallback?.(`${reason} Using session memory.`);
    return new MemorySaveStore();
  }
}
