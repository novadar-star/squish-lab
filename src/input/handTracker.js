import { clamp } from '../core/math.js';
import { HAND_COLORS } from '../config/palette.js';
import { HandFinder } from './handFinder.js';

const FINGERTIPS = [8, 12, 16, 20];
const PALM = [0, 5, 9, 13, 17];
const EDGES = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];

const GRIP_ON = 0.35;          // grip above this starts a squeeze
const GRIP_OFF = 0.22;         // ...and it lets go below this
const LOST_AFTER_MS = 250;     // how long a hand can drop out before it lets go
const FIST_CURL = 0.95;        // fingertip-to-wrist distance (in palm lengths) of a closed fist
const OPEN_CURL = 1.85;        // ...and of a relaxed open hand
const HELP_AFTER_MS = 5000;    // no hand for this long: say what helps

/** What to tell someone while the camera is on, so waiting never looks like it's broken. */
export function guideFor({ camera, loaded, ready, hand, everSeen, squeezed, waited }) {
  if (!camera) return { step: 'camera', text: 'Allow the camera to use your hands.' };
  if (!ready) return loaded < 1
    ? { step: 'loading', text: `Getting hand control ready: ${Math.floor(loaded * 100)}%`, share: loaded }
    : { step: 'loading', text: 'Almost ready. Hold up a hand.', share: 1 };
  if (hand) return squeezed ? { step: 'found', text: '' } : { step: 'found', text: 'Got your hand! Make a fist to squish.' };
  if (waited > HELP_AFTER_MS) return { step: 'help', text: 'No hand yet. Show your whole palm, a little further back, in good light.' };
  return { step: 'looking', text: everSeen ? 'Lost your hand. Hold it up again.' : 'Hold up a hand, palm to the camera.' };
}

/** Says what actually went wrong with the camera, and what to do about it. */
export function cameraErrorMessage(e, secure = globalThis.isSecureContext !== false) {
  if (!secure || e?.message === 'unsupported') return 'This browser can’t use the camera here. Open the page in Chrome or Safari.';
  switch (e?.name) {
    case 'NotAllowedError':
    case 'SecurityError': return 'Camera access is blocked. Allow it in your browser’s site settings, then try again.';
    case 'NotFoundError':
    case 'OverconstrainedError': return 'No camera found on this device.';
    case 'NotReadableError':
    case 'AbortError': return 'The camera is busy in another app. Close it and try again.';
    default: return 'The camera didn’t start. Try again.';
  }
}

const newHand = () => ({ seen: false, grip: 0, x: 0, y: 0, openRef: OPEN_CURL, lastSeen: 0 });

/**
 * Camera squeezing with MediaPipe hand landmarks, up to two hands.
 * Grip = how curled the fingers are (fist = 1, open = 0); the palm picks where to press.
 * Everything runs on-device; frames never leave the browser.
 */
export class HandTracker {
  /**
   * @param video     <video> for the camera feed
   * @param overlay   <canvas> drawn over the video with the hand skeletons
   * @param squishy   core/squishy.js instance
   * @param viewport  () => ({ width, height }) of the stage, for mapping palm position
   * @param onStatus  (message, isError) => void, only for errors and for clearing them
   * @param onGuide   ({ step, text, share? } | null) => void, what to do next (see guideFor)
   * @param onHands   (hands) => void, called every tracked frame
   */
  constructor({ video, overlay, squishy, viewport, onStatus, onGuide = () => {}, onHands, finder = new HandFinder() }) {
    Object.assign(this, { video, overlay, squishy, viewport, onStatus, onGuide, onHands, finder });
    this.active = false;
    this.looking = false; // a frame is being looked at right now
    this.stream = null;
    this.lastVideoTime = -1;
    this.hands = { Left: newHand(), Right: newHand() };
  }

  get trackedHands() { return Object.values(this.hands); }

  /** Starts downloading the model before anyone asks for it. */
  warm() { this.finder.warm(); }

