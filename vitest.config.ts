import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@my-game/core': path.resolve(rootDir, 'packages/core/src/index.ts'),
      '@my-game/engine': path.resolve(rootDir, 'packages/engine/src/index.ts'),
      '@my-game/sim': path.resolve(rootDir, 'packages/sim/src/index.ts'),
    },
  },
  test: {
    include: ['packages/**/tests/**/*.test.ts'],
    exclude: ['**/node_modules/**', '**/dist/**', '**/e2e/**'],
    environment: 'node',
  },
});
