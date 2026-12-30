// SPDX-License-Identifier: GPL-3.0-only
import './styles/main.css';
import {
  SETTINGS_STORAGE_KEY,
  createSaveStore,
  createSettingsStore,
} from './persistence/index.js';
import { mountBackdrop } from './render/index.js';
import { StartingPage } from './ui/index.js';
import type { GameSettings } from './sim/index.js';

function applyDocumentPreferences(settings: GameSettings): void {
  const root = document.documentElement;
  root.dataset.reducedMotion = String(settings.reducedMotion);
  root.dataset.highContrast = String(settings.highContrast);
}

function hasSavedSettings(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(SETTINGS_STORAGE_KEY) !== null;
  } catch {
    return false;
  }
}

async function bootstrap(): Promise<void> {
  const backdropHost = document.getElementById('backdrop');
  const appHost = document.getElementById('app');
  if (!backdropHost || !appHost) {
    return;
  }

  const settingsStore = createSettingsStore();
  let initialSettings = settingsStore.load();

  // Respect OS reduced-motion preference on first visit before the user saves settings.
  if (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    !hasSavedSettings() &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    initialSettings = { ...initialSettings, reducedMotion: true };
  }

  applyDocumentPreferences(initialSettings);

  let storageWarning: string | undefined;
  const saveStore = await createSaveStore({
    onFallback(reason) {
      storageWarning = reason;
    },
  });

  const backdrop = await mountBackdrop(backdropHost, {
    reducedMotion: initialSettings.reducedMotion,
    highContrast: initialSettings.highContrast,
  });

  const startPage = new StartingPage({
    root: appHost,
    saveStore,
    settingsStore,
    initialSettings,
    rendererMode: backdrop.mode,
    storageWarning,
    onSettingsChange(nextSettings) {
      applyDocumentPreferences(nextSettings);
      backdrop.updateOptions({
        reducedMotion: nextSettings.reducedMotion,
        highContrast: nextSettings.highContrast,
      });
    },
  });

  window.addEventListener('beforeunload', () => {
    startPage.destroy();
    backdrop.destroy();
  });
}

void bootstrap();
