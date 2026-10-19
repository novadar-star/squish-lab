import { SQUISHIES } from './config/squishies.js';
import { FILLINGS } from './config/fillings.js';
import { SWATCHES } from './config/palette.js';
import { rnd, TAU } from './core/math.js';
import { Squishy } from './core/squishy.js';
import { loadSettings, saveSettings, riseScaleFor } from './core/settings.js';
import { AudioEngine } from './audio/engine.js';
import { SoundDriver } from './audio/driver.js';
import { Renderer } from './render/renderer.js';
import { bindPointerInput } from './input/pointer.js';
import { HandTracker } from './input/handTracker.js';
import { buildSquishyPicker, buildFillingPicker, buildSwatches, markSelected } from './ui/pickers.js';
import { bindToggle, bindSegmented, bindRange } from './ui/controls.js';
import { Hud } from './ui/hud.js';
import { wearSource, renderWearPanel, renderCameraStatus, renderHands } from './ui/panels.js';
import { buzz, hapticsSupported } from './ui/haptics.js';
import { decodeShare, shareSquishy } from './ui/share.js';
import { SquishCounter, milestoneMessage } from './ui/counter.js';
import { createToaster } from './ui/toast.js';
import { inAppBrowser } from './ui/environment.js';
import { bindSheet } from './ui/sheet.js';
import { bindPanelToggle } from './ui/panel.js';

const $ = (id) => document.getElementById(id);
const SUBSTEP = 1 / 120; // physics runs at a fixed 120 Hz regardless of frame rate

// ---- state ----
const settings = loadSettings();
const persist = () => saveSettings(settings);

// a shared link (#s=berry&f=vaseline…) opens that exact squishy
const shared = decodeShare(location.hash, { squishies: SQUISHIES, fillings: FILLINGS });
if (shared) {
  Object.assign(settings, shared);
  if (!shared.color) settings.color = SQUISHIES[settings.type].color;
  persist();
  history.replaceState(null, '', location.pathname + location.search); // later changes shouldn't look like the shared one
}
const squishy = new Squishy(SQUISHIES[settings.type], FILLINGS[settings.filling]);
squishy.riseScale = riseScaleFor(settings.slowRise);
const audio = new AudioEngine();
audio.setVolume(settings.volume);
audio.setBodyTone(squishy.type.snd);
const sound = new SoundDriver(audio, squishy, { onCrunch: (i) => { if (settings.haptics) buzz(i); } });
const renderer = new Renderer($('stage-canvas'));
const hud = new Hud({
  wordmark: $('wordmark'), subtitle: $('subtitle'), squishes: $('meter-squishes'), crunch: $('meter-crunch'),
  hint: $('hint'), wearBar: $('wear-bar'), total: $('total-squishes'),
});
const toast = createToaster($('toast'));
const counter = new SquishCounter();
const wearEls = { group: $('wear-group'), label: $('wear-label'), action: $('wear-refresh'), note: $('wear-note') };

// ---- start screen: phones start muted, so one deliberate tap unlocks sound ----
const startScreen = $('start');
let started = false;
function startAudio() {
  audio.ensure();
  if (started) return;
  started = true;
  startScreen.classList.add('gone');
}
if (shared) {
  $('start-title').textContent = `Squish this ${SQUISHIES[settings.type].name.toLowerCase()}`;
  startScreen.querySelector('.start-sub').textContent = 'Someone shared it with you. Sound on.';
}
$('start-button').addEventListener('click', () => {
  startAudio();
  preview(450, 0.9); // the first sound comes right away
  renderer.canvas.focus({ preventScroll: true });
});

// every real squish counts (previews don't)
squishy.on('press', (c) => {
  if (c.id === 'preview') return;
  hud.dismissHint();
  const milestone = counter.add();
  if (milestone) toast(milestoneMessage(milestone), 3200);
});
const uiClick = (high) => { if (settings.uiClicks) audio.click(high); };

/** A short automatic squish so a new choice is heard right away. */
function preview(ms, pressure) {
  const a = rnd(0, TAU), r = rnd(0, 0.35) * squishy.R;
  squishy.press('preview', Math.cos(a) * r, Math.sin(a) * r, pressure);
  setTimeout(() => squishy.release('preview'), ms);
}

function syncLabels() {
  hud.setSubtitle(`${squishy.type.name}, ${squishy.filling.name.toLowerCase()}`);
  renderWearPanel(wearEls, wearSource(squishy.type, squishy.filling));
  $('face-toggle').disabled = !squishy.type.face;
}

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

buildSquishyPicker(typeList, SQUISHIES, (key) => {
  startAudio();
  settings.type = key;
  squishy.setType(SQUISHIES[key]);
  squishy.jiggle(200);
  audio.setBodyTone(squishy.type.snd);
  setColor(squishy.type.color);
  markSelected(typeList, key);
  syncLabels();
  persist();
  preview(260, 0.75);
});

