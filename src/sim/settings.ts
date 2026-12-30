// SPDX-License-Identifier: GPL-3.0-only

export const SETTINGS_SCHEMA_VERSION = 1;

/**
 * v1 targets 2D top-down view while keeping simulation coordinates projection-agnostic
 * so an isometric view can be added later inside the rendering adapter.
 */
export type ViewMode = 'top-down';

export interface GameSettings {
  readonly masterVolume: number;
  readonly muted: boolean;
  readonly reducedMotion: boolean;
  readonly highContrast: boolean;
  readonly viewMode: ViewMode;
}

export const DEFAULT_SETTINGS: GameSettings = Object.freeze({
  masterVolume: 70,
  muted: false,
  reducedMotion: false,
  highContrast: false,
  viewMode: 'top-down',
});

function clampVolume(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.max(0, Math.min(100, Math.round(value)));
}

function asBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

export function validateSettings(
  input: unknown,
  fallback: GameSettings = DEFAULT_SETTINGS,
): GameSettings {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { ...fallback };
  }
  const record = input as Record<string, unknown>;
  const viewMode: ViewMode = record.viewMode === 'top-down' ? 'top-down' : fallback.viewMode;

  return {
    masterVolume: clampVolume(record.masterVolume, fallback.masterVolume),
    muted: asBoolean(record.muted, fallback.muted),
    reducedMotion: asBoolean(record.reducedMotion, fallback.reducedMotion),
    highContrast: asBoolean(record.highContrast, fallback.highContrast),
    viewMode,
  };
}

export function updateSettings(
  current: GameSettings,
  patch: Partial<GameSettings>,
): GameSettings {
  return validateSettings({ ...current, ...patch }, current);
}

export function getEffectiveVolume(settings: GameSettings): number {
  return settings.muted ? 0 : settings.masterVolume;
}
