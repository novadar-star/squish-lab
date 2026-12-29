# MediaPipe Tasks Vision 0.10.14 (Apache 2.0)

Self-hosted so hand control starts faster, is cached for good, and makes no third-party request.
The version is in the folder name because these files are cached forever (see `vercel.json`): to update them,
make a new folder and change `FILES` in `src/input/handModel.js`.

- `vision_bundle.mjs`, `vision_wasm_internal.js`, `vision_wasm_internal.wasm`: from
  [@mediapipe/tasks-vision](https://www.npmjs.com/package/@mediapipe/tasks-vision) 0.10.14
- `hand_landmarker.task`: Google's `hand_landmarker/float16/1` model