buildFillingPicker(fillingList, FILLINGS, (key) => {
  startAudio();
  settings.filling = key;
  squishy.setFilling(FILLINGS[key]);
  sound.reset();
  markSelected(fillingList, key);
  syncLabels();
  persist();
  preview(380, 0.85);
});

buildSwatches(swatchList, SWATCHES, $('custom-color'), (color, clicked) => {
  setColor(color);
  if (clicked) uiClick(true);
});

// ---- look & sound controls ----
bindSegmented($('look'), settings.look, (v) => { settings.look = v; uiClick(); persist(); });
bindToggle($('face-toggle'), settings.face, (on) => { settings.face = on; uiClick(on); persist(); });
bindToggle($('clicks-toggle'), settings.uiClicks, (on) => { settings.uiClicks = on; if (on) uiClick(true); persist(); });
bindToggle($('haptics-toggle'), settings.haptics, (on) => { settings.haptics = on; uiClick(on); persist(); });
$('haptics-row').hidden = !hapticsSupported;
bindRange($('slow-rise'), settings.slowRise, (v) => { settings.slowRise = v; squishy.riseScale = riseScaleFor(v); persist(); });
bindRange($('volume'), settings.volume, (v) => { settings.volume = v; audio.setVolume(v); persist(); });
$('wear-refresh').addEventListener('click', () => { squishy.refreshSurface(); squishy.jiggle(120); uiClick(true); });

// ---- share ----
$('share-button').addEventListener('click', async () => {
  uiClick(true);
  const label = `${squishy.type.name.toLowerCase()} with ${squishy.filling.name.toLowerCase()}`;
  const result = await shareSquishy(settings, label);
  if (result === 'copied') toast('Link copied. Send it to a friend.');
  if (result === 'failed') toast('Copying was blocked. Share the page link from your browser menu.', 3600);
});

// ---- options panel: phone bottom sheet, and collapsible for a full-screen squishy ----
const setSheetOpen = bindSheet({ sheet: $('sheet'), handle: $('sheet-handle'), stage });
bindPanelToggle({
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

// ---- input ----
bindPointerInput(renderer.canvas, squishy, (x, y) => renderer.toLocal(x, y), startAudio);

const handEls = { Left: $('hand-left'), Right: $('hand-right') };
const inApp = inAppBrowser();
if (inApp) {
  $('camera-inapp').hidden = false;
  $('camera-inapp').textContent = `Camera mode doesn't work inside ${inApp}'s browser. Open this page in Chrome or Safari to use it.`;
}
const tracker = new HandTracker({
  video: $('camera-video'),
  overlay: $('camera-overlay'),
  squishy,
  viewport: () => ({ width: renderer.width, height: renderer.height }),
  onStatus: (msg, isError) => renderCameraStatus($('camera-status'), msg, isError),
  onHands: (hands) => renderHands(handEls, hands),
});
$('camera-button').addEventListener('click', async () => {
  const button = $('camera-button');
  uiClick(true);
  startAudio();
  if (tracker.active) {
    tracker.stop();
    $('camera-preview').classList.remove('open');
    $('hands').hidden = true;
    button.textContent = 'Squish with camera';
    renderCameraStatus($('camera-status'), '');
    return;
  }
  button.disabled = true;
  $('camera-preview').classList.add('open');
  const ok = await tracker.start();
  button.disabled = false;
  if (!ok) { $('camera-preview').classList.remove('open'); return; }
  $('hands').hidden = false;
  button.textContent = 'Stop camera';
});

// ---- loop ----
let accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
  accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
});

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  squishy.R = renderer.radius;
  const steps = Math.max(1, Math.ceil(dt / SUBSTEP));
  for (let i = 0; i < steps; i++) squishy.step(dt / steps);
  if (dt > 0) sound.update(dt);
  squishy.fadeCracks(dt);

  const look = { toon: settings.look === 'toon', face: settings.face, color: settings.color };
  renderer.draw(squishy, look, now / 1000, tracker.active ? tracker.trackedHands : [], accent || '#cf3c71');

  const source = wearSource(squishy.type, squishy.filling);
  hud.squish(squishy.squash);
  hud.update(now, {
    today: counter.today,
    total: counter.total,
    crunchRate: sound.crunchRate(now),
    wear: source?.kind === 'skin' ? squishy.wear.skin : squishy.wear.coat,
  });
  requestAnimationFrame(frame);
}

// ---- boot ----
markSelected(typeList, settings.type);
markSelected(fillingList, settings.filling);
setColor(settings.color);
syncLabels();
requestAnimationFrame(frame);
