import { SQUISHIES } from './config/squishies.js';
import { FILLINGS } from './config/fillings.js';
import { SWATCHES } from './config/palette.js';
import { rnd, TAU } from './core/math.js';
import { Squishy } from './core/squishy.js';
import { loadSettings, saveSettings } from './core/settings.js';
import { AudioEngine } from './audio/engine.js';
import { SoundDriver } from './audio/driver.js';
import { Renderer } from './render/renderer.js';
import { bindPointerInput } from './input/pointer.js';
import { HandTracker } from './input/handTracker.js';
import { setPortraits } from './render/thumbnail.js';
import { buildSquishyPicker, buildFillingPicker, buildSwatches, markSelected } from './ui/pickers.js';
import { bindToggle, bindSegmented } from './ui/controls.js';
import { Hud } from './ui/hud.js';
import { renderCameraStatus, renderGuide, renderHands } from './ui/panels.js';
import { buzz, hapticsSupported } from './ui/haptics.js';
import { decodeShare, encodeShare, shareSquishy } from './ui/share.js';
import { SquishCounter, milestoneMessage } from './ui/counter.js';
import { createToaster } from './ui/toast.js';
import { inAppBrowser } from './ui/environment.js';
import { bindSheet } from './ui/sheet.js';
import { bindPanelToggle } from './ui/panel.js';
import { pickShuffle } from './ui/shuffle.js';
import { VisitorCounter, formatSerial } from './ui/visitors.js';
import { bindRecord } from './ui/record.js';
import { characterFor, CHARACTER_BY_ID, BEFRIEND_SQUISHES, quirkFor, quirkSentence, seriesNumber } from './characters/roster.js';
import { Mood } from './characters/mood.js';
import { Collection } from './characters/collection.js';
import { bindShelf, renderTag } from './ui/shelf.js';
import { Goals, slimeOfTheDay } from './core/goals.js';
import { characterVoice } from './audio/characterVoices.js';
import { drawCharacterCard, shareCard } from './media/card.js';

const $ = (id) => document.getElementById(id);
const SITE = 'squish-lab-beryl.vercel.app';
const SUBSTEP = 1 / 120; // physics runs at a fixed 120 Hz regardless of frame rate
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)');

// ---- state ----
const settings = loadSettings();
/** Saves preferences and keeps the URL in sync, so the address bar always links to this exact squishy. */
const persist = () => {
  saveSettings(settings);
  history.replaceState(null, '', `${location.pathname}${location.search}#${encodeShare(settings)}`);
};

// a link (#s=berry&f=vaseline…) opens that exact squishy
const fromLink = decodeShare(location.hash, { squishies: SQUISHIES, fillings: FILLINGS });
// it's "shared" only if it differs from what this visitor last had (a reload of your own link isn't)
const shared = fromLink && (fromLink.type !== settings.type || fromLink.filling !== settings.filling) ? fromLink : null;
if (fromLink) {
  Object.assign(settings, fromLink);
  if (!fromLink.color) settings.color = SQUISHIES[settings.type].color;
}
const squishy = new Squishy(SQUISHIES[settings.type], FILLINGS[settings.filling]);
const audio = new AudioEngine();
audio.setMuted(settings.muted);
audio.setBody(squishy.type);
const sound = new SoundDriver(audio, squishy, {
  onCrunch: (i, coat) => {
    if (coat) renderer.shed(squishy, i); // pieces break off with the sound
    if (settings.haptics) buzz(i);
    goals.count('crunch');
    if (squishy.crush && !REDUCED.matches) squishy.jolt(i * squishy.crush); // you see each crunch, not just hear it
  },
});
const renderer = new Renderer($('stage-canvas'));
const hud = new Hud({ wordmark: $('wordmark'), subtitle: $('subtitle'), squishes: null, hint: $('hint') });
// the hint teaches the toy once; returning visitors never see it again
if (settings.hinted) $('hint').hidden = true;
const dismissHint = () => {
  if (settings.hinted) return;
  settings.hinted = true;
  hud.dismissHint();
  persist();
  setTimeout(() => { $('hint').hidden = true; measureInsets(); }, 450);
};
const toast = createToaster($('toast'));

