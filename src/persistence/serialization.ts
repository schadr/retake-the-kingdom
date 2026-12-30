// SPDX-License-Identifier: GPL-3.0-only
import {
  validateSaveEnvelope,
  type SaveEnvelope,
  type ValidationResult,
} from '../sim/index.js';

export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

export function serializeSaveEnvelope(envelope: SaveEnvelope): string {
  const checked = validateSaveEnvelope(envelope);
  if (!checked.ok) {
    throw new Error(`Cannot serialize invalid save data: ${checked.error}`);
  }
  return JSON.stringify(checked.value, null, 2);
}

export function parseSaveEnvelopeJson(raw: string): ValidationResult<SaveEnvelope> {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Save content must be UTF-8 JSON text.' };
  }
  if (raw.length === 0) {
    return { ok: false, error: 'Save file is empty.' };
  }
  if (raw.length > MAX_IMPORT_BYTES) {
    return { ok: false, error: 'Save file exceeds the 5 MB import limit.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'Save file is not valid JSON.' };
  }

  return validateSaveEnvelope(parsed);
}

export function suggestSaveFilename(envelope: SaveEnvelope): string {
  const slug = envelope.campaign.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  const datePart = envelope.savedAt.slice(0, 10).replace(/[^0-9-]/g, '') || 'save';
  return `retake-the-kingdom-${slug || 'vardun'}-${datePart}.json`;
}
