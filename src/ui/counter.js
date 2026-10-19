const STORAGE_KEY = 'squishlab:count';
const MILESTONES = [25, 100, 250, 500, 1000];

export const dayKey = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/** True for counts worth celebrating: the fixed list, then every 1,000 after it. */
export function isMilestone(count) {
  return MILESTONES.includes(count) || (count > 1000 && count % 1000 === 0);
}

/**
 * Counts squishes today and all-time. Resets "today" at local midnight.
 * Storage is injectable so the logic can be tested without a browser.
 */
export class SquishCounter {
  constructor({ storage = globalThis.localStorage, now = () => new Date() } = {}) {
    this.storage = storage;
    this.now = now;
    this.state = { day: dayKey(now()), today: 0, total: 0 };
    try { Object.assign(this.state, JSON.parse(storage?.getItem(STORAGE_KEY) || '{}')); } catch { /* blocked */ }
    this.#rollDay();
  }

  get today() { this.#rollDay(); return this.state.today; }
  get total() { return this.state.total; }

  /** Counts one squish. Returns the new count for today when it hits a milestone, else null. */
  add() {
    this.#rollDay();
    this.state.today += 1;
    this.state.total += 1;
    this.#save();
    return isMilestone(this.state.today) ? this.state.today : null;
  }

  #rollDay() {
    const day = dayKey(this.now());
    if (this.state.day !== day) { this.state.day = day; this.state.today = 0; this.#save(); }
  }

  #save() {
    try { this.storage?.setItem(STORAGE_KEY, JSON.stringify(this.state)); } catch { /* blocked */ }
  }
}

const QUIPS = {
  25: 'Warmed up.',
  100: 'Officially destressed.',
  250: 'Your squishy needs a nap.',
  500: 'Professional squisher.',
  1000: 'Stress level: gone.',
};

export function milestoneMessage(count) {
  return `${count.toLocaleString()} squishes today. ${QUIPS[count] || 'Legend.'}`;
}