// ---- a small goal for each pair, and a slime of the day ----
const goalLine = $('goal');
let goalSeen = '';
const goals = new Goals({
  squishies: SQUISHIES, fillings: FILLINGS,
  onProgress: ({ text, share, finished, today, stamped }) => {
    const shown = `${text}|${Math.round(share * 100)}|${finished}|${today}|${stamped}`;
    if (shown === goalSeen) return;
    goalSeen = shown;
    goalLine.querySelector('.goal-text').textContent = finished ? `${text}: done` : text;
    goalLine.querySelector('.goal-today').hidden = !today || stamped;
    goalLine.dataset.done = String(finished);
    goalLine.querySelector('.goal-bar i').style.transform = `scaleX(${share})`;
  },
  onDone: ({ first, stamp, stamps, pairs }) => {
    if (stamp) toast(`Slime of the day finished. ${stamps === 1 ? 'Your first stamp!' : `${stamps} stamps so far.`} A new one arrives tomorrow.`, 4600);
    else toast(first ? `So satisfying. ${pairs === 1 ? 'First goal done!' : `${pairs} different goals done.`}` : 'So satisfying. Done again!', 3400);
    audio.click(true); setTimeout(() => audio.click(true), 110);
    if (!REDUCED.matches) squishy.jiggle(260);
  },
});
const counter = new SquishCounter();

// site-wide visitor count, shown as a packaging serial ("No. 01204") in the stage corner
const visitors = new VisitorCounter({
  onTotals: ({ visitors: n }) => {
    $('serial').textContent = `Lot ${formatSerial(n)}`;
    $('serial').hidden = false;
  },
});
visitors.start();

// ---- start: browsers need a tap before sound can play; that tap is also the first squish ----
const startScreen = $('start');
let started = false;
function startAudio() {
  audio.ensure();
  if (started) return;
  started = true;
  startScreen.classList.add('gone');
  if (!fromLink && !goals.stamped) setTimeout(() => toast(`Slime of the day: ${slimeOfTheDay(SQUISHIES).jar.label}`, 3400), 2600);
}
if (shared) {
  $('start-title').textContent = `Squish this ${SQUISHIES[settings.type].name.toLowerCase()}`;
  startScreen.querySelector('.start-sub').textContent = 'Shared with you';
}
// any other button counts as the first tap too (it unlocks sound and clears the start chip)
document.addEventListener('click', (e) => {
  if (!started && e.target.closest('button, a') && !e.target.closest('#start')) startAudio();
}, { capture: true });
startScreen.addEventListener('click', (e) => {
  startAudio();
  // squish where they tapped (or the middle, from the keyboard), so the first touch already feels like the toy
  const [x, y, spot] = e.detail ? renderer.toLocal(e.clientX, e.clientY) : [0, 0];
  squishy.press('tap', ...(spot === null ? [0, 0] : [x, y]), 0.95, undefined, spot);
  setTimeout(() => squishy.release('tap'), 240);
  renderer.canvas.focus({ preventScroll: true });
});

// ---- characters: who lives in this squishy + filling, their face, and the shelf ----
const collection = new Collection();
const seconds = () => performance.now() / 1000;
let character = null, mood = new Mood(null, { still: REDUCED.matches }), befriend = 0;
let returnTo = null;   // the visitor's own squishy while they visit a character from the shelf

function syncCharacter() {
  const next = characterFor(settings.type, settings.filling);
  if (next?.id !== character?.id) {
    character = next;
    mood = new Mood(next, { still: REDUCED.matches });
    befriend = 0;
    if (next && !collection.has(next.id)) {
      dismissHint();
      toast(`You found ${next.name}. Squish ${BEFRIEND_SQUISHES} times to make friends.`, 3600);
    }
  }
  const tag = $('tag');
  const changed = renderTag(tag, {
    character, typeName: squishy.type.name, befriend,
    collected: !!character && collection.has(character.id), canReturn: !!returnTo,
  });
  // a new character's label drops onto its hook
  if (changed && character && started) { tag.classList.remove('swing'); void tag.offsetWidth; tag.classList.add('swing'); }
  measureInsets();
}

/** A quirk happened: the character's voice, any body motion, and (once) its discovery. */
function onQuirk(event) {
  if (!character) return;
  characterVoice(audio, character.id, event);
  if (!REDUCED.matches) {
    if (event === 'fidget') squishy.jiggle(260);
    if (event === 'giddy') { squishy.jiggle(380); setTimeout(() => squishy.jiggle(300), 260); }
    if (event === 'startle') squishy.jiggle(200);
  }
  const quirk = quirkFor(character.id, event);
  if (quirk && collection.see(character.id, event) && quirk.secret) {
    toast(`New quirk: ${quirkSentence(character, quirk)}`, 3400);
  }
}

