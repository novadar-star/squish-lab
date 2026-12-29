/**
 * Gives HandTracker one simple thing to ask: "which hands are in this frame?"
 * The answer comes from a worker, or from the page itself if the browser can't run the model in one.
 */
export class HandFinder {
  #worker = null;
  #waiting = null;     // { resolve, reject } of start()
  #answer = null;      // resolves the frame being looked at
  #local = null;       // the model on the page, when there's no worker
  #ready = null;

  /** Downloads the model ahead of time, so turning the camera on feels instant. */
  warm() {
    if (this.#ready) return;
    try { this.#open().postMessage({ type: 'warm' }); } catch { /* start() deals with it */ }
  }

  /** @param onProgress (0..1) => void, how much of the model has arrived */
  start(onProgress) {
    this.onProgress = onProgress;
    this.#ready ??= this.#start().catch((e) => { this.#ready = null; throw e; });
    return this.#ready;
  }

  /** @returns {Promise<{landmarks, handednesses}|null>} */
  async find(video, time) {
    if (this.#local) return this.#local.detectForVideo(video, time);
    const frame = await createImageBitmap(video);
    return new Promise((resolve) => {
      this.#answer = resolve;
      this.#worker.postMessage({ type: 'frame', frame, time }, [frame]);
    });
  }

  async #start() {
    try {
      const worker = this.#open();
      await new Promise((resolve, reject) => { this.#waiting = { resolve, reject }; worker.postMessage({ type: 'start' }); });
    } catch {
      this.#worker?.terminate(); this.#worker = null;
      const { createLandmarker } = await import('./handModel.js');
      this.#local = await createLandmarker((share) => this.onProgress?.(share));
    }
  }

  #open() {
    if (this.#worker) return this.#worker;
    const worker = this.#worker = new Worker(new URL('./handWorker.js', import.meta.url));
    worker.onmessage = ({ data }) => {
      if (data.type === 'progress') this.onProgress?.(data.share);
      if (data.type === 'ready') this.#waiting?.resolve();
      if (data.type === 'failed') this.#waiting?.reject(new Error(data.reason));
      if (data.type === 'hands') this.#answer?.(data.result);
    };
    worker.onerror = () => { this.#waiting?.reject(new Error('worker')); this.#answer?.(null); };
    return worker;
  }
}
