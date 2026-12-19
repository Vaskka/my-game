import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../..');

const edition = process.env.STEAM_EDITION === 'steam_demo' ? 'steam_demo' : 'steam_premium';
// Placeholder Steam AppID (replace with assigned Steamworks AppIDs after Steam Direct setup)
const steamAppId =
  edition === 'steam_demo'
    ? (process.env.STEAM_DEMO_APP_ID ?? '480')
    : (process.env.STEAM_FULL_APP_ID ?? '480');

export default defineConfig({
  root: __dirname,
  base: './',
  resolve: {
    alias: {
      '@my-game/core': path.join(repoRoot, 'packages/core/src/index.ts'),
      '@my-game/engine': path.join(repoRoot, 'packages/engine/src/index.ts'),
    },
  },
  define: {
    __STEAM_EDITION__: JSON.stringify(edition),
    __STEAM_APP_ID__: JSON.stringify(steamAppId),
    // Compile-time dead-code elimination: physically strips 100% of ad code/strings from Steam builds
    __HEX_ALLOW_ADS__: 'false',
  },
  build: {
    outDir: edition === 'steam_demo' ? 'dist-demo' : 'dist-full',
    emptyOutDir: true,
    target: 'es2022',
    minify: 'esbuild',
  },
  server: {
    strictPort: true,
  },
});
