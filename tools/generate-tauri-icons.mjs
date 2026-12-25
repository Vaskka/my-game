#!/usr/bin/env node
/**
 * Deterministically generates all required Tauri v2 desktop bundle icons
 * (`32x32.png`, `128x128.png`, `128x128@2x.png`, `icon.png`, Windows `icon.ico`, macOS `icon.icns`)
 * from the procedural master icon (`docs/06_STORE_MARKETING/wechat_launch/icon_512x512.png`)
 * using Playwright Chromium RGBA Canvas resizing so all PNGs are guaranteed 8-bit RGBA (Color Type 6),
 * which Tauri's `tauri-build` / `ico` crate strictly requires.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const masterIconPath = path.join(repoRoot, 'docs/06_STORE_MARKETING/wechat_launch/icon_512x512.png');
const outDir = path.join(repoRoot, 'packages/platform-steam/src-tauri/icons');

function resolveChromiumExecutable() {
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
    return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  }
  try {
    const p = chromium.executablePath();
    if (p && fs.existsSync(p)) return undefined;
  } catch {}
  const cacheDirs = [
    path.join(os.homedir(), 'Library', 'Caches', 'ms-playwright'),
    path.join(os.homedir(), '.cache', 'ms-playwright'),
  ];
  for (const cacheDir of cacheDirs) {
    if (!fs.existsSync(cacheDir)) continue;
    for (const entry of fs.readdirSync(cacheDir).sort().reverse()) {
      for (const rel of [
        ['chrome-headless-shell-mac-arm64', 'chrome-headless-shell'],
        ['chrome-headless-shell-mac-x64', 'chrome-headless-shell'],
        ['chrome-mac-arm64', 'Google Chrome for Testing.app', 'Contents', 'MacOS', 'Google Chrome for Testing'],
      ]) {
        const hit = path.join(cacheDir, entry, ...rel);
        if (fs.existsSync(hit)) return hit;
      }
    }
  }
  const sys = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  return fs.existsSync(sys) ? sys : undefined;
}

/**
 * Converts top-down RGBA pixel array (width = sz, height = sz) into a Windows ICO
 * BITMAPINFOHEADER (40-byte) + bottom-up BGRA XOR bitmap + DWORD-aligned 1-bit AND mask.
 * Guaranteed 100% compatible with Microsoft Windows SDK `rc.exe` and Rust `ico`/`tauri-winres`.
 */
function buildDibFrame(sz, rgba) {
  const xorBytes = sz * sz * 4;
  const andRowBytes = Math.ceil(sz / 32) * 4;
  const andBytes = andRowBytes * sz;
  const buf = Buffer.alloc(40 + xorBytes + andBytes, 0);

  buf.writeUInt32LE(40, 0); // biSize
  buf.writeInt32LE(sz, 4); // biWidth
  buf.writeInt32LE(sz * 2, 8); // biHeight (doubled for XOR + AND mask)
  buf.writeUInt16LE(1, 12); // biPlanes
  buf.writeUInt16LE(32, 14); // biBitCount
  buf.writeUInt32LE(0, 16); // biCompression = BI_RGB
  buf.writeUInt32LE(xorBytes + andBytes, 20); // biSizeImage

  // Bottom-up BGRA pixels
  let dst = 40;
  for (let y = sz - 1; y >= 0; y -= 1) {
    for (let x = 0; x < sz; x += 1) {
      const src = (y * sz + x) * 4;
      const r = rgba[src];
      const g = rgba[src + 1];
      const b = rgba[src + 2];
      const a = rgba[src + 3];
      buf[dst] = b;
      buf[dst + 1] = g;
      buf[dst + 2] = r;
      buf[dst + 3] = a;
      if (a === 0) {
        const andByteIdx = 40 + xorBytes + (sz - 1 - y) * andRowBytes + (x >> 3);
        buf[andByteIdx] |= 0x80 >> (x & 7);
      }
      dst += 4;
    }
  }
  return buf;
}

/**
 * Builds a standards-compliant Windows .ico containing DIB frames for 16/32/48/64 and PNG for 256.
 */
function buildIcoBuffer(entries) {
  const count = entries.length;
  const headerSize = 6 + count * 16;
  let totalSize = headerSize;
  for (const e of entries) totalSize += e.data.length;

  const buf = Buffer.alloc(totalSize);
  buf.writeUInt16LE(0, 0); // Reserved
  buf.writeUInt16LE(1, 2); // Type 1 = ICO
  buf.writeUInt16LE(count, 4);

  let dataOffset = headerSize;
  for (let i = 0; i < count; i += 1) {
    const { size, data } = entries[i];
    const entryOffset = 6 + i * 16;
    buf.writeUInt8(size >= 256 ? 0 : size, entryOffset);
    buf.writeUInt8(size >= 256 ? 0 : size, entryOffset + 1);
    buf.writeUInt8(0, entryOffset + 2);
    buf.writeUInt8(0, entryOffset + 3);
    buf.writeUInt16LE(1, entryOffset + 4);
    buf.writeUInt16LE(32, entryOffset + 6);
    buf.writeUInt32LE(data.length, entryOffset + 8);
    buf.writeUInt32LE(dataOffset, entryOffset + 12);
    data.copy(buf, dataOffset);
    dataOffset += data.length;
  }
  return buf;
}

