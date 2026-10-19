/**
 * iPhones treat web audio like a ringtone: with the silent switch on, it plays nothing.
 * Asking for "playback" (like a music or video app) makes it play anyway.
 *
 * - Safari 17+: the Audio Session API does this directly.
 * - Older iOS: a looping silent <audio> element started inside a tap moves the page
 *   into the playback category, and Web Audio follows.
 * Must run inside a user gesture.
 */
let done = false;
let silentLoop = null;

export function preferMediaPlayback() {
  if (done) return;
  done = true;
  if (navigator.audioSession) {
    try { navigator.audioSession.type = 'playback'; return; } catch { /* fall through */ }
  }
  if (!isIOS()) return;
  silentLoop = document.createElement('audio');
  silentLoop.src = URL.createObjectURL(new Blob([silentWav()], { type: 'audio/wav' }));
  silentLoop.loop = true;
  silentLoop.setAttribute('playsinline', '');
  silentLoop.setAttribute('x-webkit-airplay', 'deny');
  silentLoop.play().catch(() => {});
  // don't leave a "now playing" entry on the lock screen while the page is in the background
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) silentLoop.pause();
    else silentLoop.play().catch(() => {});
  });
}

export function isIOS(ua = navigator.userAgent, platform = navigator.platform, touchPoints = navigator.maxTouchPoints) {
  return /iP(hone|ad|od)/.test(ua) || (platform === 'MacIntel' && touchPoints > 1); // iPadOS reports as a Mac
}

/** A tiny mono 16-bit PCM WAV of silence. */
export function silentWav(seconds = 0.5, rate = 8000) {
  const samples = Math.round(seconds * rate);
  const buffer = new ArrayBuffer(44 + samples * 2);
  const v = new DataView(buffer);
  const text = (offset, s) => { for (let i = 0; i < s.length; i++) v.setUint8(offset + i, s.charCodeAt(i)); };
  text(0, 'RIFF'); v.setUint32(4, 36 + samples * 2, true); text(8, 'WAVE');
  text(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  text(36, 'data'); v.setUint32(40, samples * 2, true);
  return buffer; // sample bytes are already zero
}