squishy.on('press', (c) => {
  if (c.imprint) return;
  mood.press(seconds(), c.x);
  if (c.id === 'preview' || !character || collection.has(character.id)) return;
  befriend++;
  if (befriend >= BEFRIEND_SQUISHES && collection.add(character.id)) {
    shelf.refresh();
    toast(collection.count === collection.total
      ? `${character.name} joined your collection. That’s all ${collection.total}!`
      : `${character.name} joined your collection. ${collection.count} of ${collection.total} found.`, 3600);
    const b = $('shelf-button');
    b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump');
  }
  syncCharacter();
});
squishy.on('release', () => mood.release(seconds(), [...squishy.contacts.values()].some((o) => o.held)));

// every real squish counts (previews don't)
squishy.on('press', (c) => {
  if (c.id === 'preview') return;
  if (c.id !== 'tap') dismissHint(); // the hint shows after the first tap and leaves on the next squish
  visitors.add();
  const milestone = counter.add();
  if (milestone) toast(milestoneMessage(milestone), 3200);
});
squishy.on('press', (c) => { if (c.id !== 'preview' && !c.imprint) goals.count('press'); });
const uiClick = (high) => audio.click(high);

/** A short automatic squish so a new choice is heard right away. */
function preview(ms, pressure) {
  const a = rnd(0, TAU), r = rnd(0, 0.35) * squishy.R;
  squishy.press('preview', Math.cos(a) * r, Math.sin(a) * r, pressure);
  setTimeout(() => squishy.release('preview'), ms);
}

function syncLabels() {
  $('chip-type').firstElementChild.textContent = squishy.type.name;
  $('chip-filling').firstElementChild.textContent = squishy.filling.name.toLowerCase();
  $('chip-type').setAttribute('aria-label', `Squishy: ${squishy.type.name}. Change squishy`);
  $('chip-filling').setAttribute('aria-label', `Filling: ${squishy.filling.name}. Change filling`);
  // squishies without a face (cat paw, dice) hide the option instead of showing a dead switch
  $('face-toggle').closest('.row').hidden = !squishy.type.face;
  syncCharacter();
  goals.set(settings.type, settings.filling);
}

// ---- a fresh layer of wax ----
$('new-coat').addEventListener('click', () => {
  startAudio();
  uiClick(true);
  squishy.shell?.renew();
  goals.restart();
  squishy.refreshSurface();
  renderer.studio?.loose.clear();
});

// ---- pickers ----
const typeList = $('squishy-picker'), fillingList = $('filling-picker'), swatchList = $('swatches');

const stage = document.querySelector('.stage');
function setColor(color) {
  settings.color = color;
  stage.style.setProperty('--tint', color); // the backdrop picks up a hint of the squishy's color
  $('custom-color').value = color;
  markSelected(swatchList, color);
  persist();
}

function selectType(key, color = SQUISHIES[key].color) {
  settings.type = key;
  squishy.setType(SQUISHIES[key]);
  squishy.jiggle(200);
  audio.setBody(squishy.type);
  setColor(color);
  markSelected(typeList, key);
}

function selectFilling(key) {
  settings.filling = key;
  squishy.setFilling(FILLINGS[key]);
  sound.reset();
  markSelected(fillingList, key);
}

buildSquishyPicker(typeList, SQUISHIES, (key) => {
  startAudio();
  returnTo = null;
  selectType(key);
  if (squishy.type.start && squishy.type.start !== settings.filling) selectFilling(squishy.type.start); // a slime opens as itself
  syncLabels();
  persist();
  preview(260, 0.75);
});

buildFillingPicker(fillingList, FILLINGS, (key) => {
  startAudio();
  returnTo = null;
  selectFilling(key);
  syncLabels();
  persist();
  preview(380, 0.85);
});

// ---- shuffle: a new squishy + filling + color in one tap ----
$('shuffle-button').addEventListener('click', (e) => {
  startAudio();
  const next = pickShuffle(settings, { squishies: SQUISHIES, fillings: FILLINGS, swatches: SWATCHES });
  returnTo = null;
  selectType(next.type, next.color);
  selectFilling(next.filling);
  syncLabels();
  persist();
  preview(420, 0.9);
  e.currentTarget.classList.toggle('rolled');
});

