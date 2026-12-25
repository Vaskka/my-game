#!/usr/bin/env node
/**
 * Cross-platform (Windows cmd/pwsh, macOS, Linux) Vite frontend builder for Steam Full & Demo.
 * Eliminates POSIX-only inline `STEAM_EDITION=... vite build` syntax so Windows CI works natively.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(__dirname, '..');
const arg = (process.argv[2] || 'full').toLowerCase();
const isDemo = arg === 'demo' || arg === 'steam_demo';

process.env.STEAM_EDITION = isDemo ? 'steam_demo' : 'steam_premium';

await build({
  configFile: path.join(pkgRoot, 'vite.config.ts'),
});
