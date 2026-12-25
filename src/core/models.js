// Blender models. Built by tools/blender/*.py into public/assets/models.
// A model that fails to load returns null and the caller keeps its code-made shape,
// so the game always starts. Add ?art=code to the address to see the code-made versions.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const OFF = new URLSearchParams(location.search).get('art') === 'code';
const loader = new GLTFLoader();
const loaded = {};
const HASHES = __MODEL_HASHES__; // from vite.config.js

export async function loadModels(names) {
  if (OFF) return;
  await Promise.all(
    names.map(async (name) => {
      try {
        loaded[name] = await loader.loadAsync(`assets/models/${name}.glb?${HASHES[name] ?? ''}`);
      } catch (e) {
        console.warn(`Model ${name} did not load, using the code-made one`, e);
      }
    }),
  );
}
// { nodeName: geometry } for the instanced rigs
export function modelParts(name) {
  if (!loaded[name]) return null;
  const parts = {};
  loaded[name].scene.traverse((o) => {
    if (o.isMesh) parts[o.name] = o.geometry;
  });
  return parts;
}
export const modelScene = (name) => loaded[name]?.scene ?? null;
