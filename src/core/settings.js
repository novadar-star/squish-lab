import { SQUISHIES, DEFAULT_SQUISHY } from '../config/squishies.js';
import { FILLINGS, DEFAULT_FILLING } from '../config/fillings.js';

const STORAGE_KEY = 'squishlab:v3';

export const DEFAULTS = {
  type: DEFAULT_SQUISHY,
  filling: DEFAULT_FILLING,
  look: 'real',          // 'real' | 'toon'
  color: SQUISHIES[DEFAULT_SQUISHY].color,
  face: true,            // characters show who they are through their faces
  faceChosen: false,     // set once the visitor flips the Face switch themselves
  panelOpen: true,       // options panel shown or collapsed for a full-screen squishy
  haptics: true,
  muted: false,
  hinted: false,         // the first-run hint has done its job
};

/** Reads saved settings, falling back to defaults for anything missing or invalid. */
export function loadSettings() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'); } catch { /* storage blocked */ }
  const s = { ...DEFAULTS, ...saved };
  if (!SQUISHIES[s.type]) s.type = DEFAULTS.type;
  if (!FILLINGS[s.filling]) s.filling = DEFAULTS.filling;
  // faces used to be off by default; keep a visitor's "off" only if they chose it
  if (!s.faceChosen) s.face = true;
  return s;
}

export function saveSettings(settings) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(settings)); } catch { /* storage blocked */ }
}
