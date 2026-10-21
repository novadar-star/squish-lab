/**
 * Share links: the current squishy encoded in the URL hash, e.g.
 *   #s=berry&f=vaseline&c=e9455a&l=toon&face=1
 * The hash never reaches a server, so links work on any static host.
 */

/** Settings → hash string (without '#'). */
export function encodeShare({ type, filling, color, look, face }) {
  const p = new URLSearchParams({ s: type, f: filling, c: color.replace('#', '') });
  if (look === 'toon') p.set('l', 'toon');
  p.set('face', face ? '1' : '0');
  return p.toString();
}

/**
 * Hash string → partial settings, keeping only values that are valid.
 * Returns null when the hash holds no shared squishy.
 */
export function decodeShare(hash, { squishies, fillings }) {
  const p = new URLSearchParams(hash.replace(/^#/, ''));
  if (!p.has('s') && !p.has('f')) return null;
  const out = {};
  if (squishies[p.get('s')]) out.type = p.get('s');
  if (fillings[p.get('f')]) out.filling = p.get('f');
  if (!out.type && !out.filling) return null; // nothing usable: ignore the hash
  if (/^[0-9a-f]{6}$/i.test(p.get('c') || '')) out.color = '#' + p.get('c').toLowerCase();
  out.look = p.get('l') === 'toon' ? 'toon' : 'real';
  // older links only wrote face=1; no face param leaves the visitor's own setting (faces are on by default)
  if (p.has('face')) out.face = p.get('face') === '1';
  return out;
}

export function shareUrl(settings, base = location.origin + location.pathname) {
  return `${base}#${encodeShare(settings)}`;
}

/**
 * Opens the phone's share sheet when there is one, otherwise copies the link.
 * Resolves to 'shared' | 'copied' | 'cancelled' | 'failed'.
 */
export async function shareSquishy(settings, label) {
  const url = shareUrl(settings);
  const text = `Squish my ${label}`; // e.g. "Squish my donut with floam"
  if (navigator.share) {
    try { await navigator.share({ title: 'Squish Lab', text, url }); return 'shared'; }
    catch (e) { if (e?.name === 'AbortError') return 'cancelled'; }
  }
  try { await navigator.clipboard.writeText(url); return 'copied'; }
  catch { return 'failed'; }
}