buildSwatches(swatchList, SWATCHES, $('custom-color'), (color, clicked) => {
  setColor(color);
  if (clicked) uiClick(true);
});

// ---- look ----
bindSegmented($('look'), settings.look, (v) => { settings.look = v; uiClick(); persist(); });
const setFace = bindToggle($('face-toggle'), settings.face, (on) => { settings.face = on; settings.faceChosen = true; uiClick(on); persist(); });
bindToggle($('haptics-toggle'), settings.haptics, (on) => { settings.haptics = on; uiClick(on); persist(); });
$('haptics-row').hidden = !hapticsSupported;

// ---- shelf: visit a found character, then go back to your own squishy ----
function applySquishy({ type, filling, color, face }) {
  selectType(type, color);
  selectFilling(filling);
  settings.face = face;
  setFace(face);
  syncLabels();
  persist();
  preview(320, 0.8);
}
const shelf = bindShelf({
  dialog: $('shelf'), button: $('shelf-button'), count: $('shelf-count'), grid: $('shelf-grid'),
  progress: $('shelf-progress'), profile: $('shelf-profile'), collection, squishies: SQUISHIES, fillings: FILLINGS,
  current: () => (character ? { id: character.id, befriend } : null),
  onCard: async (id) => {
    uiClick(true);
    const c = CHARACTER_BY_ID[id];
    try {
      const file = await drawCharacterCard(c, { squishies: SQUISHIES, fillings: FILLINGS, url: SITE });
      await shareCard(file, { text: `${c.name}, ${c.archetype.toLowerCase()}. ${SITE}`, toast });
    } catch { toast('Couldn’t make the card. Try again.', 3200); }
  },
  onVisit: (id) => {
    const { home } = CHARACTER_BY_ID[id];
    if (settings.type === home.type && settings.filling === home.filling) return;
    if (!returnTo) returnTo = { type: settings.type, filling: settings.filling, color: settings.color, face: settings.face };
    applySquishy({ ...home, color: SQUISHIES[home.type].color, face: true }); // a visit shows their face
  },
});
// the label's name: a character opens its card in the collection; a plain squishy opens its picker
$('tag-name').addEventListener('click', () => {
  startAudio();
  if (character) shelf.open(character.id);
  else $('chip-type').click();
});
$('plate-back').addEventListener('click', () => {
  const back = returnTo;
  returnTo = null;
  if (back) applySquishy(back);
});

// ---- share ----
$('share-button').addEventListener('click', async () => {
  uiClick(true);
  const label = `${squishy.type.name.toLowerCase()} with ${squishy.filling.name.toLowerCase()}`;
  const result = await shareSquishy(settings, label);
  if (result === 'copied') toast('Link copied');
  if (result === 'failed') toast('Couldn’t copy. Copy the link from the address bar.', 3600);
});

// ---- options panel: phone bottom sheet, and collapsible for a full-screen squishy ----
const setSheetOpen = bindSheet({ sheet: $('sheet'), handle: $('sheet-handle'), stage });
const setPanelOpen = bindPanelToggle({
  app: document.querySelector('.app'),
  rail: $('sheet'),
  button: $('panel-toggle'),
  handle: $('sheet-handle'),
  initialOpen: settings.panelOpen,
  onChange: (open) => {
    settings.panelOpen = open;
    if (!open) setSheetOpen(false);
    uiClick(open);
    persist();
  },
});

// "Mochi with wax coat": each part opens its picker, so fillings are one tap away on phones too
const PHONE = matchMedia('(max-width: 820px)');
for (const chip of [$('chip-type'), $('chip-filling')]) {
  chip.addEventListener('click', () => {
    startAudio();
    const section = $(chip.dataset.section);
    setPanelOpen(true);
    if (PHONE.matches) setSheetOpen(true);
    // wait for the panel/sheet to start moving, then bring the section into view and flag it
    requestAnimationFrame(() => {
      section.scrollIntoView({ block: 'start', behavior: REDUCED.matches ? 'auto' : 'smooth' });
      section.classList.remove('flash'); void section.offsetWidth; section.classList.add('flash');
      section.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
    });
  });
}

