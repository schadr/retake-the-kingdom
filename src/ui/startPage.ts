// SPDX-License-Identifier: GPL-3.0-only
import {
  DEFAULT_CAMPAIGN_SEED,
  DEFAULT_SETTINGS,
  MAX_CAMPAIGN_NAME_LENGTH,
  MAX_SEED_LENGTH,
  createCampaign,
  createSaveEnvelope,
  getEffectiveVolume,
  normalizeSeed,
  resolveBackScreen,
  updateSettings,
  type CampaignState,
  type GameSettings,
  type MenuScreen,
  type SaveEnvelope,
  type SaveMetadata,
} from '../sim/index.js';
import {
  parseSaveEnvelopeJson,
  serializeSaveEnvelope,
  suggestSaveFilename,
  type SaveStore,
  type SettingsStore,
} from '../persistence/index.js';
import { createDiamondBulletSvg, createGateCrestSvg } from './icons.js';

export interface StartingPageOptions {
  readonly root: HTMLElement;
  readonly saveStore: SaveStore;
  readonly settingsStore: SettingsStore;
  readonly initialSettings: GameSettings;
  readonly rendererMode: 'pixijs' | 'fallback';
  readonly storageWarning?: string | undefined;
  readonly onSettingsChange: (settings: GameSettings) => void;
}

