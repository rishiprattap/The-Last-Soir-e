import { mkdir, writeFile } from 'node:fs/promises';

const root = new URL('../public/face-tracking/', import.meta.url);
const cdn = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/';
const model = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
await mkdir(new URL('wasm/', root), {recursive:true});
const assets = ['vision_bundle.mjs','wasm/vision_wasm_internal.js','wasm/vision_wasm_internal.wasm','wasm/vision_wasm_nosimd_internal.js','wasm/vision_wasm_nosimd_internal.wasm','face_landmarker.task'];
await Promise.all(assets.map(async name => {
  const response = await fetch(name.endsWith('.task') ? model : cdn + name);
  if (!response.ok) throw new Error('Could not fetch ' + name + ': ' + response.status);
  await writeFile(new URL(name, root), new Uint8Array(await response.arrayBuffer()));
}));
