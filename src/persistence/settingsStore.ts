// SPDX-License-Identifier: GPL-3.0-only
import {
  DEFAULT_SETTINGS,
  SETTINGS_SCHEMA_VERSION,
  validateSettings,
  type GameSettings,
} from '../sim/index.js';

export const SETTINGS_STORAGE_KEY = 'retake-the-kingdom.settings.v1';

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export class MemoryKeyValueStorage implements KeyValueStorage {
  private readonly map = new Map<string, string>();

  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }

  removeItem(key: string): void {
    this.map.delete(key);
  }
}

export interface SettingsStore {
  readonly persistent: boolean;
  load(): GameSettings;
  save(settings: GameSettings): GameSettings;
  reset(): GameSettings;
}

interface StoredSettingsPayload {
  readonly version: typeof SETTINGS_SCHEMA_VERSION;
  readonly settings: GameSettings;
}

function resolveDefaultStorage(): { storage: KeyValueStorage; persistent: boolean } {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      const probeKey = `${SETTINGS_STORAGE_KEY}.__probe`;
      globalThis.localStorage.setItem(probeKey, '1');
      globalThis.localStorage.removeItem(probeKey);
      return { storage: globalThis.localStorage, persistent: true };
    }
  } catch {
    // Fall through to in-memory storage when localStorage is blocked.
  }
  return { storage: new MemoryKeyValueStorage(), persistent: false };
}

export function createSettingsStore(customStorage?: KeyValueStorage): SettingsStore {
  const resolved = customStorage
    ? { storage: customStorage, persistent: true }
    : resolveDefaultStorage();
  const fallbackMemory = new MemoryKeyValueStorage();
  let storage = resolved.storage;
  let persistent = resolved.persistent;

  const readRaw = (): string | null => {
    try {
      return storage.getItem(SETTINGS_STORAGE_KEY);
    } catch {
      storage = fallbackMemory;
      persistent = false;
      return fallbackMemory.getItem(SETTINGS_STORAGE_KEY);
    }
  };

  const writeRaw = (value: string): void => {
    try {
      storage.setItem(SETTINGS_STORAGE_KEY, value);
    } catch {
      storage = fallbackMemory;
      persistent = false;
      fallbackMemory.setItem(SETTINGS_STORAGE_KEY, value);
    }
  };

  return {
    get persistent(): boolean {
      return persistent;
    },
    load(): GameSettings {
      const raw = readRaw();
      if (!raw) {
        return { ...DEFAULT_SETTINGS };
      }
      try {
        const parsed = JSON.parse(raw) as unknown;
        if (typeof parsed === 'object' && parsed !== null && 'settings' in parsed) {
          return validateSettings((parsed as Record<string, unknown>).settings, DEFAULT_SETTINGS);
        }
        return validateSettings(parsed, DEFAULT_SETTINGS);
      } catch {
        return { ...DEFAULT_SETTINGS };
      }
    },
    save(settings: GameSettings): GameSettings {
      const validated = validateSettings(settings, DEFAULT_SETTINGS);
      const payload: StoredSettingsPayload = {
        version: SETTINGS_SCHEMA_VERSION,
        settings: validated,
      };
      writeRaw(JSON.stringify(payload));
      return validated;
    },
    reset(): GameSettings {
      const defaults = { ...DEFAULT_SETTINGS };
      const payload: StoredSettingsPayload = {
        version: SETTINGS_SCHEMA_VERSION,
        settings: defaults,
      };
      writeRaw(JSON.stringify(payload));
      return defaults;
    },
  };
}