/**
 * Builds a standards-compliant Apple .icns container with PNG chunks (icp5 32, icp6 64, ic07 128, ic08 256, ic09 512).
 */
function buildIcnsBuffer(chunks) {
  let totalSize = 8;
  for (const c of chunks) totalSize += 8 + c.png.length;

  const buf = Buffer.alloc(totalSize);
  buf.write('icns', 0, 4, 'ascii');
  buf.writeUInt32BE(totalSize, 4);

  let offset = 8;
  for (const c of chunks) {
    buf.write(c.ostype, offset, 4, 'ascii');
    buf.writeUInt32BE(8 + c.png.length, offset + 4);
    c.png.copy(buf, offset + 8);
    offset += 8 + c.png.length;
  }
  return buf;
}

if (!fs.existsSync(masterIconPath)) {
  throw new Error(`Master procedural icon missing at ${masterIconPath}`);
}

fs.mkdirSync(outDir, { recursive: true });
const masterBase64 = fs.readFileSync(masterIconPath).toString('base64');
const executablePath = resolveChromiumExecutable();
const browser = await chromium.launch({
  headless: true,
  ...(executablePath ? { executablePath } : {}),
});

try {
  const page = await browser.newPage();
  const sizes = [16, 32, 48, 64, 128, 256, 512];
  const pngBySize = new Map();
  const rgbaBySize = new Map();

  const rendered = await page.evaluate(
    async ({ b64, targetSizes }) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
      });
      const out = {};
      for (const sz of targetSizes) {
        const c = document.createElement('canvas');
        c.width = sz;
        c.height = sz;
        const ctx = c.getContext('2d');
        ctx.clearRect(0, 0, sz, sz);
        const r = Math.round(sz * 0.18);
        ctx.beginPath();
        ctx.moveTo(r, 0);
        ctx.arcTo(sz, 0, sz, sz, r);
        ctx.arcTo(sz, sz, 0, sz, r);
        ctx.arcTo(0, sz, 0, 0, r);
        ctx.arcTo(0, 0, sz, 0, r);
        ctx.closePath();
        ctx.clip();
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, sz, sz);
        const rawBytes = ctx.getImageData(0, 0, sz, sz).data;
        let bin = '';
        for (let i = 0; i < rawBytes.length; i += 1) {
          bin += String.fromCharCode(rawBytes[i]);
        }
        out[sz] = {
          dataUrl: c.toDataURL('image/png'),
          rgbaBase64: btoa(bin),
        };
      }
      return out;
    },
    { b64: masterBase64, targetSizes: sizes },
  );

  for (const sz of sizes) {
    const raw = rendered[sz].dataUrl.replace(/^data:image\/png;base64,/, '');
    const buf = Buffer.from(raw, 'base64');
    const colorType = buf.readUInt8(25);
    if (colorType !== 6) {
      throw new Error(`Expected RGBA PNG (colorType 6) for ${sz}x${sz}, got ${colorType}`);
    }
    pngBySize.set(sz, buf);
    rgbaBySize.set(sz, Buffer.from(rendered[sz].rgbaBase64, 'base64'));
  }

  fs.writeFileSync(path.join(outDir, '32x32.png'), pngBySize.get(32));
  fs.writeFileSync(path.join(outDir, '128x128.png'), pngBySize.get(128));
  fs.writeFileSync(path.join(outDir, '128x128@2x.png'), pngBySize.get(256));
  fs.writeFileSync(path.join(outDir, 'icon.png'), pngBySize.get(512));

  const icoBuf = buildIcoBuffer([
    { size: 16, data: buildDibFrame(16, rgbaBySize.get(16)) },
    { size: 32, data: buildDibFrame(32, rgbaBySize.get(32)) },
    { size: 48, data: buildDibFrame(48, rgbaBySize.get(48)) },
    { size: 64, data: buildDibFrame(64, rgbaBySize.get(64)) },
    { size: 256, data: pngBySize.get(256) },
  ]);
  fs.writeFileSync(path.join(outDir, 'icon.ico'), icoBuf);

  const icnsBuf = buildIcnsBuffer([
    { ostype: 'icp5', png: pngBySize.get(32) },
    { ostype: 'icp6', png: pngBySize.get(64) },
    { ostype: 'ic07', png: pngBySize.get(128) },
    { ostype: 'ic08', png: pngBySize.get(256) },
    { ostype: 'ic09', png: pngBySize.get(512) },
  ]);
  fs.writeFileSync(path.join(outDir, 'icon.icns'), icnsBuf);

  console.log(
    `[tauri-icons] PASS — generated RGBA icons in packages/platform-steam/src-tauri/icons/ ` +
      `(32x32, 128x128, 128x128@2x, icon.png, icon.ico ${(icoBuf.length / 1024).toFixed(1)} kB, icon.icns ${(icnsBuf.length / 1024).toFixed(1)} kB).`,
  );
} finally {
  await browser.close();
}
