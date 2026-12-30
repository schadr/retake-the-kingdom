// SPDX-License-Identifier: GPL-3.0-only
import { worldPoint, type WorldPoint } from './coordinates.js';
import { createPrng, normalizeSeed } from './prng.js';

export const SAVE_FORMAT_ID = 'retake-the-kingdom-save';
export const SAVE_FORMAT_VERSION = 1;
export const DEFAULT_TICK_RATE_HZ = 20;
export const MAX_CAMPAIGN_NAME_LENGTH = 48;

export type MenuScreen = 'main' | 'new-game' | 'load-game' | 'settings' | 'campaign';
export type GateStatus = 'sealed' | 'unbarred';

export interface TributeTotals {
  readonly ore: number;
  readonly gems: number;
  readonly artifacts: number;
}

export interface CampaignState {
  readonly id: string;
  readonly name: string;
  readonly seed: string;
  readonly tick: number;
  readonly tickRateHz: number;
  readonly gateStatus: GateStatus;
  readonly campOrigin: WorldPoint;
  readonly dwarvesCount: number;
  readonly reclaimedTiles: number;
  readonly tributeSent: TributeTotals;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface SaveEnvelope {
  readonly format: typeof SAVE_FORMAT_ID;
  readonly formatVersion: typeof SAVE_FORMAT_VERSION;
  readonly savedAt: string;
  readonly campaign: CampaignState;
}

export interface SaveMetadata {
  readonly id: string;
  readonly name: string;
  readonly seed: string;
  readonly tick: number;
  readonly dwarvesCount: number;
  readonly reclaimedTiles: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly savedAt: string;
  readonly formatVersion: number;
}

export interface CreateCampaignOptions {
  readonly id: string;
  readonly name?: string;
  readonly seed?: string;
  readonly timestamp: string;
}

export type ValidationResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: string };

const STARTING_CAMP_ORIGIN: WorldPoint = Object.freeze(worldPoint(0, 0));

export function normalizeCampaignName(raw: string | undefined, seed: string): string {
  if (typeof raw === 'string') {
    const trimmed = raw.trim().slice(0, MAX_CAMPAIGN_NAME_LENGTH);
    if (trimmed.length > 0) {
      return trimmed;
    }
  }
  return `Vardun Gate (${seed.slice(0, 12)})`;
}

/**
 * Pure campaign initializer. Takes id and timestamp explicitly so the simulation
 * core stays deterministic with zero ambient clock or randomness calls.
 */
export function createCampaign(options: CreateCampaignOptions): CampaignState {
  const seed = normalizeSeed(options.seed);
  const prng = createPrng(seed);
  // Seeded initial expedition roster size (6–8 starting dwarves).
  const startingDwarves = prng.nextInt(6, 9);

  return {
    id: options.id.trim() || `campaign-${seed}`,
    name: normalizeCampaignName(options.name, seed),
    seed,
    tick: 0,
    tickRateHz: DEFAULT_TICK_RATE_HZ,
    gateStatus: 'sealed',
    campOrigin: { ...STARTING_CAMP_ORIGIN },
    dwarvesCount: startingDwarves,
    reclaimedTiles: 16,
    tributeSent: {
      ore: 0,
      gems: 0,
      artifacts: 0,
    },
    createdAt: options.timestamp,
    updatedAt: options.timestamp,
  };
}

export function createSaveEnvelope(campaign: CampaignState, savedAt: string): SaveEnvelope {
  return {
    format: SAVE_FORMAT_ID,
    formatVersion: SAVE_FORMAT_VERSION,
    savedAt,
    campaign: {
      ...campaign,
      campOrigin: { ...campaign.campOrigin },
      tributeSent: { ...campaign.tributeSent },
    },
  };
}

export function extractSaveMetadata(envelope: SaveEnvelope): SaveMetadata {
  const { campaign } = envelope;
  return {
    id: campaign.id,
    name: campaign.name,
    seed: campaign.seed,
    tick: campaign.tick,
    dwarvesCount: campaign.dwarvesCount,
    reclaimedTiles: campaign.reclaimedTiles,
    createdAt: campaign.createdAt,
    updatedAt: campaign.updatedAt,
    savedAt: envelope.savedAt,
    formatVersion: envelope.formatVersion,
  };
}

export function resolveBackScreen(current: MenuScreen): MenuScreen {
  return current === 'main' ? 'main' : 'main';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown, maxLength = 256): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= maxLength;
}

