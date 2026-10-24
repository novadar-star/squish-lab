import { CHARACTERS, CHARACTER_BY_ID, quirkFor } from './roster.js';

/**
 * Which characters are in the visitor's collection, and which of their quirks they've seen.
 * Stored on this device only, separate from the squishy settings (and never in share links).
 * Unknown or malformed entries are dropped on load. Older saves ({ found } only) still load.
 */
export const COLLECTION_KEY = 'squishlab:shelf:v1';

const parse = (raw) => { try { return JSON.parse(raw ?? 'null'); } catch { return null; } };

export function parseCollection(raw) {
  const data = parse(raw);
  const ids = Array.isArray(data?.found) ? data.found : [];
  return [...new Set(ids.filter((id) => typeof id === 'string' && CHARACTER_BY_ID[id]))];
}

/** { characterId: Set(quirkId) }, keeping only quirks that exist in the roster. */
export function parseSeen(raw) {
  const data = parse(raw)?.seen;
  const seen = {};
  if (!data || typeof data !== 'object') return seen;
  for (const [id, list] of Object.entries(data)) {
    if (!CHARACTER_BY_ID[id] || !Array.isArray(list)) continue;
    const ok = list.filter((q) => typeof q === 'string' && quirkFor(id, q));
    if (ok.length) seen[id] = new Set(ok);
  }
  return seen;
}

export class Collection {
  constructor(storage = globalThis.localStorage) {
    this.storage = storage;
    let raw = null;
    try { raw = storage?.getItem(COLLECTION_KEY); } catch { /* storage blocked: the collection lasts this visit */ }
    this.found = new Set(parseCollection(raw));
    this.seen = parseSeen(raw);
  }

  has(id) { return this.found.has(id); }
  get count() { return this.found.size; }
  get total() { return CHARACTERS.length; }

  /** Adds a character; true only the first time. */
  add(id) {
    if (!CHARACTER_BY_ID[id] || this.found.has(id)) return false;
    this.found.add(id);
    this.#save();
    return true;
  }

  /** Marks a quirk as witnessed; true only the first time (and only for real quirks). */
  see(id, quirkId) {
    if (!quirkFor(id, quirkId) || this.saw(id, quirkId)) return false;
    (this.seen[id] ??= new Set()).add(quirkId);
    this.#save();
    return true;
  }

  saw(id, quirkId) { return Boolean(this.seen[id]?.has(quirkId)); }
  seenCount(id) { return this.seen[id]?.size ?? 0; }

  #save() {
    // roster order, so the file reads the same as the collection
    const found = CHARACTERS.map((c) => c.id).filter((c) => this.found.has(c));
    const seen = {};
    for (const c of CHARACTERS) {
      if (this.seen[c.id]?.size) seen[c.id] = c.quirks.map((q) => q.id).filter((q) => this.seen[c.id].has(q));
    }
    try { this.storage?.setItem(COLLECTION_KEY, JSON.stringify({ found, seen })); } catch { /* kept in memory */ }
  }
}
