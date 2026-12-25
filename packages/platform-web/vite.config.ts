import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../..');
const isItch = process.env.BUILD_TARGET === 'itch';

export default defineConfig({
  root: __dirname,
  // itch.io serves HTML5 games from nested CDN subpaths, so relative './' paths are mandatory
  base: isItch ? './' : '/',
  resolve: {
    alias: {
      '@my-game/core': path.join(repoRoot, 'packages/core/src/index.ts'),
      '@my-game/engine': path.join(repoRoot, 'packages/engine/src/index.ts'),
    },
  },
  define: {
    __ITCH_PLAYTEST__: isItch ? 'true' : 'false',
    ...(isItch ? { __HEX_ALLOW_ADS__: 'false' } : {}),
  },
  build: {
    outDir: isItch ? 'dist-itch' : 'dist',
    emptyOutDir: true,
    target: 'es2022',
    minify: 'esbuild',
  },
  server: {
    strictPort: true,
  },
});