function isValidIsoTimestamp(value: unknown): value is string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    return false;
  }
  return !Number.isNaN(Date.parse(value));
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function isPositiveFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

export function validateSaveEnvelope(input: unknown): ValidationResult<SaveEnvelope> {
  if (!isRecord(input)) {
    return { ok: false, error: 'Save file must be a JSON object.' };
  }
  if (input.format !== SAVE_FORMAT_ID) {
    return { ok: false, error: `Invalid save format identifier (expected "${SAVE_FORMAT_ID}").` };
  }
  if (input.formatVersion !== SAVE_FORMAT_VERSION) {
    return {
      ok: false,
      error: `Unsupported save version "${String(input.formatVersion)}" (expected ${SAVE_FORMAT_VERSION}).`,
    };
  }
  if (!isValidIsoTimestamp(input.savedAt)) {
    return { ok: false, error: 'Save file is missing a valid savedAt timestamp.' };
  }
  if (!isRecord(input.campaign)) {
    return { ok: false, error: 'Save file is missing campaign data.' };
  }

  const c = input.campaign;
  if (!isNonEmptyString(c.id, 128)) {
    return { ok: false, error: 'Campaign id must be a non-empty string.' };
  }
  if (!isNonEmptyString(c.name, MAX_CAMPAIGN_NAME_LENGTH)) {
    return {
      ok: false,
      error: `Campaign name must be between 1 and ${MAX_CAMPAIGN_NAME_LENGTH} characters.`,
    };
  }
  if (!isNonEmptyString(c.seed, 64)) {
    return { ok: false, error: 'Campaign seed must be a non-empty string.' };
  }
  if (!isNonNegativeInteger(c.tick)) {
    return { ok: false, error: 'Campaign tick must be a non-negative integer.' };
  }
  if (!isPositiveFiniteNumber(c.tickRateHz)) {
    return { ok: false, error: 'Campaign tickRateHz must be a positive number.' };
  }
  if (c.gateStatus !== 'sealed' && c.gateStatus !== 'unbarred') {
    return { ok: false, error: 'Campaign gateStatus must be "sealed" or "unbarred".' };
  }
  if (
    !isRecord(c.campOrigin) ||
    typeof c.campOrigin.x !== 'number' ||
    !Number.isFinite(c.campOrigin.x) ||
    typeof c.campOrigin.y !== 'number' ||
    !Number.isFinite(c.campOrigin.y)
  ) {
    return { ok: false, error: 'Campaign campOrigin must contain finite numeric (x, y) coordinates.' };
  }
  if (!isNonNegativeInteger(c.dwarvesCount)) {
    return { ok: false, error: 'Campaign dwarvesCount must be a non-negative integer.' };
  }
  if (!isNonNegativeInteger(c.reclaimedTiles)) {
    return { ok: false, error: 'Campaign reclaimedTiles must be a non-negative integer.' };
  }
  if (
    !isRecord(c.tributeSent) ||
    !isNonNegativeInteger(c.tributeSent.ore) ||
    !isNonNegativeInteger(c.tributeSent.gems) ||
    !isNonNegativeInteger(c.tributeSent.artifacts)
  ) {
    return {
      ok: false,
      error: 'Campaign tributeSent must contain non-negative integer ore, gems, and artifacts.',
    };
  }
  if (!isValidIsoTimestamp(c.createdAt) || !isValidIsoTimestamp(c.updatedAt)) {
    return { ok: false, error: 'Campaign createdAt and updatedAt must be valid ISO timestamps.' };
  }

  return {
    ok: true,
    value: {
      format: SAVE_FORMAT_ID,
      formatVersion: SAVE_FORMAT_VERSION,
      savedAt: input.savedAt,
      campaign: {
        id: c.id.trim(),
        name: c.name.trim(),
        seed: c.seed.trim(),
        tick: c.tick,
        tickRateHz: c.tickRateHz,
        gateStatus: c.gateStatus,
        campOrigin: worldPoint(c.campOrigin.x, c.campOrigin.y),
        dwarvesCount: c.dwarvesCount,
        reclaimedTiles: c.reclaimedTiles,
        tributeSent: {
          ore: c.tributeSent.ore,
          gems: c.tributeSent.gems,
          artifacts: c.tributeSent.artifacts,
        },
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
      },
    },
  };
}
