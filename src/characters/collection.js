import { CHARACTERS, CHARACTER_BY_ID } from './roster.js';

/**
 * Which characters are on the visitor's shelf. Stored on this device only, separate from the
 * squishy settings (and never in share links). Unknown or malformed entries are dropped on load.
 */
export const COLLECTION_KEY = 'squishlab:shelf:v1';

export function parseCollection(raw) {
  let data;
  try { data = JSON.parse(raw ?? 'null'); } catch { return []; }
  const ids = Array.isArray(data?.found) ? data.found : [];
  return [...new Set(ids.filter((id) => typeof id === 'string' && CHARACTER_BY_ID[id]))];
}

export class Collection {
  constructor(storage = globalThis.localStorage) {
    this.storage = storage;
    let raw = null;
    try { raw = storage?.getItem(COLLECTION_KEY); } catch { /* storage blocked: the shelf lasts this visit */ }
    this.found = new Set(parseCollection(raw));
  }

  has(id) { return this.found.has(id); }
  get count() { return this.found.size; }
  get total() { return CHARACTERS.length; }

  /** Adds a character; true only the first time. */
  add(id) {
    if (!CHARACTER_BY_ID[id] || this.found.has(id)) return false;
    this.found.add(id);
    // roster order, so the file reads the same as the shelf
    const found = CHARACTERS.map((c) => c.id).filter((c) => this.found.has(c));
    try { this.storage?.setItem(COLLECTION_KEY, JSON.stringify({ found })); } catch { /* kept in memory */ }
    return true;
  }
}
