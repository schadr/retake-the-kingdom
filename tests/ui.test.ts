// SPDX-License-Identifier: GPL-3.0-only
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_CAMPAIGN_SEED,
  DEFAULT_SETTINGS,
  createCampaign,
  createSaveEnvelope,
  type SaveEnvelope,
  type SaveMetadata,
} from '../src/sim/index.js';
import {
  MemoryKeyValueStorage,
  MemorySaveStore,
  createSettingsStore,
  serializeSaveEnvelope,
  type SaveStore,
} from '../src/persistence/index.js';
import {
  StartingPage,
  createDiamondBulletSvg,
  createGateCrestSvg,
} from '../src/ui/index.js';
import {
  createMockEvent,
  installMockDom,
  type InstalledMockDom,
  type MockElement,
  type MockFile,
} from './helpers/mockDom.js';

async function flushAsync(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
  await new Promise((resolve) => setTimeout(resolve, 0));
}

describe('UI SVG icons', () => {
  let dom: InstalledMockDom | null = null;

  afterEach(() => {
    dom?.restore();
    dom = null;
  });

  it('builds the gate crest and diamond bullet SVG emblems with expected geometry', () => {
    dom = installMockDom();

    const crest = createGateCrestSvg() as unknown as MockElement;
    expect(crest.tagName).toBe('svg');
    expect(crest.namespaceURI).toBe('http://www.w3.org/2000/svg');
    expect(crest.getAttribute('viewBox')).toBe('0 0 64 48');
    expect(crest.getAttribute('width')).toBe('64');
    expect(crest.getAttribute('height')).toBe('48');
    expect(crest.getAttribute('aria-hidden')).toBe('true');
    expect(crest.classList.contains('crest-svg')).toBe(true);
    expect(crest.children).toHaveLength(6);
    expect(crest.children.every((child) => child.tagName === 'path')).toBe(true);

    const diamond = createDiamondBulletSvg() as unknown as MockElement;
    expect(diamond.tagName).toBe('svg');
    expect(diamond.namespaceURI).toBe('http://www.w3.org/2000/svg');
    expect(diamond.getAttribute('viewBox')).toBe('0 0 12 12');
    expect(diamond.getAttribute('width')).toBe('10');
    expect(diamond.getAttribute('height')).toBe('10');
    expect(diamond.classList.contains('menu-diamond')).toBe(true);
    expect(diamond.children).toHaveLength(1);
    expect(diamond.children[0]?.tagName).toBe('polygon');
    expect(diamond.children[0]?.getAttribute('points')).toBe('6,1 11,6 6,11 1,6');
    expect(diamond.children[0]?.getAttribute('fill')).toBe('currentColor');
  });
});

