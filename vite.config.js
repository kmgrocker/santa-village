import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { defineConfig } from 'vite';

// A short hash of each model goes into its address, so browsers can keep a model for good
// and still fetch it again after it changes.
const MODELS = new URL('public/assets/models/', import.meta.url);
const hashes = Object.fromEntries(
  readdirSync(MODELS)
    .filter((f) => f.endsWith('.glb'))
    .map((f) => [
      f.slice(0, -4),
      createHash('sha256')
        .update(readFileSync(new URL(f, MODELS)))
        .digest('hex')
        .slice(0, 12),
    ]),
);

export default defineConfig({
  base: './',
  server: { port: 5173, strictPort: false },
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
  define: { __MODEL_HASHES__: JSON.stringify(hashes) },
});