// ---- hide every button (H): just the squishy, for squishing in peace or filming ----
const app = document.querySelector('.app'), showButtons = $('show-buttons');
let quietTimer = 0, panelBefore = true;
const wake = () => {
  if (!app.dataset.clean) return;
  app.dataset.clean = 'on';
  clearTimeout(quietTimer);
  quietTimer = setTimeout(() => { if (app.dataset.clean) app.dataset.clean = 'quiet'; }, 2500);
};
function setClean(on) {
  if (on === !!app.dataset.clean) return;
  showButtons.hidden = !on;
  if (on) { panelBefore = settings.panelOpen; app.dataset.clean = 'on'; wake(); } else { delete app.dataset.clean; clearTimeout(quietTimer); }
  if (!PHONE.matches) setPanelOpen(on ? false : panelBefore);
  if (on) showButtons.focus({ preventScroll: true }); else $('clean-toggle').focus({ preventScroll: true });
  requestAnimationFrame(measureInsets);
  markDirty();
}
$('clean-toggle').addEventListener('click', () => { startAudio(); setClean(true); });
showButtons.addEventListener('click', () => setClean(false));
for (const type of ['pointermove', 'pointerdown']) window.addEventListener(type, wake, { passive: true });
window.addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() !== 'h' || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('input, textarea, select, dialog')) return;
  setClean(!app.dataset.clean);
});

// ---- sound on/off (M) ----
const soundButton = $('sound-toggle');
function setMuted(muted) {
  settings.muted = muted;
  audio.setMuted(muted);
  soundButton.setAttribute('aria-pressed', String(muted));
  const label = muted ? 'Unmute sound (M)' : 'Mute sound (M)';
  soundButton.setAttribute('aria-label', label);
  soundButton.title = label;
  persist();
}
soundButton.addEventListener('click', () => { startAudio(); setMuted(!settings.muted); });
window.addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() !== 'm' || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
  setMuted(!settings.muted);
});

// ---- record: a 10 s vertical clip with the real sound ----
const DARK = matchMedia('(prefers-color-scheme: dark)');
let theme = null;
const readTheme = () => {
  const css = getComputedStyle(document.documentElement);
  const get = (n) => css.getPropertyValue(n).trim();
  theme = { mat: get('--mat'), ink: get('--ink'), muted: get('--muted'), panel: get('--panel'), line: get('--line'), accent: get('--accent'), dark: DARK.matches };
};
DARK.addEventListener?.('change', () => { theme = null; });
// clips are full HD whatever the screen
const onRecording = (on) => { renderer.setSharp(on, squishy.R); };
const stageInfo = () => ({ canvas: renderer.canvas, center: renderer.center, radius: squishy.R, unit: renderer.radius, dpr: renderer.dpr, scene: renderer.real });
const record = bindRecord({
  button: $('record-button'), dialog: $('clip-dialog'), video: $('clip-video'),
  post: $('clip-post'), save: $('clip-save'), discard: $('clip-discard'),
  stage, audio, toast, stageInfo, onRecording,
  unmute: () => setMuted(false),
  info: () => {
    if (!theme) readTheme();
    return {
      ...theme, tint: settings.color, typeName: squishy.type.name, fillingName: squishy.filling.name, url: SITE,
      characterName: character?.name ?? '', archetype: character?.archetype ?? '', no: character ? seriesNumber(character.id) : '',
    };
  },
});

// ---- input ----
let hover = null;   // pointer position over the stage, in squishy space (characters that watch you)
let touchAt = null; // on touch screens there's no hover: watchers look at the last place you touched
renderer.canvas.addEventListener('pointermove', (e) => { hover = renderer.toLocal(e.clientX, e.clientY); }, { passive: true });
renderer.canvas.addEventListener('pointerleave', () => { hover = null; });
renderer.canvas.addEventListener('pointerup', (e) => {
  if (e.pointerType !== 'mouse') touchAt = { at: renderer.toLocal(e.clientX, e.clientY), t: performance.now() };
}, { passive: true });
bindPointerInput(renderer.canvas, squishy, (x, y) => renderer.toLocal(x, y), startAudio);

