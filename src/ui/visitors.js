const SEEN_KEY = 'squishlab:visitor';
const FLUSH_MS = 15000;
export const SHOW_FROM = 50; // below this the public count stays hidden (no sad "3 visitors")

/**
 * Talks to /api/visit: counts this device once, sends squishes in batches,
 * and reports the site-wide totals. Any failure (no backend yet, offline,
 * local dev server) is silent: the counter just stays hidden.
 */
export class VisitorCounter {
  constructor({ endpoint = '/api/visit', storage = globalThis.localStorage, fetchImpl = globalThis.fetch?.bind(globalThis), onTotals = () => {} } = {}) {
    Object.assign(this, { endpoint, storage, fetchImpl, onTotals });
    this.pending = 0;
    this.timer = 0;
  }

  /** Call once on page load. */
  async start() {
    let first = false;
    try { first = !this.storage?.getItem(SEEN_KEY); } catch { /* storage blocked */ }
    const ok = await this.#post({ first, squishes: 0 });
    if (ok && first) { try { this.storage?.setItem(SEEN_KEY, '1'); } catch { /* storage blocked */ } }
    this.timer = setInterval(() => this.flush(), FLUSH_MS);
    globalThis.addEventListener?.('pagehide', () => this.flush({ beacon: true }));
    globalThis.document?.addEventListener('visibilitychange', () => { if (document.hidden) this.flush({ beacon: true }); });
    return ok;
  }

  add(n = 1) { this.pending += n; }

  /** Sends pending squishes. On page exit it uses sendBeacon, which survives the tab closing. */
  async flush({ beacon = false } = {}) {
    if (!this.pending) return true;
    const squishes = this.pending;
    this.pending = 0;
    if (beacon && navigator.sendBeacon) {
      const sent = navigator.sendBeacon(this.endpoint, new Blob([JSON.stringify({ squishes })], { type: 'application/json' }));
      if (!sent) this.pending += squishes;
      return sent;
    }
    const ok = await this.#post({ squishes });
    if (!ok) this.pending += squishes; // try again next time
    return ok;
  }

  async #post(body) {
    try {
      const res = await this.fetchImpl(this.endpoint, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), keepalive: true,
      });
      if (!res.ok) return false;
      const totals = await res.json();
      if (Number.isFinite(totals.visitors)) this.onTotals(totals);
      return true;
    } catch {
      return false;
    }
  }
}