  async start() {
    const guide = this.guide = { camera: false, loaded: 0, ready: false, hand: false, everSeen: false, squeezed: false, waited: 0 };
    this.onStatus('');
    this.#tell();
    if (!navigator.mediaDevices?.getUserMedia) { this.stop(); this.onStatus(cameraErrorMessage(new Error('unsupported')), true); return false; }
    // both at once: the model arrives while the person is still answering the camera question
    const model = this.finder.start((share) => { guide.loaded = share; this.#tell(); }).then(() => true, () => false);
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: 'user' }, audio: false });
    } catch (e) {
      this.stop();
      this.onStatus(cameraErrorMessage(e), true);
      return false;
    }
    this.video.srcObject = this.stream;
    await this.video.play().catch(() => {});
    guide.camera = true;
    this.#tell();
    if (!await model) {
      this.stop();
      this.onStatus('Hand tracking didn’t load. Check your connection and try again.', true);
      return false;
    }
    guide.ready = true;
    this.active = true;
    this.lastHandAt = performance.now();
    this.#tell();
    requestAnimationFrame(() => this.#loop());
    return true;
  }

  #tell() {
    const next = this.guide && guideFor(this.guide);
    if (next?.text === this.told?.text && next?.step === this.told?.step) return;
    this.told = next;
    this.onGuide(next);
  }

  stop() {
    this.active = false;
    this.guide = this.told = null;
    this.onGuide(null);
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    for (const key of Object.keys(this.hands)) {
      this.hands[key].seen = false;
      this.squishy.release('hand' + key);
    }
    this.onHands(this.hands);
  }

  #loop() {
    if (!this.active) return;
    requestAnimationFrame(() => this.#loop());
    const v = this.video;
    if (this.looking || v.readyState < 2 || v.currentTime === this.lastVideoTime) return;
    this.lastVideoTime = v.currentTime;
    this.looking = true;
    this.finder.find(v, performance.now()).catch(() => null).then((result) => {
      this.looking = false;
      if (result && this.active) this.#see(result);
    });
  }

  #see(result) {
    const v = this.video;
    const vw = v.videoWidth || 640, vh = v.videoHeight || 480;
    const g = this.overlay.getContext('2d');
    if (this.overlay.width !== vw) { this.overlay.width = vw; this.overlay.height = vh; }
    g.clearRect(0, 0, vw, vh);

    const now = performance.now(), seen = new Set();
    (result.landmarks || []).forEach((landmarks, i) => {
      const key = this.#handKey(result, i, seen);
      this.#updateHand(key, landmarks, vw, vh, now);
      this.#drawSkeleton(g, landmarks, vw, vh, HAND_COLORS[key]);
    });
    for (const [key, hand] of Object.entries(this.hands)) {
      if (!seen.has(key) && now - hand.lastSeen > LOST_AFTER_MS) {
        if (hand.seen) { hand.seen = false; this.squishy.release('hand' + key); }
        hand.grip *= 0.8;
      }
    }
    const guide = this.guide, some = this.trackedHands.some((h) => h.seen);
    if (some) this.lastHandAt = now;
    guide.hand = some; guide.everSeen ||= some; guide.waited = now - this.lastHandAt;
    guide.squeezed ||= Object.keys(this.hands).some((key) => this.squishy.isHeld('hand' + key));
    this.#tell();
    this.onHands(this.hands);
  }

  /** MediaPipe labels hands as if the image were mirrored; our feed isn't, so swap. */
  #handKey(result, i, seen) {
    const label = result.handednesses?.[i]?.[0]?.categoryName || (i ? 'Left' : 'Right');
    let key = label === 'Left' ? 'Right' : 'Left';
    if (seen.has(key)) key = key === 'Left' ? 'Right' : 'Left';
    seen.add(key);
    return key;
  }

  #updateHand(key, L, vw, vh, now) {
    const hand = this.hands[key];
    const P = (j) => [L[j].x * vw, L[j].y * vh];
    const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const palmLength = Math.max(1, dist(P(0), P(9)));
    const curl = FINGERTIPS.reduce((s, j) => s + dist(P(j), P(0)), 0) / FINGERTIPS.length / palmLength;

    // the open reference adapts to each person's hand
    if (curl > hand.openRef) hand.openRef = curl;
    else hand.openRef += (OPEN_CURL - hand.openRef) * 0.003;
    const grip = clamp((hand.openRef - curl) / (hand.openRef - FIST_CURL), 0, 1);
    hand.grip += (grip - hand.grip) * 0.5;

    // mirrored palm position mapped onto the stage
    const px = PALM.reduce((s, j) => s + L[j].x, 0) / PALM.length;
    const py = PALM.reduce((s, j) => s + L[j].y, 0) / PALM.length;
    const { width, height } = this.viewport();
    hand.x += ((1 - px - 0.5) * width * 1.4 - hand.x) * 0.45;
    hand.y += ((py - 0.5) * height * 1.4 - hand.y) * 0.45;
    // where the fist really is, even past the edge of the squishy (for pulling with two)
    const real = [(1 - px - 0.5) * width * 1.4, (py - 0.5) * height * 1.4];
    hand.reach = hand.reach && hand.seen ? hand.reach.map((v, i) => v + (real[i] - v) * 0.45) : real;
    [hand.x, hand.y] = this.squishy.clampToBody(hand.x, hand.y);
    hand.seen = true;
    hand.lastSeen = now;

    const id = 'hand' + key, pressure = clamp((hand.grip - 0.1) / 0.8, 0.15, 1);
    if (hand.grip > (this.squishy.isHeld(id) ? GRIP_OFF : GRIP_ON)) {
      if (this.squishy.isHeld(id)) this.squishy.move(id, hand.x, hand.y, pressure, now);
      else this.squishy.press(id, hand.x, hand.y, pressure, now);
      this.squishy.reach(id, ...hand.reach, now); // two fists pull it apart or push it together
    } else {
      this.squishy.release(id);
    }
  }

  #drawSkeleton(g, L, vw, vh, color) {
    const P = (j) => [L[j].x * vw, L[j].y * vh];
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(255,255,255,.85)';
    for (const [a, b] of EDGES) { g.beginPath(); g.moveTo(...P(a)); g.lineTo(...P(b)); g.stroke(); }
    g.fillStyle = color;
    for (let j = 0; j < 21; j++) { g.beginPath(); g.arc(...P(j), 4.5, 0, Math.PI * 2); g.fill(); }
  }
}
