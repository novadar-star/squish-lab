/**
 * Finds hands away from the page, so the squishy keeps moving while the model starts and while it looks.
 * A classic worker on purpose: MediaPipe loads its own script with importScripts, which module workers lack.
 */
const model = import('./handModel.js');
let landmarker = null;

self.onmessage = async ({ data }) => {
  if (data.type === 'frame') {
    let result = null;
    try { result = landmarker.detectForVideo(data.frame, data.time); } catch { /* skip this frame */ }
    data.frame.close();
    self.postMessage({ type: 'hands', result: result && { landmarks: result.landmarks, handednesses: result.handednesses } });
    return;
  }
  const { download, createLandmarker } = await model.catch(() => ({}));
  const onProgress = (share) => self.postMessage({ type: 'progress', share });
  try {
    if (data.type === 'warm') await download(onProgress);
    if (data.type === 'start') { landmarker ??= await createLandmarker(onProgress); self.postMessage({ type: 'ready' }); }
  } catch (e) {
    if (data.type === 'start') self.postMessage({ type: 'failed', reason: String(e?.message ?? e) });
  }
};
