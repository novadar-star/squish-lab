/**
 * How each character sounds when its quirks happen. Small and quiet on purpose: the squish is
 * still the main sound, the voice is the personality on top. Keyed by character, then by the
 * event id that characters/mood.js emits.
 */
const NOTE = (n) => 440 * 2 ** ((n - 69) / 12);   // MIDI note → Hz

const VOICES = {
  pip: {
    // a long yawn as it nods off; a startled "eep!" when you wake it
    doze: (e, t) => { e.breath(t, 900, 380, 0.07, 1.1, 0.9); e.voice(t + 0.05, 430, 250, 0.035, 1.0, { vib: 5, vibDepth: 12, attack: 0.25 }); },
    startle: (e, t) => e.voice(t, 620, 1500, 0.07, 0.11, { type: 'triangle' }),
  },
  bao: {
    starry: (e, t) => { e.voice(t, NOTE(91), NOTE(91), 0.03, 0.5); e.voice(t + 0.09, NOTE(96), NOTE(96), 0.026, 0.6); },
    dream: (e, t) => [79, 83, 86, 91].forEach((n, i) => e.voice(t + i * 0.16, NOTE(n), NOTE(n), 0.028, 0.7, { vib: 4, vibDepth: 4 })),
  },
  crusty: {
    // "hmph": a low breath and a short grumble
    frown: (e, t) => { e.breath(t, 340, 190, 0.08, 0.2, 2); e.voice(t, 150, 105, 0.05, 0.18, { type: 'triangle' }); },
    // won over: one soft purr, then every squish purrs
    warm: (e, t) => e.voice(t, 95, 92, 0.06, 0.9, { type: 'triangle', vib: 24, vibDepth: 10, attack: 0.08 }),
    purr: (e, t) => e.voice(t, 95, 90, 0.045, 0.5, { type: 'triangle', vib: 24, vibDepth: 10, attack: 0.06 }),
  },
  sprinkle: {
    tongue: (e, t) => e.breath(t, 2600, 1500, 0.05, 0.14, 3),
    wink: (e, t) => [0, 1, 2].forEach((i) => e.voice(t + i * 0.075, 900 + i * 120, 1450 + i * 120, 0.04, 0.06, { type: 'triangle' })),
    fidget: (e, t) => [0, 1].forEach((i) => e.voice(t + i * 0.09, 1000, 1600, 0.03, 0.06, { type: 'triangle' })),
  },
  berrice: {
    gasp: (e, t) => e.breath(t, 700, 2400, 0.07, 0.22, 1.5),
    // a slide whistle all the way down
    faint: (e, t) => e.voice(t + 0.05, 1500, 260, 0.05, 0.8, { vib: 6, vibDepth: 18 }),
  },
  pom: {
    blush: (e, t) => e.voice(t, 1750, 2150, 0.028, 0.07, { type: 'triangle' }),
    peek: (e, t) => e.voice(t, 1300, 1650, 0.02, 0.12),
  },
  pat: {
    // "oh!": up, then a little down
    oh: (e, t) => { e.voice(t, 500, 760, 0.05, 0.09, { type: 'triangle' }); e.voice(t + 0.08, 760, 610, 0.04, 0.12, { type: 'triangle' }); },
  },
  wobble: {
    bounce: (e, t) => e.voice(t, 210, 330, 0.045, 0.28, { vib: 10, vibDepth: 28 }),
    giddy: (e, t) => [0, 1, 2, 3].forEach((i) => e.voice(t + i * 0.12, 220 + i * 70, 330 + i * 110, 0.045, 0.22, { vib: 11, vibDepth: 30 })),
  },
};

const MIN_GAP = 0.32;   // seconds: rapid squishes don't stack voices into a buzz
const last = new Map();

/** Plays a character's voice for an event, if it has one. */
export function characterVoice(engine, characterId, event) {
  const play = VOICES[characterId]?.[event];
  if (!play || !engine.ready) return false;
  const t = engine.now, key = `${characterId}:${event}`;
  if (t - (last.get(key) ?? -1) < MIN_GAP) return false;
  last.set(key, t);
  play(engine, t + 0.01);
  return true;
}

export const VOICED = Object.fromEntries(Object.entries(VOICES).map(([id, v]) => [id, Object.keys(v)]));
