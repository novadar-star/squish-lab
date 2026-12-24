const MIN_GAP_MS = 45; // phones drop vibrations that arrive faster than this

let last = 0;

export const hapticsSupported = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function'
  && (globalThis.matchMedia?.('(pointer: coarse)').matches ?? true); // desktop browsers have the function but no motor

/** A short buzz scaled by intensity (0..1). */
export function buzz(intensity) {
  if (!hapticsSupported) return;
  const now = performance.now();
  if (now - last < MIN_GAP_MS) return;
  last = now;
  try { navigator.vibrate(Math.round(5 + intensity * 14)); } catch { /* blocked */ }
}
