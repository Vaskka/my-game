import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgDir = path.resolve(__dirname, '..');
const distItchDir = path.join(pkgDir, 'dist-itch');
const zipPath = path.join(pkgDir, 'dist-itch-upload.zip');

function listFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listFiles(full));
    else out.push(full);
  }
  return out;
}

// 1. Build clean itch.io bundle with relative './' asset paths and zero ad branches
execFileSync('npx', ['vite', 'build'], {
  cwd: pkgDir,
  stdio: 'inherit',
  env: { ...process.env, BUILD_TARGET: 'itch' },
});

// 2. Verify index.html uses relative './' paths (critical for itch.io CDN iframes)
const htmlPath = path.join(distItchDir, 'index.html');
const html = fs.readFileSync(htmlPath, 'utf8');
if (/src="\/assets\//.test(html) || /href="\/assets\//.test(html)) {
  throw new Error('[build:itch] FAIL — index.html contains root-relative /assets/ paths; itch.io requires ./assets/.');
}
if (!html.includes('./assets/')) {
  throw new Error('[build:itch] FAIL — index.html missing expected ./assets/ bundle reference.');
}

// 3. Verify zero ad strings / WeChat SDK tokens in public itch.io playtest bundle
const FORBIDDEN = [
  'createRewardedVideoAd',
  'adunit-',
  '看广告',
  '激励视频',
  'wechat_iaa',
];
const files = listFiles(distItchDir);
let totalBytes = 0;
for (const file of files) {
  totalBytes += fs.statSync(file).size;
  if (!/\.(js|html|css)$/.test(file)) continue;
  const content = fs.readFileSync(file, 'utf8');
  for (const token of FORBIDDEN) {
    if (content.includes(token)) {
      throw new Error(`[build:itch] FAIL — forbidden ad token "${token}" found in ${path.relative(distItchDir, file)}`);
    }
  }
}

// 4. Pack ready-to-upload zip for itch.io (index.html at archive root!)
if (fs.existsSync(zipPath)) {
  fs.unlinkSync(zipPath);
}
execFileSync('zip', ['-r', '-q', zipPath, '.'], { cwd: distItchDir });
const zipBytes = fs.statSync(zipPath).size;

console.log(
  `[build:itch] PASS — dist-itch (${files.length} files, ${(totalBytes / 1024).toFixed(2)} kB) + dist-itch-upload.zip (${(zipBytes / 1024).toFixed(2)} kB), relative ./assets/ verified, 0 ad tokens.`,
);