const handEls = { Left: $('hand-left'), Right: $('hand-right') };
const inApp = inAppBrowser();
if (inApp) {
  $('camera-inapp').hidden = false;
  $('camera-inapp').textContent = `The camera doesn’t work in ${inApp}. Open this page in Chrome or Safari.`;
}
const tracker = new HandTracker({
  video: $('camera-video'),
  overlay: $('camera-overlay'),
  squishy,
  viewport: () => ({ width: renderer.width, height: renderer.height }),
  onStatus: (msg, isError) => { renderCameraStatus($('camera-status'), msg, isError); if (isError) toast(msg, 5000); },
  onGuide: (guide) => renderGuide($('camera-guide'), guide),
  onHands: (hands) => renderHands(handEls, hands),
});
const cameraOn = (on) => {
  $('camera-quick').setAttribute('aria-pressed', String(on));
  $('camera-quick').lastElementChild.textContent = on ? 'Stop hands' : 'Use hands';
};
$('camera-quick').addEventListener('click', () => $('camera-button').click()); // the camera picture says what to do next
// get the hand model early: when someone reaches for the button, or once a computer with a camera has had its first squish
for (const id of ['camera-quick', 'camera-button']) for (const type of ['pointerenter', 'focus', 'pointerdown']) $(id).addEventListener(type, () => inApp || tracker.warm(), { passive: true, once: true });
$('start').addEventListener('click', () => setTimeout(async () => {
  if (inApp || navigator.connection?.saveData || !matchMedia('(pointer: fine)').matches) return;
  const devices = await navigator.mediaDevices?.enumerateDevices?.().catch(() => []) ?? [];
  if (devices.some((d) => d.kind === 'videoinput')) (await import('./input/handModel.js')).prefetch();
}, 9000), { once: true });
$('camera-button').addEventListener('click', async () => {
  const button = $('camera-button');
  uiClick(true);
  startAudio();
  if (tracker.active) {
    tracker.stop();
    $('camera-preview').classList.remove('open');
    $('hands').hidden = true;
    button.textContent = 'Turn on camera';
    cameraOn(false);
    renderCameraStatus($('camera-status'), '');
    return;
  }
  button.disabled = true;
  $('camera-preview').classList.add('open');
  const ok = await tracker.start();
  button.disabled = false;
  if (!ok) { $('camera-preview').classList.remove('open'); return; }
  $('hands').hidden = false;
  button.textContent = 'Turn off camera';
  cameraOn(true);
});

// ---- keep the squishy clear of the title and buttons, whatever their size (long names wrap on small phones) ----
function measureInsets() {
  if (app.dataset.clean) { renderer.setInsets(28, 28); return; }
  const st = stage.getBoundingClientRect();
  const title = document.querySelector('.hud-title').getBoundingClientRect();
  const lowest = Math.min(
    document.querySelector('.actions').getBoundingClientRect().top,
    $('tag').getBoundingClientRect().top,
  );
  renderer.setInsets(title.bottom - st.top + 12, st.bottom - lowest + 12);
}
new ResizeObserver(measureInsets).observe(stage);
new ResizeObserver(measureInsets).observe(document.querySelector('.hud-title'));
new ResizeObserver(measureInsets).observe($('tag'));

// ---- loop ----
let accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
  accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
});

let last = performance.now();
let dirty = true, lastFace = '', drew = false;
let faceMoved = false, atRest = false, calmFrom = 0, fine = false, fineAt = 0, fineCost = 0;
const markDirty = () => { dirty = true; };
['click', 'input', 'resize'].forEach((type) => window.addEventListener(type, markDirty, { passive: true }));
REDUCED.addEventListener?.('change', markDirty);

/**
 * Drawing is the expensive part, so nothing is drawn while nothing changes: a squishy at rest costs no power.
 */
function shouldDraw(now) {
  const settled = squishy.settled && !squishy.cracks.length;
  if (dirty || tracker.active || record.active || !(settled || (renderer.blurred && squishy.calm))) { dirty = faceMoved = fine = false; calmFrom = now; return true; }
  if (!renderer.blurred) { const moved = faceMoved; faceMoved = false; return moved; }
  // slow devices draw softly while things move, then get one sharp picture to rest on
  if ((fine && settled && atRest && !faceMoved) || now - calmFrom < 400 || now - fineAt < fineCost * 4) return false;
  fine = true; atRest = settled; faceMoved = false;
  return true;
}

