/**
 * The hand landmark model: downloading it (with progress) and starting it.
 * Used inside handWorker.js, and on the page itself where a worker can't run it.
 */
const FOLDER = new URL('../../vendor/mediapipe-0.10.14/', import.meta.url).href;
// sizes once unpacked: the server sends them compressed, so its own content-length can't be used
export const FILES = {
  wasm: { name: 'vision_wasm_internal.wasm', bytes: 9423986 },
  model: { name: 'hand_landmarker.task', bytes: 7819105 },
};
const TOTAL = Object.values(FILES).reduce((sum, f) => sum + f.bytes, 0);

let files = null;             // kept, so turning the camera off and on again doesn't load anything twice
let downloaded = {};
const listeners = new Set();

/** Puts both files in the browser's own cache, quietly, so a later start doesn't wait for the network. */
export const prefetch = () => Promise.all(Object.values(FILES).map((f) => fetch(FOLDER + f.name, { priority: 'low' }).then((r) => r.blob()))).catch(() => {});

/** Fetches both big files at the same time. Safe to call early, and more than once. */
export function download(onProgress) {
  if (onProgress) { listeners.add(onProgress); onProgress(share()); }
  files ??= Promise.all(Object.entries(FILES).map(async ([key, file]) => {
    const response = await fetch(FOLDER + file.name);
    if (!response.ok) throw new Error(`${file.name}: ${response.status}`);
    const out = new Uint8Array(file.bytes), reader = response.body.getReader();
    let at = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      out.set(value, at); // throws if the file is longer than expected
      at += value.length; downloaded[key] = at;
      for (const tell of listeners) tell(share());
    }
    if (at !== file.bytes) throw new Error(`${file.name}: cut off`);
    return [key, out];
  })).then(Object.fromEntries).catch((e) => { files = null; downloaded = {}; throw e; }); // a retry starts clean
  return files.finally(() => listeners.delete(onProgress));
}
const share = () => Object.values(downloaded).reduce((a, b) => a + b, 0) / TOTAL;

/**
 * Runs on the processor, not the graphics chip: the graphics chip is busy drawing the squishy, and it
 * first has to compile the model, which can take many seconds on some laptops.
 */
export async function createLandmarker(onProgress) {
  const [{ wasm, model }, vision] = await Promise.all([download(onProgress), import(`${FOLDER}vision_bundle.mjs`)]);
  const wasmUrl = URL.createObjectURL(new Blob([wasm], { type: 'application/wasm' }));
  try {
    return await vision.HandLandmarker.createFromOptions(
      { wasmLoaderPath: `${FOLDER}vision_wasm_internal.js`, wasmBinaryPath: wasmUrl },
      {
        baseOptions: { modelAssetBuffer: model.slice(), delegate: 'CPU' },
        canvas: typeof document === 'undefined' ? new OffscreenCanvas(1, 1) : document.createElement('canvas'),
        runningMode: 'VIDEO', numHands: 2, minHandDetectionConfidence: 0.5, minTrackingConfidence: 0.5,
      },
    );
  } finally { URL.revokeObjectURL(wasmUrl); }
}