interface StatusMessage {
  readonly text: string;
  readonly tone: 'info' | 'success' | 'error';
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) {
    node.className = className;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

function generateCampaignId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `camp-${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
}

function generateSeedSuggestion(): string {
  const prefixes = ['VARDUN', 'IRONHOLD', 'DEEPGATE', 'KHAZAN', 'BASALT', 'EMBER'];
  let index = 0;
  let suffix = 100;
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(2);
    crypto.getRandomValues(buf);
    index = (buf[0] ?? 0) % prefixes.length;
    suffix = 100 + ((buf[1] ?? 0) % 900);
  } else {
    const now = Date.now();
    index = now % prefixes.length;
    suffix = 100 + (Math.floor(now / 7) % 900);
  }
  return `${prefixes[index] ?? 'VARDUN'}-${suffix}`;
}

function formatTimestamp(iso: string): string {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) {
    return iso;
  }
  try {
    return new Date(parsed).toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return new Date(parsed).toISOString().slice(0, 16).replace('T', ' ');
  }
}

export class StartingPage {
  private readonly root: HTMLElement;
  private readonly saveStore: SaveStore;
  private readonly settingsStore: SettingsStore;
  private readonly rendererMode: 'pixijs' | 'fallback';
  private readonly storageWarning: string | undefined;
  private readonly onSettingsChange: (settings: GameSettings) => void;

  private screen: MenuScreen = 'main';
  private lastOpenedFrom: MenuScreen | null = null;
  private settings: GameSettings;
  private activeCampaign: CampaignState | null = null;
  private saves: SaveMetadata[] = [];
  private loadingSaves = false;
  private statusMessage: StatusMessage | null = null;
  private draftName = '';
  private draftSeed = DEFAULT_CAMPAIGN_SEED;
  private fileInput: HTMLInputElement | null = null;
  private liveRegion: HTMLElement;
  private contentMount: HTMLElement;
  private statusBanner: HTMLElement;
  private mainMenuButtons: HTMLButtonElement[] = [];

  constructor(options: StartingPageOptions) {
    this.root = options.root;
    this.saveStore = options.saveStore;
    this.settingsStore = options.settingsStore;
    this.settings = { ...options.initialSettings };
    this.rendererMode = options.rendererMode;
    this.storageWarning = options.storageWarning;
    this.onSettingsChange = options.onSettingsChange;

    this.root.innerHTML = '';
    this.liveRegion = el('div', 'sr-only');
    this.liveRegion.setAttribute('aria-live', 'polite');
    this.liveRegion.setAttribute('aria-atomic', 'true');

    this.statusBanner = el('div', 'status-banner');
    this.statusBanner.setAttribute('role', 'status');
    this.statusBanner.hidden = true;

    this.contentMount = el('div', 'screen-mount');

    this.fileInput = el('input', 'sr-only');
    this.fileInput.type = 'file';
    this.fileInput.accept = '.json,application/json';
    this.fileInput.setAttribute('aria-label', 'Import save file JSON');
    this.fileInput.addEventListener('change', () => {
      void this.handleImportFileChange();
    });

    this.root.append(this.contentMount, this.statusBanner, this.fileInput, this.liveRegion);

    window.addEventListener('keydown', this.handleKeyDown);
    if (this.storageWarning) {
      this.showStatus(this.storageWarning, 'info');
    }
    this.render(true);
  }

  destroy(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && this.screen !== 'main') {
      event.preventDefault();
      this.returnToMainMenu();
      return;
    }

    if (this.screen === 'main' && this.mainMenuButtons.length > 0) {
      const active = document.activeElement;
      const currentIdx = this.mainMenuButtons.findIndex((btn) => btn === active);

      if (event.key === 'ArrowDown') {
        event.preventDefault();
        const nextIdx = currentIdx < 0 ? 0 : (currentIdx + 1) % this.mainMenuButtons.length;
        this.mainMenuButtons[nextIdx]?.focus();
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        const nextIdx =
          currentIdx < 0
            ? this.mainMenuButtons.length - 1
            : (currentIdx - 1 + this.mainMenuButtons.length) % this.mainMenuButtons.length;
        this.mainMenuButtons[nextIdx]?.focus();
      }
    }
  };

  private showStatus(text: string, tone: StatusMessage['tone'] = 'info'): void {
    this.statusMessage = { text, tone };
    this.statusBanner.textContent = text;
    this.statusBanner.dataset.tone = tone;
    this.statusBanner.hidden = false;
    this.liveRegion.textContent = text;
  }

  private clearStatus(): void {
    this.statusMessage = null;
    this.statusBanner.hidden = true;
    this.statusBanner.textContent = '';
  }

  private openScreen(next: MenuScreen): void {
    if (next !== 'main' && this.screen === 'main') {
      this.lastOpenedFrom = next;
    }
    this.screen = next;
    if (next === 'load-game') {
      void this.refreshSaves();
    }
    this.render(true);
  }

  private returnToMainMenu(): void {
    const previousButton = this.lastOpenedFrom;
    this.screen = resolveBackScreen(this.screen);
    this.clearStatus();
    this.render(false);
    if (previousButton) {
      const selector = `[data-menu-target="${previousButton}"]`;
      const target = this.contentMount.querySelector<HTMLButtonElement>(selector);
      target?.focus();
    } else {
      this.mainMenuButtons[0]?.focus();
    }
  }

  private async refreshSaves(): Promise<void> {
    this.loadingSaves = true;
    if (this.screen === 'load-game') {
      this.render(false);
    }
    try {
      this.saves = await this.saveStore.list();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to read saved games.';
      this.showStatus(message, 'error');
      this.saves = [];
    } finally {
      this.loadingSaves = false;
      if (this.screen === 'load-game') {
        this.render(false);
      }
    }
  }

  private applySettings(next: GameSettings): void {
    this.settings = this.settingsStore.save(next);
    this.onSettingsChange(this.settings);
  }

  private startNewCampaign(): void {
    const now = new Date().toISOString();
    const seed = normalizeSeed(this.draftSeed);
    const campaign = createCampaign({
      id: generateCampaignId(),
      name: this.draftName,
      seed,
      timestamp: now,
    });
    this.activeCampaign = campaign;
    this.screen = 'campaign';
    this.showStatus(
      `Forward camp established outside Vardun's gates (seed ${campaign.seed}).`,
      'success',
    );
    this.render(true);
  }

  private async saveCurrentCampaign(): Promise<void> {
    if (!this.activeCampaign) {
      return;
    }
    const now = new Date().toISOString();
    const updated: CampaignState = {
      ...this.activeCampaign,
      updatedAt: now,
    };
    const envelope = createSaveEnvelope(updated, now);
    try {
      await this.saveStore.put(envelope);
      this.activeCampaign = updated;
      this.showStatus(`Saved "${updated.name}" to ${this.saveStore.backend === 'indexeddb' ? 'local IndexedDB' : 'session memory'}.`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save campaign.';
      this.showStatus(msg, 'error');
    }
  }

  private async loadSavedCampaign(id: string): Promise<void> {
    try {
      const envelope = await this.saveStore.get(id);
      if (!envelope) {
        this.showStatus('Selected save slot could not be found.', 'error');
        await this.refreshSaves();
        return;
      }
      this.activeCampaign = envelope.campaign;
      this.screen = 'campaign';
      this.showStatus(`Loaded campaign "${envelope.campaign.name}".`, 'success');
      this.render(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load saved game.';
      this.showStatus(msg, 'error');
    }
  }

  private async exportSavedCampaign(id: string): Promise<void> {
    try {
      const envelope = await this.saveStore.get(id);
      if (!envelope) {
        this.showStatus('Selected save slot could not be found for export.', 'error');
        return;
      }
      this.triggerDownload(envelope);
      this.showStatus(`Exported "${envelope.campaign.name}" as JSON.`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to export save file.';
      this.showStatus(msg, 'error');
    }
  }

  private exportActiveCampaign(): void {
    if (!this.activeCampaign) {
      return;
    }
    const envelope = createSaveEnvelope(this.activeCampaign, new Date().toISOString());
    this.triggerDownload(envelope);
    this.showStatus(`Exported "${this.activeCampaign.name}" as JSON.`, 'success');
  }

  private triggerDownload(envelope: SaveEnvelope): void {
    const json = serializeSaveEnvelope(envelope);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = suggestSaveFilename(envelope);
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  private async deleteSavedCampaign(id: string, name: string): Promise<void> {
    try {
      await this.saveStore.delete(id);
      this.showStatus(`Deleted save "${name}".`, 'info');
      await this.refreshSaves();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to delete saved game.';
      this.showStatus(msg, 'error');
    }
  }

  private async handleImportFileChange(): Promise<void> {
    const input = this.fileInput;
    const file = input?.files?.[0];
    if (!file) {
      return;
    }
    try {
      const text = await file.text();
      const result = parseSaveEnvelopeJson(text);
      if (!result.ok) {
        this.showStatus(`Import failed: ${result.error}`, 'error');
        return;
      }
      await this.saveStore.put(result.value);
      this.showStatus(`Imported save "${result.value.campaign.name}".`, 'success');
      await this.refreshSaves();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to read imported file.';
      this.showStatus(`Import failed: ${msg}`, 'error');
    } finally {
      if (input) {
        input.value = '';
      }
    }
  }

  private render(moveFocus: boolean): void {
    this.contentMount.innerHTML = '';
    this.mainMenuButtons = [];

    let view: HTMLElement;
    switch (this.screen) {
      case 'main':
        view = this.renderMainMenu();
        break;
      case 'new-game':
        view = this.renderNewGamePanel();
        break;
      case 'load-game':
        view = this.renderLoadGamePanel();
        break;
      case 'settings':
        view = this.renderSettingsPanel();
        break;
      case 'campaign':
        view = this.renderCampaignShell();
        break;
    }

    this.contentMount.append(view);

    if (this.statusMessage) {
      this.statusBanner.textContent = this.statusMessage.text;
      this.statusBanner.dataset.tone = this.statusMessage.tone;
      this.statusBanner.hidden = false;
    }

    if (moveFocus) {
      const focusTarget = view.querySelector<HTMLElement>(
        '[data-autofocus], button, input, [tabindex="0"]',
      );
      focusTarget?.focus();
    }
  }

  private renderMainMenu(): HTMLElement {
    const container = el('main', 'title-stage');

    const header = el('header', 'title-header');
    const crestWrap = el('div', 'crest-wrap');
    crestWrap.append(createGateCrestSvg());

    const eyebrow = el('p', 'title-eyebrow', 'Chronicles of the Deep');
    const heading = el('h1', 'game-title', 'Retake the Kingdom');
    const subtitle = el(
      'p',
      'game-subtitle',
      "Reclaim the Underways from Vardun's Gates",
    );
    header.append(crestWrap, eyebrow, heading, subtitle);

    const nav = el('nav', 'main-menu');
    nav.setAttribute('aria-label', 'Main Menu');

    const items: Array<{ target: MenuScreen; label: string; desc: string; primary?: boolean }> = [
      {
        target: 'new-game',
        label: 'New Game',
        desc: "Establish a forward camp outside Vardun's gates",
        primary: true,
      },
      {
        target: 'load-game',
        label: 'Load Game',
        desc: 'Resume a saved expedition or import a backup',
      },
      {
        target: 'settings',
        label: 'Settings',
        desc: 'Audio, motion, contrast, and display preferences',
      },
    ];

    for (const item of items) {
      const button = el('button', item.primary ? 'menu-btn menu-btn--primary' : 'menu-btn');
      button.type = 'button';
      button.dataset.menuTarget = item.target;
      if (item.primary) {
        button.dataset.autofocus = 'true';
      }

      const labelRow = el('span', 'menu-btn__row');
      const diamond = createDiamondBulletSvg();
      const labelText = el('span', 'menu-btn__label', item.label);
      labelRow.append(diamond, labelText);

      const descText = el('span', 'menu-btn__desc', item.desc);
      button.append(labelRow, descText);

      button.addEventListener('click', () => {
        this.clearStatus();
        this.openScreen(item.target);
      });

      this.mainMenuButtons.push(button);
      nav.append(button);
    }

    const footer = el('footer', 'title-footer');
    const keyHint = el(
      'span',
      'footer-meta',
      'Use ↑ / ↓ and Enter to navigate · 2D Top-Down v0.1',
    );
    const licenseBadge = el('span', 'footer-meta footer-meta--dim', 'GPLv3 · Offline-ready');
    footer.append(keyHint, licenseBadge);

    container.append(header, nav, footer);
    return container;
  }

  private renderPanelShell(id: string, title: string, eyebrowText: string): {
    wrapper: HTMLElement;
    body: HTMLElement;
    footer: HTMLElement;
  } {
    const wrapper = el('section', 'panel-stage');
    const dialog = el('div', 'forge-panel');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'false');
    dialog.setAttribute('aria-labelledby', id);

    const header = el('header', 'panel-header');
    const eyebrow = el('p', 'panel-eyebrow', eyebrowText);
    const heading = el('h2', 'panel-title', title);
    heading.id = id;
    header.append(eyebrow, heading);

    const body = el('div', 'panel-body');
    const footer = el('footer', 'panel-footer');

    dialog.append(header, body, footer);
    wrapper.append(dialog);
    return { wrapper, body, footer };
  }

  private renderNewGamePanel(): HTMLElement {
    const { wrapper, body, footer } = this.renderPanelShell(
      'new-game-heading',
      'New Expedition',
      'Forward Camp Setup',
    );

    const intro = el(
      'p',
      'panel-intro',
      "Prepare your camp outside Vardun's sealed gates. Your seed determines the deterministic PRNG state for The Underways.",
    );

    const form = el('form', 'forge-form');
    form.id = 'new-game-form';
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      this.startNewCampaign();
    });

    // Expedition name
    const nameField = el('div', 'field');
    const nameLabel = el('label', 'field-label', 'Expedition Name');
    nameLabel.htmlFor = 'campaign-name-input';
    const nameInput = el('input', 'field-input');
    nameInput.id = 'campaign-name-input';
    nameInput.type = 'text';
    nameInput.maxLength = MAX_CAMPAIGN_NAME_LENGTH;
    nameInput.placeholder = 'e.g. First Reclamation';
    nameInput.value = this.draftName;
    nameInput.addEventListener('input', () => {
      this.draftName = nameInput.value;
    });
    nameField.append(nameLabel, nameInput);

    // Campaign seed
    const seedField = el('div', 'field');
    const seedLabel = el('label', 'field-label', 'Campaign Seed');
    seedLabel.htmlFor = 'campaign-seed-input';

    const seedRow = el('div', 'field-row');
    const seedInput = el('input', 'field-input field-input--mono');
    seedInput.id = 'campaign-seed-input';
    seedInput.type = 'text';
    seedInput.maxLength = MAX_SEED_LENGTH;
    seedInput.value = this.draftSeed;
    seedInput.addEventListener('input', () => {
      this.draftSeed = seedInput.value;
    });

    const randomizeBtn = el('button', 'btn btn--ghost', 'Randomize');
    randomizeBtn.type = 'button';
    randomizeBtn.addEventListener('click', () => {
      this.draftSeed = generateSeedSuggestion();
      seedInput.value = this.draftSeed;
      seedInput.focus();
    });

    seedRow.append(seedInput, randomizeBtn);
    const seedHelp = el(
      'p',
      'field-help',
      `Blank seeds default deterministically to "${DEFAULT_CAMPAIGN_SEED}".`,
    );
    seedField.append(seedLabel, seedRow, seedHelp);

    const previewNote = el('div', 'callout');
    previewNote.append(
      el('strong', 'callout-title', 'No destructive writes on start'),
      el(
        'p',
        'callout-text',
        'Launching enters the Vardun Gate camp shell without overwriting any saved slots. You can save manually once inside.',
      ),
    );

    const submitBtn = el('button', 'btn btn--primary', 'Start Campaign');
    submitBtn.type = 'submit';
    submitBtn.setAttribute('form', 'new-game-form');
    submitBtn.dataset.autofocus = 'true';

    const backBtn = el('button', 'btn btn--secondary', 'Back');
    backBtn.type = 'button';
    backBtn.addEventListener('click', () => this.returnToMainMenu());

    form.append(nameField, seedField, previewNote);
    body.append(intro, form);
    footer.append(backBtn, submitBtn);

    return wrapper;
  }

  private renderLoadGamePanel(): HTMLElement {
    const { wrapper, body, footer } = this.renderPanelShell(
      'load-game-heading',
      'Load Game',
      'Saved Expeditions',
    );

    const toolbar = el('div', 'panel-toolbar');
    const backendNote = el(
      'span',
      'storage-pill',
      this.saveStore.backend === 'indexeddb' ? 'Storage: IndexedDB' : 'Storage: Session Memory',
    );

    const importBtn = el('button', 'btn btn--ghost', 'Import JSON');
    importBtn.type = 'button';
    importBtn.addEventListener('click', () => {
      this.fileInput?.click();
    });
    toolbar.append(backendNote, importBtn);
    body.append(toolbar);

    if (this.loadingSaves) {
      body.append(el('p', 'empty-state', 'Reading saved expeditions…'));
    } else if (this.saves.length === 0) {
      const empty = el('div', 'empty-state');
      empty.append(
        el('p', 'empty-state__title', 'No saved expeditions yet'),
        el(
          'p',
          'empty-state__text',
          'Start a New Game and save from the Vardun Gate shell, or import a versioned JSON backup file.',
        ),
      );
      body.append(empty);
    } else {
      const list = el('ul', 'save-list');
      list.setAttribute('aria-label', 'Saved games');

      for (const save of this.saves) {
        const item = el('li', 'save-card');

        const info = el('div', 'save-card__info');
        const title = el('h3', 'save-card__name', save.name);
        const meta = el('p', 'save-card__meta');
        meta.textContent = `Seed: ${save.seed} · ${save.dwarvesCount} dwarves · ${save.reclaimedTiles} tiles`;
        const date = el('p', 'save-card__date', `Saved ${formatTimestamp(save.savedAt)}`);
        info.append(title, meta, date);

        const actions = el('div', 'save-card__actions');
        const loadBtn = el('button', 'btn btn--primary btn--sm', 'Load');
        loadBtn.type = 'button';
        loadBtn.addEventListener('click', () => {
          void this.loadSavedCampaign(save.id);
        });

        const exportBtn = el('button', 'btn btn--ghost btn--sm', 'Export');
        exportBtn.type = 'button';
        exportBtn.setAttribute('aria-label', `Export ${save.name} as JSON`);
        exportBtn.addEventListener('click', () => {
          void this.exportSavedCampaign(save.id);
        });

        const deleteBtn = el('button', 'btn btn--danger btn--sm', 'Delete');
        deleteBtn.type = 'button';
        deleteBtn.setAttribute('aria-label', `Delete ${save.name}`);
        deleteBtn.addEventListener('click', () => {
          void this.deleteSavedCampaign(save.id, save.name);
        });

        actions.append(loadBtn, exportBtn, deleteBtn);
        item.append(info, actions);
        list.append(item);
      }

      body.append(list);
    }

    const backBtn = el('button', 'btn btn--secondary', 'Back');
    backBtn.type = 'button';
    if (this.saves.length === 0) {
      backBtn.dataset.autofocus = 'true';
    }
    backBtn.addEventListener('click', () => this.returnToMainMenu());

    footer.append(backBtn);
    return wrapper;
  }

  private renderSettingsPanel(): HTMLElement {
    const { wrapper, body, footer } = this.renderPanelShell(
      'settings-heading',
      'Settings',
      'Preferences & Accessibility',
    );

    const list = el('div', 'settings-list');

    // Master Volume slider
    const volRow = el('div', 'setting-row setting-row--stack');
    const volHeader = el('div', 'setting-row__head');
    const volLabel = el('label', 'setting-label', 'Master Volume');
    volLabel.htmlFor = 'setting-volume';
    const volValue = el(
      'span',
      'setting-value',
      this.settings.muted
        ? `${this.settings.masterVolume}% (Muted)`
        : `${getEffectiveVolume(this.settings)}%`,
    );
    volHeader.append(volLabel, volValue);

    const volInput = el('input', 'range-input');
    volInput.id = 'setting-volume';
    volInput.type = 'range';
    volInput.min = '0';
    volInput.max = '100';
    volInput.step = '1';
    volInput.value = String(this.settings.masterVolume);
    volInput.dataset.autofocus = 'true';
    volInput.addEventListener('input', () => {
      const next = updateSettings(this.settings, { masterVolume: Number(volInput.value) });
      this.applySettings(next);
      volValue.textContent = next.muted
        ? `${next.masterVolume}% (Muted)`
        : `${getEffectiveVolume(next)}%`;
    });
    volRow.append(volHeader, volInput);

    // Toggle helper
    const makeToggle = (
      id: string,
      title: string,
      desc: string,
      checked: boolean,
      onChange: (nextChecked: boolean) => void,
    ): HTMLElement => {
      const row = el('div', 'setting-row');
      const copy = el('div', 'setting-copy');
      const label = el('label', 'setting-label', title);
      label.htmlFor = id;
      const help = el('p', 'setting-help', desc);
      copy.append(label, help);

      const checkbox = el('input', 'toggle-input');
      checkbox.id = id;
      checkbox.type = 'checkbox';
      checkbox.checked = checked;
      checkbox.addEventListener('change', () => onChange(checkbox.checked));

      row.append(copy, checkbox);
      return row;
    };

    const muteRow = makeToggle(
      'setting-muted',
      'Mute Audio',
      'Silence all sound output while preserving your master volume level.',
      this.settings.muted,
      (muted) => {
        const next = updateSettings(this.settings, { muted });
        this.applySettings(next);
        volValue.textContent = next.muted
          ? `${next.masterVolume}% (Muted)`
          : `${getEffectiveVolume(next)}%`;
      },
    );

    const motionRow = makeToggle(
      'setting-reduced-motion',
      'Reduced Motion',
      'Pause torchlight flicker, drifting embers, and UI transition animations.',
      this.settings.reducedMotion,
      (reducedMotion) => {
        this.applySettings(updateSettings(this.settings, { reducedMotion }));
      },
    );

    const contrastRow = makeToggle(
      'setting-high-contrast',
      'High-Contrast UI',
      'Strengthen panel borders, text contrast, and darken the cavern backdrop.',
      this.settings.highContrast,
      (highContrast) => {
        this.applySettings(updateSettings(this.settings, { highContrast }));
      },
    );

    // Display / View info (read-only for v1)
    const viewRow = el('div', 'setting-row');
    const viewCopy = el('div', 'setting-copy');
    viewCopy.append(
      el('span', 'setting-label', 'Display / View'),
      el(
        'p',
        'setting-help',
        'Simulation coordinates are projection-agnostic; isometric rendering is deferred past v1.',
      ),
    );
    const viewValue = el('span', 'storage-pill', '2D Top-Down');
    viewRow.append(viewCopy, viewValue);

    const metaRow = el('p', 'field-help settings-meta');
    metaRow.textContent = `Renderer: ${this.rendererMode === 'pixijs' ? 'PixiJS v8 (WebGL)' : 'CSS Atmosphere Fallback'} · Preferences: ${this.settingsStore.persistent ? 'Persisted locally' : 'Session memory only'}`;

    list.append(volRow, muteRow, motionRow, contrastRow, viewRow, metaRow);
    body.append(list);

    const resetBtn = el('button', 'btn btn--ghost', 'Reset Defaults');
    resetBtn.type = 'button';
    resetBtn.addEventListener('click', () => {
      const defaults = this.settingsStore.reset();
      this.settings = { ...DEFAULT_SETTINGS, ...defaults };
      this.onSettingsChange(this.settings);
      this.showStatus('Settings reset to defaults.', 'info');
      this.render(false);
    });

    const backBtn = el('button', 'btn btn--secondary', 'Back');
    backBtn.type = 'button';
    backBtn.addEventListener('click', () => this.returnToMainMenu());

    footer.append(resetBtn, backBtn);
    return wrapper;
  }

  private renderCampaignShell(): HTMLElement {
    const campaign = this.activeCampaign;
    if (!campaign) {
      return this.renderMainMenu();
    }

    const { wrapper, body, footer } = this.renderPanelShell(
      'campaign-heading',
      campaign.name,
      "Vardun's Gate — Forward Camp Shell",
    );

    const summary = el(
      'p',
      'panel-intro',
      'Campaign shell initialized. Simulation core, maze exploration, barricades, and tribute dispatches connect into this forward camp boundary in upcoming milestones.',
    );

    const grid = el('dl', 'stat-grid');
    const addStat = (term: string, value: string): void => {
      const card = el('div', 'stat-card');
      card.append(el('dt', 'stat-card__label', term), el('dd', 'stat-card__value', value));
      grid.append(card);
    };

    addStat('Gate Status', campaign.gateStatus === 'sealed' ? 'Sealed' : 'Unbarred');
    addStat('Campaign Seed', campaign.seed);
    addStat('Camp Origin', `(${campaign.campOrigin.x}, ${campaign.campOrigin.y})`);
    addStat('Expedition Dwarves', String(campaign.dwarvesCount));
    addStat('Reclaimed Tiles', String(campaign.reclaimedTiles));
    addStat(
      'Tribute Sent',
      `${campaign.tributeSent.ore} Ore · ${campaign.tributeSent.gems} Gems · ${campaign.tributeSent.artifacts} Relics`,
    );

    const auxActions = el('div', 'panel-toolbar panel-toolbar--end');
    const saveBtn = el('button', 'btn btn--primary', 'Save Snapshot');
    saveBtn.type = 'button';
    saveBtn.addEventListener('click', () => {
      void this.saveCurrentCampaign();
    });

    const exportBtn = el('button', 'btn btn--ghost', 'Export JSON');
    exportBtn.type = 'button';
    exportBtn.addEventListener('click', () => this.exportActiveCampaign());
    auxActions.append(exportBtn, saveBtn);

    const returnBtn = el('button', 'btn btn--secondary', 'Return to Menu');
    returnBtn.type = 'button';
    returnBtn.dataset.autofocus = 'true';
    returnBtn.addEventListener('click', () => this.returnToMainMenu());

    body.append(summary, grid, auxActions);
    footer.append(returnBtn);
    return wrapper;
  }
}