function frame(now) {
  const elapsed = (now - last) / 1000, dt = Math.min(0.05, elapsed);
  last = now;
  renderer.tick(dt);
  squishy.R = renderer.fit(squishy.type, squishy.extent);
  const steps = Math.max(1, Math.ceil(dt / SUBSTEP));
  for (let i = 0; i < steps; i++) squishy.step(dt / steps);
  if (dt > 0) sound.update(dt);
  squishy.fadeCracks(dt);

  renderer.keepPace(elapsed, drew);
  if (renderer.moving) dirty = true;
  const faceAt = (squishy.type.face?.y ?? 0) * squishy.R;
  const watch = hover ?? (touchAt && now - touchAt.t < 2500 ? touchAt.at : null);
  const pointer = watch && squishy.R ? [watch[0] / squishy.R, (watch[1] - faceAt) / squishy.R] : null;
  // the face reacts to fingers that are pressing now, not to dents still rising after a release
  let held = 0;
  for (const c of squishy.contacts.values()) if (c.held) held = Math.max(held, c.depth);
  const expr = mood.update(now / 1000, dt, Math.min(1, held), pointer, squishy.stretch.amount);
  if (mood.takeBounce() && !REDUCED.matches) squishy.jiggle(160);
  for (const event of mood.takeEvents()) onQuirk(event);
  const faceKey = `${expr.eyes}${expr.mouth}${expr.lid.toFixed(2)}${expr.blush.toFixed(2)}${expr.look[0].toFixed(1)}${expr.look[1].toFixed(1)}`;
  if (faceKey !== lastFace) { lastFace = faceKey; faceMoved = true; }   // a new expression must draw, even when the body is still
  drew = shouldDraw(now);
  if (drew) {
    const from = performance.now();
    renderer.fine = fine;
    const look = { toon: settings.look === 'toon', face: settings.face, color: settings.color, still: REDUCED.matches, mood: expr };
    renderer.draw(squishy, look, now / 1000, tracker.active ? tracker.trackedHands : [], accent || '#f2c94c');
    if (fine) { fineAt = performance.now(); fineCost = fineAt - from; drew = false; } // the sharp picture is allowed to be slow
    const place = renderer.real ? 'bench' : 'paper';
    if (stage.dataset.place !== place) stage.dataset.place = place; // the bench is bright, so the text over it stays dark
  }
  goals.update(dt, { held: held > 0, waxLeft: squishy.shell?.left });
  const worn = !!squishy.shell && squishy.shell.left < 0.985;
  if ($('new-coat').hidden === worn) $('new-coat').hidden = !worn;
  record.frame(stageInfo());

  hud.squish(squishy.squash);
  hud.update(now, { today: counter.today });
  requestAnimationFrame(frame);
}

// ---- boot ----
markSelected(typeList, settings.type);
markSelected(fillingList, settings.filling);
setColor(settings.color);
syncLabels();
setMuted(settings.muted);
requestAnimationFrame(frame);

// ---- 3D: loads after the page is usable; without WebGL the 2D drawing simply stays ----
import('./render3d/studio.js').then(async ({ Studio }) => {
  const studio = new Studio();
  await studio.prepare({ key: squishy.type.key, type: squishy.type, fillingKey: squishy.filling.key, filling: squishy.filling, color: settings.color });
  renderer.useStudio(studio, new URLSearchParams(location.search).get('quality') === 'high');
  squishy.surface = (x, y) => studio.front(squishy.type.key, squishy.type, x / squishy.R, -y / squishy.R);
  setPortraits((canvas, type, { filling, ...opts }) => {
    if (studio.lost) return false;
    studio.portrait(canvas, type, FILLINGS[filling ?? type.start] ?? FILLINGS.butter, opts);
    return true;
  });
  if (shelf.isOpen) shelf.refresh();
  // pointing at a card gets that squishy ready, so the ones nobody picks cost nothing
  typeList.addEventListener('pointerover', (e) => { const b = e.target.closest('[data-v]'); if (b) studio.ready(SQUISHIES[b.dataset.v], !!SQUISHIES[b.dataset.v].start && SQUISHIES[b.dataset.v].start === 'jelly'); }, { passive: true });
  document.fonts?.ready.then(() => { studio.repaint(); markDirty(); }); // the butter wrapper is printed with the page's font
}).catch((e) => console.info('Squish Lab: 3D is off, using the 2D look.', e?.message ?? e));
