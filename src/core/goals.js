/**
 * One small, satisfying thing to do with each filling, and a slime of the day that earns a stamp.
 * No DOM; what's finished is kept on this device only.
 */
const KEY = 'squishlab:goals:v1';

/** by: 'wax' = share of the shell cracked off, 'crunch' = crunch sounds, 'press' = squishes, 'knead' = seconds held */
export const GOALS = {
  wax:      { text: 'Crack all the wax off', by: 'wax', goal: 1 },
  floam:    { text: 'Pop 300 beads', by: 'crunch', goal: 300 },
  sugar:    { text: 'Grind the sugar down', by: 'crunch', goal: 260 },
  vaseline: { text: 'Squelch it 15 times', by: 'press', goal: 15 },
  jelly:    { text: 'Squish it 15 times', by: 'press', goal: 15 },
  butter:   { text: 'Knead it for 20 seconds', by: 'knead', goal: 20 },
};
/** A slime is all about its toppings, so its own filling asks for those. */
const SLIME_GOAL = { text: 'Crunch the toppings in', by: 'crunch', goal: 150 };
export const goalFor = (type, filling) => (type.jar && filling.key === type.start ? SLIME_GOAL : GOALS[filling.key]);

/** Days in the visitor's own time zone, so the new slime arrives at their midnight. */
export const dayNumber = (date = new Date()) => Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 864e5);
export const slimeOfTheDay = (squishies, day = dayNumber()) => {
  const slimes = Object.values(squishies).filter((t) => t.jar);
  return slimes[day % slimes.length];
};

export class Goals {
  constructor({ squishies, fillings, onProgress = () => {}, onDone = () => {}, storage = globalThis.localStorage, today = dayNumber }) {
    Object.assign(this, { squishies, fillings, onProgress, onDone, storage, today });
    this.done = new Set(); this.stamps = [];
    try {
      const saved = JSON.parse(storage?.getItem(KEY) ?? '{}');
      this.done = new Set((Array.isArray(saved.done) ? saved.done : []).filter((id) => { const [t, f] = String(id).split('+'); return squishies[t] && fillings[f]; }));
      this.stamps = [...new Set((Array.isArray(saved.stamps) ? saved.stamps : []).filter(Number.isInteger))];
    } catch { /* storage blocked or damaged: start fresh */ }
  }

  /** Starts the goal of this pair, unless it's the one already going. */
  set(typeKey, fillingKey) {
    const id = `${typeKey}+${fillingKey}`;
    if (id === this.id) return;
    this.id = id; this.type = this.squishies[typeKey]; this.goal = goalFor(this.type, this.fillings[fillingKey]);
    this.restart();
  }

  restart() { this.amount = 0; this.finished = false; this.#tell(); }

  count(what) { if (this.goal?.by === what) this.#add(1); }

  /** Called every frame. */
  update(dt, { held, waxLeft }) {
    if (!this.goal || this.finished) return;
    if (this.goal.by === 'knead' && held) this.#add(dt);
    if (this.goal.by === 'wax' && waxLeft !== undefined && 1 - waxLeft > this.amount) this.#add(1 - waxLeft - this.amount);
  }

  get isToday() { return this.type === slimeOfTheDay(this.squishies, this.today()); }
  get stamped() { return this.stamps.includes(this.today()); }

  #add(n) {
    if (this.finished || !this.goal) return;
    this.amount += n;
    this.finished = this.amount >= this.goal.goal - 1e-6;
    if (!this.finished) { this.#tell(); return; }
    const first = !this.done.has(this.id), stamp = this.isToday && !this.stamped;
    this.done.add(this.id);
    if (stamp) this.stamps.push(this.today());
    try { this.storage?.setItem(KEY, JSON.stringify({ done: [...this.done], stamps: this.stamps })); } catch { /* storage blocked */ }
    this.#tell();
    this.onDone({ first, stamp, stamps: this.stamps.length, pairs: this.done.size });
  }

  #tell() { this.onProgress({ text: this.goal.text, share: Math.min(1, this.amount / this.goal.goal), finished: this.finished, today: this.isToday, stamped: this.stamped }); }
}
