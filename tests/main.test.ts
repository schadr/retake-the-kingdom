// SPDX-License-Identifier: GPL-3.0-only
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, type GameSettings } from '../src/sim/index.js';
import { MemoryKeyValueStorage, MemorySaveStore } from '../src/persistence/index.js';
import { createMockEvent, installMockDom, type InstalledMockDom } from './helpers/mockDom.js';

const mockControl = vi.hoisted(() => ({
  fallbackReason: undefined as string | undefined,
  backdropMode: 'pixijs' as 'pixijs' | 'fallback',
  backdropUpdateOptions: vi.fn(),
  backdropDestroy: vi.fn(),
  mountBackdrop: vi.fn(),
  startPageOptions: null as {
    root: unknown;
    initialSettings: GameSettings;
    rendererMode: 'pixijs' | 'fallback';
    storageWarning?: string | undefined;
    onSettingsChange: (next: GameSettings) => void;
  } | null,
  startPageDestroy: vi.fn(),
}));

vi.mock('../src/styles/main.css', () => ({}));

vi.mock('../src/render/index.js', () => ({
  mountBackdrop: mockControl.mountBackdrop.mockImplementation(async () => ({
    mode: mockControl.backdropMode,
    updateOptions: mockControl.backdropUpdateOptions,
    destroy: mockControl.backdropDestroy,
  })),
}));

vi.mock('../src/persistence/index.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/persistence/index.js')>();
  return {
    ...actual,
    createSaveStore: vi.fn(async (opts?: { onFallback?: (reason: string) => void }) => {
      if (mockControl.fallbackReason) {
        opts?.onFallback?.(mockControl.fallbackReason);
      }
      return new MemorySaveStore();
    }),
  };
});

vi.mock('../src/ui/index.js', () => ({
  StartingPage: class MockStartingPage {
    constructor(options: NonNullable<typeof mockControl.startPageOptions>) {
      mockControl.startPageOptions = options;
    }
    destroy(): void {
      mockControl.startPageDestroy();
    }
  },
}));

async function flushBootstrap(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
  await new Promise((resolve) => setTimeout(resolve, 0));
}

describe('main application bootstrap', () => {
  let dom: InstalledMockDom | null = null;

  afterEach(() => {
    vi.clearAllMocks();
    vi.resetModules();
    mockControl.fallbackReason = undefined;
    mockControl.backdropMode = 'pixijs';
    mockControl.startPageOptions = null;
    dom?.restore();
    dom = null;
  });

  it('exits cleanly when #backdrop or #app host elements are missing', async () => {
    dom = installMockDom();
    await import('../src/main.js');
    await flushBootstrap();

    expect(mockControl.mountBackdrop).not.toHaveBeenCalled();
    expect(mockControl.startPageOptions).toBeNull();
  });

  it('respects OS prefers-reduced-motion on first visit, wires settings/warnings, and cleans up on beforeunload', async () => {
    const kv = new MemoryKeyValueStorage();
    dom = installMockDom({ localStorage: kv, prefersReducedMotion: true });

    const backdropHost = dom.document.createElement('div');
    backdropHost.id = 'backdrop';
    const appHost = dom.document.createElement('div');
    appHost.id = 'app';
    dom.document.body.append(backdropHost, appHost);

    mockControl.fallbackReason = 'IndexedDB disabled.';
    mockControl.backdropMode = 'fallback';

    await import('../src/main.js');
    await flushBootstrap();

    expect(dom.document.documentElement.dataset.reducedMotion).toBe('true');
    expect(dom.document.documentElement.dataset.highContrast).toBe('false');
    expect(mockControl.mountBackdrop).toHaveBeenCalledWith(backdropHost, {
      reducedMotion: true,
      highContrast: false,
    });
    expect(mockControl.startPageOptions?.initialSettings.reducedMotion).toBe(true);
    expect(mockControl.startPageOptions?.rendererMode).toBe('fallback');
    expect(mockControl.startPageOptions?.storageWarning).toBe('IndexedDB disabled.');

    // Trigger settings change callback
    mockControl.startPageOptions?.onSettingsChange({
      ...DEFAULT_SETTINGS,
      reducedMotion: false,
      highContrast: true,
    });
    expect(dom.document.documentElement.dataset.reducedMotion).toBe('false');
    expect(dom.document.documentElement.dataset.highContrast).toBe('true');
    expect(mockControl.backdropUpdateOptions).toHaveBeenCalledWith({
      reducedMotion: false,
      highContrast: true,
    });

    // beforeunload disposes UI and backdrop
    dom.window.dispatchEvent(createMockEvent('beforeunload'));
    expect(mockControl.startPageDestroy).toHaveBeenCalledTimes(1);
    expect(mockControl.backdropDestroy).toHaveBeenCalledTimes(1);
  });

  it('preserves explicit saved settings even when OS prefers-reduced-motion is enabled', async () => {
    const kv = new MemoryKeyValueStorage();
    const { SETTINGS_STORAGE_KEY } = await import('../src/persistence/index.js');
    kv.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        settings: { ...DEFAULT_SETTINGS, reducedMotion: false, highContrast: true },
      }),
    );

    dom = installMockDom({ localStorage: kv, prefersReducedMotion: true });
    const backdropHost = dom.document.createElement('div');
    backdropHost.id = 'backdrop';
    const appHost = dom.document.createElement('div');
    appHost.id = 'app';
    dom.document.body.append(backdropHost, appHost);

    await import('../src/main.js');
    await flushBootstrap();

    expect(mockControl.startPageOptions?.initialSettings.reducedMotion).toBe(false);
    expect(mockControl.startPageOptions?.initialSettings.highContrast).toBe(true);
    expect(dom.document.documentElement.dataset.reducedMotion).toBe('false');
    expect(dom.document.documentElement.dataset.highContrast).toBe('true');
  });

  it('handles localStorage access errors safely when checking saved settings', async () => {
    const throwingStorage = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('SecurityError');
      },
      removeItem: () => undefined,
    };

    dom = installMockDom({ localStorage: throwingStorage, prefersReducedMotion: true });
    const backdropHost = dom.document.createElement('div');
    backdropHost.id = 'backdrop';
    const appHost = dom.document.createElement('div');
    appHost.id = 'app';
    dom.document.body.append(backdropHost, appHost);

    await import('../src/main.js');
    await flushBootstrap();

    expect(mockControl.startPageOptions?.initialSettings.reducedMotion).toBe(true);
  });
});
