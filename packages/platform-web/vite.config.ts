import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(currentDir, '../..');

export default defineConfig({
  root: currentDir,
  base: './',
  resolve: {
    alias: {
      '@my-game/core': path.resolve(rootDir, 'packages/core/src/index.ts'),
      '@my-game/engine': path.resolve(rootDir, 'packages/engine/src/index.ts'),
    },
  },
  build: {
    outDir: path.resolve(currentDir, 'dist'),
    emptyOutDir: true,
    sourcemap: false,
    target: 'es2022',
  },
});
