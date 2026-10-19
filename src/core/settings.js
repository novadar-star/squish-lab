import { SQUISHIES, DEFAULT_SQUISHY } from '../config/squishies.js';
import { FILLINGS, DEFAULT_FILLING } from '../config/fillings.js';

const STORAGE_KEY = 'squishlab:v3';

export const DEFAULTS = {
  type: DEFAULT_SQUISHY,
  filling: DEFAULT_FILLING,
  look: 'real',          // 'real' | 'toon'
  color: SQUISHIES[DEFAULT_SQUISHY].color,
  face: false,
  slowRise: 0.55,        // 0 = snappy, 1 = very slow (see riseScaleFor)
  panelOpen: true,       // options panel shown or collapsed for a full-screen squishy
  volume: 0.8,
  haptics: true,
  uiClicks: true,
};

/** Reads saved settings, falling back to defaults for anything missing or invalid. */
export function loadSettings() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'); } catch { /* storage blocked */ }
  const s = { ...DEFAULTS, ...saved };
  if (!SQUISHIES[s.type]) s.type = DEFAULTS.type;
  if (!FILLINGS[s.filling]) s.filling = DEFAULTS.filling;
  return s;
}

/** Maps the slow-rise slider (0..1) to a multiplier on each body's rise speed: 1× down to 0.06×. */
export function riseScaleFor(slowRise) {
  return 0.06 ** Math.min(1, Math.max(0, slowRise));
}

export function saveSettings(settings) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(settings)); } catch { /* storage blocked */ }
}