describe('StartingPage UI', () => {
  let dom: InstalledMockDom | null = null;

  afterEach(() => {
    vi.restoreAllMocks();
    dom?.restore();
    dom = null;
  });

  function setupPage(options: {
    saveStore?: SaveStore;
    persistentSettings?: boolean;
    rendererMode?: 'pixijs' | 'fallback';
    storageWarning?: string;
  } = {}) {
    dom = installMockDom();
    const root = dom.document.createElement('div');
    root.id = 'app';
    dom.document.body.append(root);

    const saveStore = options.saveStore ?? new MemorySaveStore();
    const kv = new MemoryKeyValueStorage();
    const settingsStore = options.persistentSettings === false
      ? {
          persistent: false,
          load: () => ({ ...DEFAULT_SETTINGS }),
          save: (s: typeof DEFAULT_SETTINGS) => s,
          reset: () => ({ ...DEFAULT_SETTINGS }),
        }
      : createSettingsStore(kv);

    const onSettingsChange = vi.fn();
    const page = new StartingPage({
      root: root as unknown as HTMLElement,
      saveStore,
      settingsStore,
      initialSettings: { ...DEFAULT_SETTINGS },
      rendererMode: options.rendererMode ?? 'pixijs',
      storageWarning: options.storageWarning,
      onSettingsChange,
    });

    return { dom, root, saveStore, settingsStore, onSettingsChange, page };
  }

  it('renders main menu, handles storage warnings, keyboard navigation, and Escape back behavior', () => {
    const { dom: d, root, page } = setupPage({ storageWarning: 'Using session memory.' });

    const statusBanner = root.querySelector('.status-banner')!;
    expect(statusBanner.hidden).toBe(false);
    expect(statusBanner.textContent).toBe('Using session memory.');
    expect(statusBanner.dataset.tone).toBe('info');

    const menuButtons = root.querySelectorAll('.menu-btn');
    expect(menuButtons.map((b) => b.dataset.menuTarget)).toEqual([
      'new-game',
      'load-game',
      'settings',
    ]);
    expect(d.document.activeElement).toBe(menuButtons[0]);

    // ArrowDown and ArrowUp wrap around main menu buttons
    d.window.dispatchEvent(createMockEvent('keydown', { key: 'ArrowDown' }));
    expect(d.document.activeElement).toBe(menuButtons[1]);
    d.window.dispatchEvent(createMockEvent('keydown', { key: 'ArrowDown' }));
    expect(d.document.activeElement).toBe(menuButtons[2]);
    d.window.dispatchEvent(createMockEvent('keydown', { key: 'ArrowDown' }));
    expect(d.document.activeElement).toBe(menuButtons[0]);
    d.window.dispatchEvent(createMockEvent('keydown', { key: 'ArrowUp' }));
    expect(d.document.activeElement).toBe(menuButtons[2]);

    // Open Settings and return via Escape, restoring focus to the Settings button
    menuButtons[2]!.click();
    expect(root.querySelector('#settings-heading')?.textContent).toBe('Settings');

    const escEvent = createMockEvent('keydown', { key: 'Escape' });
    d.window.dispatchEvent(escEvent);
    expect(escEvent.defaultPrevented).toBe(true);
    expect(root.querySelector('.game-title')?.textContent).toBe('Retake the Kingdom');
    const restoredSettingsBtn = root.querySelector('[data-menu-target="settings"]');
    expect(d.document.activeElement).toBe(restoredSettingsBtn);

    // destroy removes the keydown listener
    page.destroy();
    expect(d.window.listeners.get('keydown')?.size ?? 0).toBe(0);
  });

  it('creates a new campaign without writing saves until explicitly saved, and exports JSON', async () => {
    const { dom: d, root, saveStore } = setupPage();
    const createUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:camp-export');
    const revokeUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    const setTimeoutSpy = vi.spyOn(d.window, 'setTimeout');

    root.querySelector('[data-menu-target="new-game"]')!.click();
    expect(root.querySelector('#new-game-heading')?.textContent).toBe('New Expedition');

    const nameInput = root.querySelector('#campaign-name-input')!;
    nameInput.value = 'Khazan Reclamation';
    nameInput.dispatchEvent(createMockEvent('input'));

    const seedInput = root.querySelector('#campaign-seed-input')!;
    expect(seedInput.value).toBe(DEFAULT_CAMPAIGN_SEED);

    const randomizeBtn = root
      .querySelectorAll('button')
      .find((btn) => btn.textContent === 'Randomize')!;
    randomizeBtn.click();
    expect(seedInput.value).not.toBe(DEFAULT_CAMPAIGN_SEED);
    expect(seedInput.value).toMatch(/^[A-Z]+-\d{3}$/);

    // Override with deterministic seed before submitting
    seedInput.value = 'IRON-99';
    seedInput.dispatchEvent(createMockEvent('input'));

    const startBtn = root
      .querySelectorAll('button')
      .find((btn) => btn.textContent === 'Start Campaign')!;
    startBtn.click();

    // Non-destructive: no saved slots yet
    expect(await saveStore.list()).toHaveLength(0);
    expect(root.querySelector('#campaign-heading')?.textContent).toBe('Khazan Reclamation');
    expect(root.querySelector('.status-banner')?.textContent).toContain('IRON-99');

    // Save snapshot persists campaign
    const saveBtn = root
      .querySelectorAll('button')
      .find((btn) => btn.textContent === 'Save Snapshot')!;
    saveBtn.click();
    await flushAsync();

    const saved = await saveStore.list();
    expect(saved).toHaveLength(1);
    expect(saved[0]?.name).toBe('Khazan Reclamation');
    expect(root.querySelector('.status-banner')?.textContent).toContain('session memory');

    // Export JSON creates Blob URL and schedules revocation
    const exportBtn = root
      .querySelectorAll('button')
      .find((btn) => btn.textContent === 'Export JSON')!;
    exportBtn.click();
    expect(createUrlSpy).toHaveBeenCalledTimes(1);
    expect(setTimeoutSpy).toHaveBeenCalled();
    const revokeTimerCall = setTimeoutSpy.mock.calls.find((call) => call[1] === 1000);
    (revokeTimerCall?.[0] as (() => void) | undefined)?.();
    expect(revokeUrlSpy).toHaveBeenCalledWith('blob:camp-export');

    // Return to Menu
    root
      .querySelectorAll('button')
      .find((btn) => btn.textContent === 'Return to Menu')!
      .click();
    expect(root.querySelector('.game-title')?.textContent).toBe('Retake the Kingdom');
  });

  it('handles Load Game listing, loading, exporting, deleting, importing, and store errors', async () => {
    const store = new MemorySaveStore();
    const existingEnvelope = createSaveEnvelope(
      createCampaign({
        id: 'slot-existing',
        name: 'Amber Hold',
        seed: 'AMBER-1',
        timestamp: '2026-12-30T10:00:00.000Z',
      }),
      '2026-12-30T11:00:00.000Z',
    );
    await store.put(existingEnvelope);

    const { root } = setupPage({ saveStore: store });
    const createUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:slot-export');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);

    // Open Load Game -> displays existing save card
    root.querySelector('[data-menu-target="load-game"]')!.click();
    await flushAsync();
    expect(root.querySelector('.storage-pill')?.textContent).toBe('Storage: Session Memory');
    expect(root.querySelector('.save-card__name')?.textContent).toBe('Amber Hold');

    // Export existing save from list
    root
      .querySelectorAll('button')
      .find((btn) => btn.textContent === 'Export')!
      .click();
    await flushAsync();
    expect(createUrlSpy).toHaveBeenCalledTimes(1);
    expect(root.querySelector('.status-banner')?.textContent).toContain('Exported "Amber Hold"');

    // Import valid JSON save via file input
    const importedEnvelope = createSaveEnvelope(
      createCampaign({
        id: 'slot-imported',
        name: 'Deepgate Return',
        seed: 'DEEP-7',
        timestamp: '2026-12-31T08:00:00.000Z',
      }),
      '2026-12-31T09:00:00.000Z',
    );
    const fileInput = root.querySelector('[aria-label="Import save file JSON"]')!;
    const validFile: MockFile = {
      name: 'deepgate.json',
      text: async () => serializeSaveEnvelope(importedEnvelope),
    };
    fileInput.files = [validFile];
    fileInput.dispatchEvent(createMockEvent('change'));
    await flushAsync();

    expect(root.querySelector('.status-banner')?.textContent).toContain(
      'Imported save "Deepgate Return"',
    );
    expect(root.querySelectorAll('.save-card')).toHaveLength(2);

    // Import invalid JSON reports error
    fileInput.files = [{ name: 'bad.json', text: async () => '{bad' }];
    fileInput.dispatchEvent(createMockEvent('change'));
    await flushAsync();
    expect(root.querySelector('.status-banner')?.dataset.tone).toBe('error');
    expect(root.querySelector('.status-banner')?.textContent).toContain('Import failed:');

    // Delete first save card ("Deepgate Return")
    const deleteButtons = root
      .querySelectorAll('button')
      .filter((btn) => btn.textContent === 'Delete');
    deleteButtons[0]!.click();
    await flushAsync();
    expect(root.querySelectorAll('.save-card')).toHaveLength(1);

    // Load remaining save ("Amber Hold")
    root
      .querySelectorAll('button')
      .find((btn) => btn.textContent === 'Load')!
      .click();
    await flushAsync();
    expect(root.querySelector('#campaign-heading')?.textContent).toBe('Amber Hold');
    expect(root.querySelector('.status-banner')?.textContent).toContain('Loaded campaign "Amber Hold"');
  });

  it('shows empty state and handles failing saveStore methods cleanly', async () => {
    const emptyRes = setupPage();
    emptyRes.root.querySelector('[data-menu-target="load-game"]')!.click();
    await flushAsync();
    expect(emptyRes.root.querySelector('.empty-state__title')?.textContent).toBe(
      'No saved expeditions yet',
    );
    emptyRes.page.destroy();
    emptyRes.dom.restore();
    dom = null;

    const failingStore: SaveStore = {
      backend: 'indexeddb',
      list: async (): Promise<SaveMetadata[]> => {
        throw new Error('IDB read offline');
      },
      get: async (): Promise<SaveEnvelope | null> => null,
      put: async (): Promise<void> => {
        throw new Error('IDB write failed');
      },
      delete: async (): Promise<void> => {
        throw new Error('IDB delete failed');
      },
    };
    const errRes = setupPage({ saveStore: failingStore });
    errRes.root.querySelector('[data-menu-target="load-game"]')!.click();
    await flushAsync();
    expect(errRes.root.querySelector('.storage-pill')?.textContent).toBe('Storage: IndexedDB');
    expect(errRes.root.querySelector('.status-banner')?.dataset.tone).toBe('error');
    expect(errRes.root.querySelector('.status-banner')?.textContent).toBe('IDB read offline');

    // Also test saveCurrentCampaign failure
    errRes.root
      .querySelectorAll('button')
      .find((btn) => btn.textContent === 'Back')!
      .click();
    errRes.root.querySelector('[data-menu-target="new-game"]')!.click();
    errRes.root
      .querySelectorAll('button')
      .find((btn) => btn.textContent === 'Start Campaign')!
      .click();
    errRes.root
      .querySelectorAll('button')
      .find((btn) => btn.textContent === 'Save Snapshot')!
      .click();
    await flushAsync();
    expect(errRes.root.querySelector('.status-banner')?.dataset.tone).toBe('error');
    expect(errRes.root.querySelector('.status-banner')?.textContent).toBe('IDB write failed');
  });

  it('updates and resets settings, invoking onSettingsChange and showing renderer/persistence metadata', () => {
    const { root, onSettingsChange, settingsStore } = setupPage({
      rendererMode: 'fallback',
      persistentSettings: false,
    });

    root.querySelector('[data-menu-target="settings"]')!.click();
    expect(root.querySelector('.settings-meta')?.textContent).toBe(
      'Renderer: CSS Atmosphere Fallback · Preferences: Session memory only',
    );

    const volInput = root.querySelector('#setting-volume')!;
    volInput.value = '40';
    volInput.dispatchEvent(createMockEvent('input'));
    expect(onSettingsChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ masterVolume: 40 }),
    );
    expect(root.querySelector('.setting-value')?.textContent).toBe('40%');

    const muteToggle = root.querySelector('#setting-muted')!;
    muteToggle.click();
    expect(onSettingsChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ muted: true }),
    );
    expect(root.querySelector('.setting-value')?.textContent).toBe('40% (Muted)');

    const motionToggle = root.querySelector('#setting-reduced-motion')!;
    motionToggle.click();
    expect(onSettingsChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ reducedMotion: true }),
    );

    const contrastToggle = root.querySelector('#setting-high-contrast')!;
    contrastToggle.click();
    expect(onSettingsChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ highContrast: true }),
    );

    const resetBtn = root
      .querySelectorAll('button')
      .find((btn) => btn.textContent === 'Reset Defaults')!;
    resetBtn.click();
    expect(onSettingsChange).toHaveBeenLastCalledWith(DEFAULT_SETTINGS);
    expect(settingsStore.load()).toEqual(DEFAULT_SETTINGS);
    expect(root.querySelector('.status-banner')?.textContent).toBe(
      'Settings reset to defaults.',
    );
  });
});
