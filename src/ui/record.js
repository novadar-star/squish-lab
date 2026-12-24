import { ClipRecorder, canRecord, clipFileName, formatCountdown } from '../media/recorder.js';
import { ClipComposer } from '../media/clip.js';

export const CLIP_SECONDS = 10;
export const MIN_SECONDS = 1;
const SAMPLE_KEY = 'squishlab.samples';

const readSamples = () => { try { return Number(localStorage.getItem(SAMPLE_KEY)) || 0; } catch { return 0; } };
const writeSamples = (n) => { try { localStorage.setItem(SAMPLE_KEY, String(n)); } catch { /* private mode: numbering restarts */ } };

/**
 * Record: a 10-second 9:16 clip of the squishy with its real sound, reviewed in a sheet,
 * then posted (share sheet with the file), saved, or discarded. Nothing leaves the device
 * unless the visitor posts it.
 *
 * @param opts.button, dialog, video, post, save, discard, stage  elements
 * @param opts.audio     AudioEngine
 * @param opts.info      () => label info for the current squishy (see ClipComposer.draw)
 * @param opts.unmute    () => void, called when recording starts while muted
 * @param opts.toast     (message, ms?) => void
 * @returns { frame(stage) } call every animation frame; { active }
 */
export function bindRecord(opts) {
  const { button, dialog, video, post, save, discard, stage, audio, info, unmute, toast } = opts;
  if (!canRecord(window)) return { active: false, frame() {} };
  button.hidden = false;

  const composer = new ClipComposer();
  const label = button.querySelector('.rec-label');
  let recorder = null, clip = null, url = '', autoStop = 0;
  // the sample number shown while recording is the one this clip keeps
  let composerSample = readSamples() + 1;

  const setRecording = (on) => {
    stage.toggleAttribute('data-recording', on);
    opts.onRecording?.(on);
    button.setAttribute('aria-pressed', String(on));
    button.setAttribute('aria-label', on ? 'Stop recording' : 'Record a 10 second clip');
    label.textContent = on ? formatCountdown(CLIP_SECONDS) : 'Record';
  };
  setRecording(false);

  async function start() {
    const tap = audio.tap();
    if (audio.muted) { unmute(); toast('Sound on for your clip'); }
    composer.reset();
    recorder = new ClipRecorder(composer.canvas, tap?.stream ?? null);
    api.frame(opts.stageInfo(), 0); // the first frame exists before the recorder starts
    let result;
    setRecording(true);
    autoStop = setTimeout(stop, CLIP_SECONDS * 1000);
    try {
      result = await recorder.start();
    } catch {
      toast('Recording stopped. Try again.', 3200);
      return finish();
    }
    finish();
    if (result.seconds < MIN_SECONDS || !result.blob.size) { toast('Too short. Record at least a second.'); return; }
    review(result);
  }

  function stop() { recorder?.stop(); }

  function finish() {
    clearTimeout(autoStop);
    recorder = null;
    setRecording(false);
  }

  function review({ blob, mime }) {
    writeSamples(composerSample);
    const { typeName, fillingName } = info();
    clip = new File([blob], clipFileName(typeName, fillingName, composerSample, mime), { type: blob.type });
    url = URL.createObjectURL(clip);
    video.src = url;
    video.controls = false;
    video.muted = false;
    const canPost = Boolean(navigator.canShare?.({ files: [clip] }));
    post.hidden = !canPost;
    save.classList.toggle('primary', !canPost);
    dialog.showModal();
    video.play().catch(() => { video.muted = true; video.controls = true; video.play().catch(() => {}); });
  }

  function close() {
    video.pause();
    video.removeAttribute('src');
    video.load();
    if (url) URL.revokeObjectURL(url);
    url = ''; clip = null;
    composerSample = readSamples() + 1;
    if (dialog.open) dialog.close();
  }

  button.addEventListener('click', () => (recorder ? stop() : start()));
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });

  post.addEventListener('click', async () => {
    if (!clip) return;
    try {
      await navigator.share({ files: [clip], title: 'Squish Lab', text: info().url ?? 'squish-lab-beryl.vercel.app' });
    } catch (err) {
      if (err?.name !== 'AbortError') toast('Couldn’t open sharing. Save the clip instead.', 3200);
    }
  });
  save.addEventListener('click', () => {
    if (!clip) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = clip.name;
    document.body.append(a);
    a.click();
    a.remove();
    toast('Saved');
  });
  discard.addEventListener('click', close);
  dialog.addEventListener('close', close);
  dialog.addEventListener('click', (e) => { if (e.target === dialog) close(); }); // tap outside

  const api = {
    get active() { return Boolean(recorder); },
    /** Draws the clip frame from the stage; cheap no-op when not recording. */
    frame(stageInfo, elapsed = recorder?.elapsed ?? 0) {
      if (!recorder) return;
      composer.draw(stageInfo, { ...info(), sample: composerSample }, elapsed, audio.level());
      const left = CLIP_SECONDS - elapsed;
      const text = formatCountdown(left);
      if (label.textContent !== text) label.textContent = text;
    },
  };
  return api;
}
