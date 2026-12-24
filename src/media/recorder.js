/**
 * Records a canvas stream plus the squish sound into a video file, fully on-device.
 * Pure helpers are exported for tests; ClipRecorder wraps MediaRecorder.
 */

// MP4 first: Instagram, TikTok and iOS Photos take it as-is. WebM is the fallback (older Chrome, Firefox).
export const MIME_PREFERENCE = [
  'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
  'video/mp4;codecs=avc1,mp4a',
  'video/mp4',
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
];

/** The first container this browser can record, or null when it can't record video at all. */
export function pickMimeType(isTypeSupported) {
  if (typeof isTypeSupported !== 'function') return null;
  return MIME_PREFERENCE.find((type) => { try { return isTypeSupported(type); } catch { return false; } }) ?? null;
}

export const extensionFor = (mime) => (String(mime).startsWith('video/mp4') ? 'mp4' : 'webm');

/** "squish-lab-mochi-wax-coat-004.mp4" */
export function clipFileName(typeName, fillingName, sample, mime) {
  const slug = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const parts = ['squish-lab', slug(typeName), slug(fillingName), formatSample(sample)].filter(Boolean);
  return `${parts.join('-')}.${extensionFor(mime)}`;
}

/** Sample numbers on the clip label: 1 → "001". */
export const formatSample = (n) => String(Math.max(1, Math.floor(Number(n) || 1))).padStart(3, '0');

/** "0:07" */
export function formatCountdown(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Can this browser make a clip? (MediaRecorder, canvas capture, and a supported container.) */
export function canRecord(win = globalThis) {
  const MR = win.MediaRecorder;
  const canvasCapture = typeof win.HTMLCanvasElement !== 'undefined' && 'captureStream' in win.HTMLCanvasElement.prototype;
  return Boolean(MR && canvasCapture && pickMimeType(MR.isTypeSupported?.bind(MR)));
}

export class ClipRecorder {
  /**
   * @param canvas  the composed 9:16 canvas
   * @param audio   MediaStream with the squish sound (may be null: video only)
   */
  constructor(canvas, audio) {
    this.canvas = canvas;
    this.audio = audio;
    this.mime = pickMimeType(MediaRecorder.isTypeSupported.bind(MediaRecorder));
    this.recorder = null;
    this.startedAt = 0;
  }

  get active() { return this.recorder?.state === 'recording'; }
  get elapsed() { return this.active ? (performance.now() - this.startedAt) / 1000 : 0; }

  /** Starts recording; resolves with { blob, seconds, mime } when stop() is called (or the recorder fails). */
  start() {
    const stream = this.canvas.captureStream(30);
    for (const track of this.audio?.getAudioTracks() ?? []) stream.addTrack(track);
    const chunks = [];
    const recorder = new MediaRecorder(stream, { mimeType: this.mime, videoBitsPerSecond: 10_000_000, audioBitsPerSecond: 192_000 });
    this.recorder = recorder;
    this.startedAt = performance.now();
    return new Promise((resolve, reject) => {
      recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      recorder.onerror = (e) => reject(e.error ?? new Error('Recording failed'));
      recorder.onstop = () => {
        const seconds = (performance.now() - this.startedAt) / 1000;
        stream.getVideoTracks().forEach((t) => t.stop()); // the audio track belongs to the engine; leave it running
        this.recorder = null;
        resolve({ blob: new Blob(chunks, { type: this.mime.split(';')[0] }), seconds, mime: this.mime });
      };
      recorder.start(250);
    });
  }

  stop() { if (this.active) this.recorder.stop(); }
}
