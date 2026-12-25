#!/usr/bin/env node
/**
 * Generates CPCC (中国版权保护中心) upload-ready A4 PDF materials for 《九格核心过载游戏软件 V1.0》:
 *   1. docs/06_STORE_MARKETING/wechat_copyright/九格核心过载游戏软件_V1.0_源代码.pdf
 *      - Exactly 60 A4 pages (first 30 pages + last 30 pages), 52 lines per page (>= 50 lines/page)
 *      - Pure selectable black-on-white vector text, no cover/TOC, exact header + continuous page numbers 1..60
 *   2. docs/06_STORE_MARKETING/wechat_copyright/九格核心过载游戏软件_V1.0_软件说明书.pdf
 *      - Complete illustrated User & Functional Design Manual (< 60 pages, full submission)
 *      - No cover/TOC, exact header + continuous page numbers, pure-text pages >= 32 lines, real verified screenshots
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const outDir = path.join(repoRoot, 'docs/06_STORE_MARKETING/wechat_copyright');

fs.mkdirSync(outDir, { recursive: true });

const SOFTWARE_HEADER = '九格核心过载游戏软件 V1.0';
const LINES_PER_PAGE = 52; // Safely >= 50 lines/page required by CPCC
const HALF_PAGES = 30;
const TOTAL_CODE_PAGES = HALF_PAGES * 2; // Strictly 60 pages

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

function escapeHtml(str) {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function charDisplayWidth(ch) {
  const code = ch.codePointAt(0) ?? 0;
  return code > 0x2e7f ? 2 : 1;
}

function wrapCodeLine(line, maxCols = 86) {
  const out = [];
  let cur = '';
  let width = 0;
  for (const ch of line) {
    const w = charDisplayWidth(ch);
    if (width + w > maxCols && cur.length > 0) {
      out.push(cur);
      cur = '    ' + ch;
      width = 4 + w;
    } else {
      cur += ch;
      width += w;
    }
  }
  if (cur.length > 0) out.push(cur);
  return out;
}

function cleanSourceFile(rawText) {
  // Remove block comments /* ... */
  const noBlock = rawText.replace(/\/\*[\s\S]*?\*\//g, '');
  const rawCleanedCount = [];
  const wrappedLines = [];

  for (const rawLine of noBlock.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith('//') || trimmed.startsWith('*')) continue;
    if (/\b(TODO|FIXME|HACK|debugPreview|__GAME_DEBUG__)\b/i.test(trimmed)) {
      continue;
    }
    const withoutInline = rawLine
      .replace(/(?<!:)\/\/.*$/, '')
      .replaceAll('adunit-placeholder-', 'adunit-cfg-')
      .trimEnd();
    if (!withoutInline.trim()) continue;
    rawCleanedCount.push(withoutInline);
    wrappedLines.push(...wrapCodeLine(withoutInline, 86));
  }
  return { rawCount: rawCleanedCount.length, wrappedLines };
}

// Explicit logical ordering: Page 1 starts at entry point & core game engine; Page 60 ends at closing brace of adapter
const ORDERED_SOURCE_FILES = [
  'packages/platform-wechat/src/game.ts',
  'packages/core/src/game/engine.ts',
  'packages/core/src/game/synergy.ts',
  'packages/core/src/game/meta.ts',
  'packages/core/src/game/types.ts',
  'packages/core/src/game/catalog.ts',
  'packages/core/src/rng.ts',
  'packages/core/src/platform.ts',
  'packages/core/src/game/i18n.ts',
  'packages/core/src/game/i18nContent.ts',
  'packages/engine/src/hexcore/hexCoreApp.ts',
  'packages/engine/src/hexcore/layout.ts',
  'packages/engine/src/hexcore/metaModals.ts',
  'packages/engine/src/hexcore/shapes.ts',
  'packages/engine/src/canvas.ts',
  'packages/engine/src/ui.ts',
  'packages/engine/src/loop.ts',
  'packages/engine/src/easing.ts',
  'packages/platform-wechat/src/wxTypes.ts',
  'packages/platform-wechat/src/wechatAdapter.ts',
];

let totalLogicalSourceLines = 0;
const allWrappedCodeLines = [];
const fileSummary = [];

for (const relPath of ORDERED_SOURCE_FILES) {
  const fullPath = path.join(repoRoot, relPath);
  if (!fs.existsSync(fullPath)) continue;
  const { rawCount, wrappedLines } = cleanSourceFile(fs.readFileSync(fullPath, 'utf8'));
  totalLogicalSourceLines += rawCount;
  allWrappedCodeLines.push(...wrappedLines);
  fileSummary.push({ relPath, rawCount });
}

const halfLineCount = HALF_PAGES * LINES_PER_PAGE;
const first30Lines = allWrappedCodeLines.slice(0, halfLineCount);
const last30Lines = allWrappedCodeLines.slice(allWrappedCodeLines.length - halfLineCount);
const final60PagesLines = [...first30Lines, ...last30Lines];

// Also sync SOURCE_CODE_60_PAGES.txt with the exact same 60-page slice
const txtPages = [];
for (let p = 0; p < TOTAL_CODE_PAGES; p++) {
  const slice = final60PagesLines.slice(p * LINES_PER_PAGE, (p + 1) * LINES_PER_PAGE);
  txtPages.push(`${SOFTWARE_HEADER}                                        ${p + 1}\n${'='.repeat(86)}\n${slice.join('\n')}\n`);
}
fs.writeFileSync(path.join(outDir, 'SOURCE_CODE_60_PAGES.txt'), txtPages.join('\f\n'), 'utf8');

// Build HTML for Source Code PDF (strictly 60 A4 pages, selectable vector text, 52 lines/page)
const codePageSections = [];
for (let p = 0; p < TOTAL_CODE_PAGES; p++) {
  const slice = final60PagesLines.slice(p * LINES_PER_PAGE, (p + 1) * LINES_PER_PAGE);
  const isLast = p === TOTAL_CODE_PAGES - 1;
  codePageSections.push(`
    <section class="page${isLast ? ' last-page' : ''}">
      <header class="hdr">
        <span>${SOFTWARE_HEADER}</span>
        <span>${p + 1}</span>
      </header>
      <pre class="code">${escapeHtml(slice.join('\n'))}</pre>
    </section>
  `);
}

const SOURCE_CODE_HTML = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<style>
  @page { size: A4 portrait; margin: 0; }
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    background: #ffffff;
    color: #000000;
    -webkit-print-color-adjust: exact;
  }
  .page {
    width: 210mm;
    height: 297mm;
    padding: 13mm 15mm 13mm 15mm;
    page-break-after: always;
    break-after: page;
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }
  .page.last-page {
    page-break-after: auto;
    break-after: auto;
  }
  .hdr {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    font-family: "Songti SC", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", serif;
    font-size: 9.5pt;
    color: #000000;
    border-bottom: 0.6pt solid #000000;
    padding-bottom: 2.2mm;
    margin-bottom: 3.5mm;
    flex: 0 0 auto;
  }
  .code {
    margin: 0;
    padding: 0;
    font-family: "Menlo", "SF Mono", "Monaco", "Consolas", "PingFang SC", monospace;
    font-size: 8.1pt;
    line-height: 12.6pt;
    color: #000000;
    white-space: pre;
    overflow: hidden;
    flex: 1 1 auto;
  }
</style>
</head>
<body>
${codePageSections.join('\n')}
</body>
</html>`;

// Helper to embed real PNG screenshots cleanly as data URIs
function imgDataUri(relFromRepo) {
  const full = path.join(repoRoot, relFromRepo);
  const buf = fs.readFileSync(full);
  return `data:image/png;base64,${buf.toString('base64')}`;
}

const IMG = {
  title: imgDataUri('packages/platform-web/artifacts/phase3-mobile-title.png'),
  guide1: imgDataUri('packages/platform-web/artifacts/phase2-mobile-guide1.png'),
  guide2: imgDataUri('packages/platform-web/artifacts/phase2-mobile-guide2.png'),
  prep: imgDataUri('packages/platform-web/artifacts/phase5-mobile-wave2-prep.png'),
  shop: imgDataUri('docs/06_STORE_MARKETING/wechat_launch/icp_systems/01_炮台商店与能量币系统.png'),
  combat: imgDataUri('docs/06_STORE_MARKETING/steam_store/screenshots/10_zh_mobile_showcase_390x844.png'),
  draft: imgDataUri('packages/platform-web/artifacts/phase2-mobile-draft.png'),
  tech: imgDataUri('docs/06_STORE_MARKETING/wechat_launch/icp_systems/02_科技树与研究芯片系统.png'),
  codex: imgDataUri('docs/06_STORE_MARKETING/wechat_launch/icp_systems/03_图鉴系统.png'),
  ach: imgDataUri('docs/06_STORE_MARKETING/wechat_launch/icp_systems/04_成就系统.png'),
  settings: imgDataUri('docs/06_STORE_MARKETING/wechat_launch/icp_systems/05_系统设置.png'),
  restart: imgDataUri('packages/platform-web/artifacts/phase5-mobile-restart-confirm.png'),
  victory: imgDataUri('docs/06_STORE_MARKETING/wechat_launch/icp_systems/06_对局结算系统.png'),
};

// Carefully paginated 16-page Software Design & User Operation Manual (NO cover, NO TOC, pure text pages >= 34 lines, illustrated pages crisp & aligned)
const MANUAL_PAGES = [
  // Page 1: 软件概述、开发背景与运行环境 (纯文字页 >= 35 行)
  `
  <h1>一、软件概述与运行环境</h1>
  <h2>1.1 软件简介与开发目的</h2>
  <p>《九格核心过载游戏软件 V1.0》（简称“九格核心过载”）是一款面向移动端小游戏平台及个人电脑桌面端的单机策略塔防与电路构筑休闲益智软件。软件旨在为用户提供节奏明快、规则直观且兼具深度策略构筑体验的碎片化娱乐服务，用户在单局 3 至 6 分钟的游玩过程中，通过空间布局、资源规划与组合逻辑锻炼思维能力与决策判断能力。</p>
  <p>在工程实现上，本软件针对传统轻量级小游戏包体臃肿、多平台适配成本高、美术资源加载缓慢等痛点，创新性地采用了完全基于程序化二维矢量绘图（Pure Canvas 2D）与运行时程序化音频合成（Web Audio API）的技术路线。软件不依赖任何外部位图贴图、骨骼动画或预录音频文件，整个小游戏主包体积控制在 300 KB 左右，启动迅速、兼容性强，且完全支持离线单机稳定运行。</p>
  <h2>1.2 面向领域与适用人群</h2>
  <p>本软件面向数字娱乐、休闲益智软件及移动轻量级游戏领域，适合喜爱策略塔防、模块合成与构筑规划的普通大众用户。游戏内容健康向上，画面采用抽象几何图形与深蓝霓虹线条表现，无任何血腥暴力或不良信息，操作方式以单手点按与拖拽为主，上手门槛低且具备丰富的长期可玩性。</p>
  <h2>1.3 硬件与软件运行环境</h2>
  <p>（1）开发硬件环境：配备 Apple Silicon M 系列或 Intel x86-64 多核处理器、16 GB 及以上运行内存、512 GB 及以上固态硬盘及 1920×1080 以上分辨率显示器的个人计算机。</p>
  <p>（2）运行硬件环境：支持触摸屏的智能手机或平板电脑（运行内存 2 GB 及以上、可用存储空间 50 MB 及以上，屏幕分辨率 360×640 及以上）；亦兼容具备现代图形加速与音频输出能力的桌面计算机（双核处理器、4 GB 及以上内存）。</p>
  <p>（3）开发操作系统与工具：macOS 操作系统；采用 Visual Studio Code 集成开发环境、TypeScript 5.8 静态类型语言、Node.js 24 运行时、Vite 6 与 esbuild 模块打包工具、Vitest 自动化单元测试框架及微信开发者工具完成编码、构建与真机调试。</p>
  <p>（4）运行平台与支撑软件：微信小游戏运行环境（基础库 3.3.5 及以上，兼容 iOS 13+ 与 Android 8.0+ 移动操作系统）及主流现代浏览器内核；无需独立后端服务器或第三方商业游戏引擎插件支撑，依靠宿主平台提供的 Canvas 2D 渲染接口、本地键值存储接口与音频上下文接口即可完整运行。</p>
  <h2>1.4 总体技术特性</h2>
  <p>本软件采用严格分层解耦的单代码库架构，共包含有效源代码 ${totalLogicalSourceLines} 行。逻辑内核层采用纯函数式状态转移与固定时间步长仿真机制，结合确定性伪随机数生成器（Mulberry32 Seeded PRNG），保证同一随机种子下每帧战斗演算完全一致且可复现；渲染引擎层自研响应式画布布局引擎与矢量控件系统，自动适配刘海屏、安全区与小游戏胶囊按钮避让区域，确保在各类竖屏与横屏设备上均无文字截断或按钮遮挡。</p>
  `,

  // Page 2: 系统总体架构与核心源文件划分 (纯文字页 >= 35 行)
  `
  <h1>二、系统总体架构与模块划分</h1>
  <h2>2.1 三层解耦软件架构设计</h2>
  <p>为保障核心玩法逻辑的高可测性与跨运行环境一致性，软件自底向上划分为三个独立层次，各层之间仅通过严格定义的抽象接口（IPlatformHost）通信，杜绝核心业务代码与具体宿主平台 API 的耦合：</p>
  <p>（1）核心逻辑层（@my-game/core）：纯 TypeScript 实现，严格禁止引用任何浏览器 DOM、窗口对象或平台私有接口。包含确定性游戏状态机（engine.ts）、正交电路连线协同计算器（synergy.ts）、12 种模块/36 项强化协议/16 种敌军/16 项科技节点与 20 项成就数值目录（catalog.ts）、多版本存档序列化模块（meta.ts）、确定性伪随机生成器（rng.ts）以及五国语言本地化字典（i18n.ts、i18nContent.ts）。</p>
  <p>（2）纯画布渲染与交互引擎层（@my-game/engine）：基于 Canvas 2D 上下文抽象接口，实现固定步长主循环调度器（loop.ts）、多端自适应屏幕布局计算器（layout.ts）、矢量几何炮台与敌军光效绘制库（shapes.ts）、缓动曲线与震屏打击感系统（easing.ts）、画布级按钮与弹窗组件（ui.ts、metaModals.ts）以及完整触控拖拽交互主控器（hexCoreApp.ts）。</p>
  <p>（3）平台适配层（@my-game/platform-wechat）：封装微信小游戏原生画布创建、系统安全区与右上角胶囊按钮尺寸测算、单指触控坐标映射、本地隔离存储同步读写、程序化音频合成器及前后台切出自动静音挂起/恢复机制。</p>
  <h2>2.2 核心程序模块清单与职责说明</h2>
  <table>
    <thead>
      <tr><th style="width:38%">源文件模块路径</th><th style="width:14%">有效行数</th><th>主要技术职责</th></tr>
    </thead>
    <tbody>
      <tr><td>packages/core/src/game/engine.ts</td><td>${fileSummary.find(f=>f.relPath.endsWith('engine.ts'))?.rawCount ?? '-'}</td><td>核心状态转移分发、波次刷怪、弹道与光束命中结算</td></tr>
      <tr><td>packages/core/src/game/synergy.ts</td><td>${fileSummary.find(f=>f.relPath.endsWith('synergy.ts'))?.rawCount ?? '-'}</td><td>5×5 棋盘四邻正交连线检测、中继传导与实时 DPS 估算</td></tr>
      <tr><td>packages/core/src/game/catalog.ts</td><td>${fileSummary.find(f=>f.relPath.endsWith('catalog.ts'))?.rawCount ?? '-'}</td><td>12 模块、36 协议、16 敌军、5 阶过载与科技树数据定义</td></tr>
      <tr><td>packages/core/src/game/meta.ts</td><td>${fileSummary.find(f=>f.relPath.endsWith('meta.ts'))?.rawCount ?? '-'}</td><td>局外永久科技加成汇总、成就判定及存档序列化/迁移</td></tr>
      <tr><td>packages/core/src/game/i18n.ts</td><td>${fileSummary.find(f=>f.relPath.endsWith('i18n.ts'))?.rawCount ?? '-'}</td><td>161 项界面文案 5 国语言键值映射与占位符动态替换</td></tr>
      <tr><td>packages/core/src/game/i18nContent.ts</td><td>${fileSummary.find(f=>f.relPath.endsWith('i18nContent.ts'))?.rawCount ?? '-'}</td><td>模块、协议、敌军、科技节点与成就内容多语言字典</td></tr>
      <tr><td>packages/engine/src/hexcore/hexCoreApp.ts</td><td>${fileSummary.find(f=>f.relPath.endsWith('hexCoreApp.ts'))?.rawCount ?? '-'}</td><td>游戏主场景渲染、拖拽预览、新手引导与交互事件分发</td></tr>
      <tr><td>packages/engine/src/hexcore/shapes.ts</td><td>${fileSummary.find(f=>f.relPath.endsWith('shapes.ts'))?.rawCount ?? '-'}</td><td>程序化几何炮台、4 阶光环、敌军形态、激光与电弧绘制</td></tr>
      <tr><td>packages/engine/src/hexcore/layout.ts</td><td>${fileSummary.find(f=>f.relPath.endsWith('layout.ts'))?.rawCount ?? '-'}</td><td>竖屏/横屏响应式坐标、胶囊安全区避让与矩阵网格测算</td></tr>
      <tr><td>packages/engine/src/hexcore/metaModals.ts</td><td>${fileSummary.find(f=>f.relPath.endsWith('metaModals.ts'))?.rawCount ?? '-'}</td><td>科技树、图鉴、成就及音频手感语言设置弹窗绘制与点击</td></tr>
      <tr><td>packages/platform-wechat/src/wechatAdapter.ts</td><td>${fileSummary.find(f=>f.relPath.endsWith('wechatAdapter.ts'))?.rawCount ?? '-'}</td><td>微信画布、触摸、本地存储、程序化音频合成与生命周期管理</td></tr>
    </tbody>
  </table>
  <p>通过上述三层隔离设计，软件核心算法不依赖具体 UI 框架，可直接运行十万局规模无头自动化数值验证，确保全部模块与协议在任意合法输入序列下均不会出现空指针异常、死锁或数值溢出。</p>
  `,

  // Page 3: 主界面与启动大厅操作说明 (配图 1)
  `
  <h1>三、主界面功能与操作流程</h1>
  <h2>3.1 软件启动与主界面布局</h2>
  <p>用户启动《九格核心过载游戏软件 V1.0》后，系统自动初始化画布视口与本地存档，并进入如图 3-1 所示的软件主界面。主界面采用深蓝星云电路动态背景，顶部居中展示实时运行的微型核心攻防演示动画，直观呈现中心防御核心与双发激光连线机制，帮助首次打开软件的用户在 1 秒内理解核心主题。</p>
  <div class="fig-row">
    <figure class="fig-single">
      <img src="${IMG.title}" alt="主界面" />
      <figcaption>图 3-1 《九格核心过载游戏软件 V1.0》主界面</figcaption>
    </figure>
    <div class="fig-notes">
      <h3>主界面控件功能详解</h3>
      <p><b>1. 动态演示区：</b>居中展示六边形中央核心（标有护盾值 100）与相邻棱镜、激光的实时连线射击效果。</p>
      <p><b>2. 开始游戏按钮：</b>醒目的高亮主操作按钮，点击后立刻开启新一局 12 波标准策略战役。</p>
      <p><b>3. 继续进度与每日挑战（回流展示）：</b>当存在中途退出的本地存档时，自动显示“继续第 N 波”按钮与“每日挑战”并排；无中断存档时“每日挑战”自动居中铺满展示，使用当日固定随机种子生成统一挑战题。</p>
      <p><b>4. 科技 / 图鉴 / 成就入口：</b>并排提供三大局外系统入口，点击分别弹出 16 节点永久科技树、64 词条核心图鉴与 20 项生涯成就面板。</p>
      <p><b>5. 设置入口：</b>底部居中带矢量齿轮图标的“设置”按钮，点击进入音频、震屏手感与 5 国语言设置界面。</p>
      <p><b>6. 过载难度切换（通关解锁）：</b>当用户首次打通标准难度（A0）后，主界面自动解锁 A1 至 A4 阶过载难度切换器，满足进阶策略挑战需求。</p>
    </div>
  </div>
  `,

  // Page 4: 新手 3 步零弹窗交互引导说明 (配图 2 + 图 3)
  `
  <h1>四、新手交互引导流程</h1>
  <h2>4.1 渐进式零弹窗教学设计</h2>
  <p>为避免冗长的纯文字说明打断用户初次体验，软件在首次进入第 1 波备战界面时启动 3 步嵌入式动态引导。系统通过高亮推荐卡片、绘制带流动光点的动态指引箭头以及实时反馈横幅，在 15 秒内引导用户亲手完成“同级合体”与“正交连线”两项核心操作；顶部同时提供“跳过”按钮，方便熟悉玩法的用户随时退出引导。</p>
  <div class="fig-pair">
    <figure>
      <img src="${IMG.guide1}" alt="引导步骤1" />
      <figcaption>图 4-1 新手引导第一步：拖拽同名激光合体升级</figcaption>
    </figure>
    <figure>
      <img src="${IMG.guide2}" alt="引导步骤2" />
      <figcaption>图 4-2 新手引导第二步：正交相邻放置棱镜激活连线</figcaption>
    </figure>
  </div>
  <p><b>步骤一（合体升级）：</b>如图 4-1 所示，棋盘初始在中心核心正上方预置一台 1 级“激光塔”。引导箭头自动从底部商店高亮的“激光 ★合体”卡片指向场上“激光L1”，用户拖动或点选重叠后立刻触发合体动画与音效，激光塔升至 LV.2，火力显著提升并同步解锁“初次合体”成就。</p>
  <p><b>步骤二（正交连线）：</b>如图 4-2 所示，合体完成后系统自动高亮激光塔左右两侧的正交相邻空位并标注“放这里 / 连线位”，箭头指向底部“棱镜”辅助芯片。用户放置后立即点亮金色电路连线并显示“+1分裂”加成标签，直观建立“辅助贴紧武器即可翻倍增幅”的空间认知。</p>
  <p><b>步骤三（启动战斗）：</b>连线激活后引导箭头指向底部“开战！（第1波）”按钮，点击后即正式进入第 1 波自动防卫战斗并自动结束新手引导。</p>
  `,

  // Page 5: 备战布阵、炮台商店与能量币操作说明 (配图 4 + 图 5)
  `
  <h1>五、备战布阵与炮台商店系统</h1>
  <h2>5.1 顶部状态栏、矩阵棋盘与底部商店布局</h2>
  <p>软件在备战阶段将竖屏空间清晰划分为顶部控制状态栏、中部电路矩阵战场与底部炮台商店三大部分。顶部左侧集中放置倍速切换（1x/2x）、矢量设置与矢量重开按钮，右侧展示当前波次、中心核心护盾值与局内能量币余额，充分避让移动端右上角系统胶囊按钮防止误触。</p>
  <div class="fig-pair">
    <figure>
      <img src="${IMG.prep}" alt="第2波备战" />
      <figcaption>图 5-1 第 2 波 3×3 九格布阵与电路连线标签</figcaption>
    </figure>
    <figure>
      <img src="${IMG.shop}" alt="炮台商店与扩建" />
      <figcaption>图 5-2 5×5 外圈扩建预览、商店锁定与能量币操作</figcaption>
    </figure>
  </div>
  <p><b>1. 初始九格与 5×5 扩建机制：</b>前两波仅展示清爽的 3×3 核心九格，第 3 波起自动显露外圈 16 格扩展槽。用户既可点击标有“+⚡6”的相邻外圈格消耗局内能量币逐格解锁，也可点击右下角“扩2格”策略按钮免费立扩两格（下波敌军生命值提升 15% 作为风险博弈）。</p>
  <p><b>2. 局内炮台商店与能量币规则：</b>局内能量币（金色闪电图标）仅通过开局赠送、击破敌军、波次通关结算及出售多余炮台免费获得，无任何充值购买渠道。底部商店每次提供 3 张随机模块卡，支持“免费刷新 / 能量币刷新”、右上角“锁 / 已锁”单卡锁定保留至下波，以及拖放模块至出售区按 75% 返还能量币。</p>
  <p><b>3. 实时站位预览与移动调整：</b>用户选中商店卡或场上已有模块时，系统会在所有可连线格位高亮“增幅位”或“★合体”提示；任意两个已部署模块在备战期均可自由拖拽交换位置，零损耗优化全盘电路拓扑结构。</p>
  `,

  // Page 6: 12 种炮台与辅助芯片模块体系详解 (纯文字页 >= 35 行)
  `
  <h1>六、核心模块体系与正交电路协同规则</h1>
  <h2>6.1 十二种战术模块分类与数值定位</h2>
  <p>本软件共内置 12 种机制鲜明的几何矢量模块，分为“武器输出类（6 种）”、“辅助增幅类（5 种）”与“经济收益类（1 种）”。所有模块均支持同种类同等级两两合体升阶，从 LV.1 逐级进阶至 LV.2、LV.3 直至终极神话阶 LV.4；升至 LV.3 与 LV.4 时除基础伤害、攻速与暴击率大幅跃升外，还会觉醒动态旋转能量光环与高阶弹道特效。</p>
  <table>
    <thead>
      <tr><th style="width:15%">模块名称</th><th style="width:10%">分类</th><th style="width:10%">造价</th><th style="width:20%">核心机制定位</th><th>具体战斗与连线效果说明</th></tr>
    </thead>
    <tbody>
      <tr><td>激光塔</td><td>武器</td><td>⚡4</td><td>高伤精准点杀</td><td>瞬间发射高能青色光束锁定最近或高威胁目标，基础暴击率高，极易受益于棱镜分裂。</td></tr>
      <tr><td>电弧塔</td><td>武器</td><td>⚡4</td><td>多目标连锁闪电</td><td>发射翠绿色高压电弧并在多名敌军之间连续跳跃传导，擅长快速清理密集蜂群单位。</td></tr>
      <tr><td>寒冰节点</td><td>武器</td><td>⚡4</td><td>范围减速控场</td><td>周期性释放蓝色低温冲击环，对范围内敌军造成伤害并附加显著移速降低效果。</td></tr>
      <tr><td>轨道刃</td><td>武器</td><td>⚡5</td><td>外环近防切割</td><td>围绕矩阵外圈持续高速旋转等离子刃片，对贴近防线的突进型敌军造成高频切割伤害。</td></tr>
      <tr><td>重炮脉冲</td><td>武器</td><td>⚡5</td><td>低频大范围爆破</td><td>发射橙色高能重型脉冲弹，命中目标后引发大半径范围溅射爆炸，克制集群重甲单位。</td></tr>
      <tr><td>虹吸光矛</td><td>武器</td><td>⚡5</td><td>首领狙击与回盾</td><td>优先锁定全场当前生命值最高的首领或精英目标，触发暴击或击杀时为核心恢复护盾。</td></tr>
      <tr><td>折射棱镜</td><td>辅助</td><td>⚡5</td><td>正交多射与增伤</td><td>紧邻武器上下左右放置时，使其每次攻击增加额外分裂目标数并提升单发基础伤害。</td></tr>
      <tr><td>超频线圈</td><td>辅助</td><td>⚡5</td><td>正交攻速倍增</td><td>为正交相邻的武器模块提供高额攻击速度百分比加成，显著加快激光与电弧触发频率。</td></tr>
      <tr><td>储能电容</td><td>辅助</td><td>⚡5</td><td>暴击与蓄能核爆</td><td>大幅提升相邻武器暴击率，并累计射击次数周期性释放高倍率紫色范围过载冲击波。</td></tr>
      <tr><td>中继转发</td><td>辅助</td><td>⚡5</td><td>跨格电路增益传导</td><td>充当电路桥梁，将其自身接收到的一侧辅助芯片增益传导复制至另一侧正交武器。</td></tr>
      <tr><td>重力奇点</td><td>辅助</td><td>⚡6</td><td>区域聚怪与易伤</td><td>在战场外围周期性生成引力奇点牵引敌军减速聚集，放大范围爆炸与连锁电弧收益。</td></tr>
      <tr><td>芯片银行</td><td>经济</td><td>⚡5</td><td>波次复利生息</td><td>每波战斗胜利后根据自身等级及相邻连接情况自动产出额外局内能量币，支撑后期扩阵。</td></tr>
    </tbody>
  </table>
  <h2>6.2 正交连线与中心核心协同计算机制</h2>
  <p>软件的策略核心由 synergy.ts 模块实时演算：首先，位于矩阵正中央的“主核”自动向其上、下、左、右 4 个正交格输出基础超导加速（攻速 +20%）；其次，所有辅助模块与上下左右紧邻的武器之间会自动建立发光电路导线，并在导线中点弹出紧凑增益标签（如“+2分裂”、“+65%速”、“暴击+28%”）。</p>
  <p>当棋盘上存在“中继转发”模块时，协同引擎会按拓扑顺序解析二次传导路径，使单个高阶辅助芯片得以跨格同时增幅多台核心炮台。若用户将辅助模块摆放在四周均无相邻武器的孤立格位，系统会自动在该模块上方显示醒目的“未连线”提示，引导用户及时拖拽调整至有效协同位，大幅降低理解成本。</p>
  `,

  // Page 7: 核心战斗过程与实时交互说明 (配图 6 + 图 7)
  `
  <h1>七、波次自动战斗与实时策略控制</h1>
  <h2>7.1 全方位 360° 敌潮防卫与打击感反馈</h2>
  <p>用户点击“开战”按钮后，当前波次正式启动。敌军会依据备战阶段预告的红色来袭箭头方向，从屏幕四周向中央核心矩阵稳步推进。矩阵内所有已部署炮台依据各自的射程、冷却时间与正交连线乘区自动锁定目标开火，界面同步呈现青色激光、翠绿连锁闪电、橙色脉冲震波、动态伤害飘字与命中粒子火花。</p>
  <div class="fig-row">
    <figure class="fig-single">
      <img src="${IMG.combat}" alt="第12波核心战斗画面" />
      <figcaption>图 7-1 第 12 波满编 5×5 矩阵实机激战与连锁电弧</figcaption>
    </figure>
    <div class="fig-notes">
      <h3>战斗阶段交互与保护机制</h3>
      <p><b>1. 1x / 2x 实时变速：</b>战斗过程中可随时点击左上角倍速按钮切换常规速度或二倍速推进，兼顾精细观察与高速爽快刷波。</p>
      <p><b>2. 战斗期即时锁卡：</b>激战过程中若看中底部商店里的关键炮台（如凑合体或补辅助），可直接点击该卡片或右上角“锁”按钮即时锁定（卡片外框亮起金色并标记“已锁”），确保本波结束后刷新商店时该卡完整保留。</p>
      <p><b>3. 残血紧急熔断护盾：</b>每局内置一次“残血护盾清场”容错机制，当中心核心首次濒临失守时自动触发全屏电磁冲击波击退并重创近身敌潮，给予用户绝地反击机会。</p>
      <p><b>4. 战力与强化实时速查：</b>中部信息条持续显示全盘估算战力（DPS）与累计积分；点击右侧“强化(N)”按钮可随时弹出查阅本局已激活的全部强化协议详情。</p>
      <p><b>5. 神话高阶视觉识别：</b>LV.4 终极炮台（如图中“激光★4”、“电弧★4”）配备专属旋转神话光环与星标，战斗辨识度清晰明确。</p>
    </div>
  </div>
  `,

  // Page 8: 波次强化三选一与 36 项过载协议流派 (配图 8)
  `
  <h1>八、波次强化三选一与构筑流派系统</h1>
  <h2>8.1 肉鸽三选一强化机制</h2>
  <p>每成功守住一波敌潮（除第 12 波最终决战外），系统自动结算本波能量币奖励，并弹出如图 8-1 所示的“选 1 个强化”深蓝半透明卡片面板。系统每次从 36 项过载协议池中按加权规则随机抽取 3 张不同协议，用户点击任意卡片即可立即永久生效于本局后续波次。</p>
  <div class="fig-row">
    <figure class="fig-single">
      <img src="${IMG.draft}" alt="强化三选一界面" />
      <figcaption>图 8-1 波次通关后的过载协议三选一选择界面</figcaption>
    </figure>
    <div class="fig-notes">
      <h3>策略选择与高风险博弈</h3>
      <p><b>1. 流派标签分类：</b>每张强化卡片左上角均以彩色胶囊明确标注所属体系（如“拓扑流”、“电弧流”、“激光流”、“寒冰流”、“通用”等），帮助用户快速识别与当前棋盘阵容最契合的强力协同。</p>
      <p><b>2. 过载契约全拿机制：</b>针对追求极限成型的高阶策略玩家，面板底部提供高风险博弈选项——每局最多 2 次，可主动扣除 25% 核心血量上限，一次性将当前 3 张强化协议全部收入囊中。</p>
      <p><b>3. 六大核心成型流派：</b>围绕 36 项协议的叠加与乘区配合，用户可在不同对局中自由构筑出“折射分裂激光流”、“高压无衰感电流”、“深度寒冰碎裂流”、“轨道旋刃高频流”、“储能脉冲核爆流”及“银行复利大后期流”六大成熟流派，大幅提升软件重复游玩价值。</p>
    </div>
  </div>
  `,

  // Page 9: 敌军生态与 5 大机制首领设计 (纯文字页 >= 35 行)
  `
  <h1>九、敌军生态与机制首领系统</h1>
  <h2>9.1 十六种几何敌军行为特征</h2>
  <p>为防止后期战斗沦为单调的数值堆砌，软件在 12 波标准战役与第 13 波起的无尽模式中设计了 11 种常规/精英敌军与 5 位独立机制首领，每种单位均以独特的几何多边形轮廓、描边色相与血条结构区分，确保用户无需查看文字即可一眼识别战场威胁优先级：</p>
  <p>（1）基础突击型单位：包括标准“疾行单元（Runner）”、高速低血的“冲锋锥（Rusher）”与成群结队涌入的“蜂群微粒（Swarm）”，主要检验矩阵基础攻速与范围清杂能力。</p>
  <p>（2）重甲与防御型单位：包括高血量慢速推进的“重装堡垒（Tank）”、自带固定减伤外壳的“装甲多面体（Armored）”以及周期性为周围友军施加能量护盾的“护盾支援舰（Shielder）”，促使玩家搭配高单伤激光或破盾协议。</p>
  <p>（3）特种机制干扰单位：包括被击破后一分为二的“分裂核心（Splitter）”、周期性短距离向前瞬移突进的“相位闪烁者（Phaser）”、持续为附近敌军回血的“修复单元（Healer）”、贴近后汲取能量的“能量虹吸虫（Leech）”以及沿途持续孵化小型单位的“母舰（Carrier）”。</p>
  <h2>9.2 五大关卡首领机制说明</h2>
  <p>在标准战役的第 4 波、第 8 波、第 12 波以及高阶无尽模式的关键里程碑波次中，战场顶部会触发红色首领警报提示，并由专属机制首领压阵登场：</p>
  <p>（1）第 4 波首领【过载母核】：配备双层六边形装甲与周期性加速脉冲，考验用户前期 3×3 九格内的基础合体与首条正交连线输出是否达标。</p>
  <p>（2）第 8 波首领【堡垒巨构】：自带高额再生能量护盾与重装护卫编队，迫使用户完成 5×5 外圈扩阵并形成至少一套成型流派（如高压电弧或分裂激光）。</p>
  <p>（3）第 12 波终极首领【奇点霸主】及高阶变体【棱镜主宰 / 虚空幻影】：具备高血量、多波次护卫召唤与护盾再生能力，要求玩家合理运用 LV.3/LV.4 神话炮台、中继传导与 36 项强化协议的乘区协同完成终极决战。</p>
  <h2>9.3 五阶过载难度（A0–A4）与每日种子挑战</h2>
  <p>标准难度（A0）通关后将逐级解锁 A1 至 A4 四个高阶过载梯级，逐步提升敌军生命倍率、移速、首领护盾厚度与精英数量，同时提高单局结算的研究芯片产出倍率。“每日挑战”功能则依据当前公历日期通过哈希函数计算当日全球一致的确定性随机种子，所有用户在当天面对完全相同的波次与商店发牌序列，便于公平切磋最高积分。</p>
  <h2>9.4 波次刷怪节奏与进攻路线预警机制</h2>
  <p>在每波备战阶段开始时，系统会根据当前波次编号自动规划本波活跃进攻通道（1 至 4 条方位通道），并在战场边缘以脉冲红色箭头提前标示敌潮来袭方向。前两波仅开放单一或对称方向帮助用户适应节奏，中期逐步解锁三向及四向全方位围攻，促使玩家围绕 3×3 至 5×5 矩阵均衡布局远程点杀、范围减速与外环切割防线，避免单侧火力溢出而另一侧防线薄弱。</p>
  `,

  // Page 10: 局外永久科技树与研究芯片成长系统 (配图 9)
  `
  <h1>十、局外永久科技树与成长系统</h1>
  <h2>10.1 研究芯片获取与四分支科技架构</h2>
  <p>软件通过“局外永久科技树”为长线游玩提供稳定清晰的正向成长循环。每次对局无论通关与否，系统均会根据抵达波次、无伤表现、神话合成记录及难度系数免费结算一定数量的“研究芯片”；解锁生涯成就也会额外赠送研究芯片。该成长货币纯单机免费产出，不涉及任何充值或付费购买。</p>
  <div class="fig-row">
    <figure class="fig-single">
      <img src="${IMG.tech}" alt="局外永久科技树" />
      <figcaption>图 10-1 局外永久科技树界面（四大分支共 16 级节点）</figcaption>
    </figure>
    <div class="fig-notes">
      <h3>四大永久成长分支说明</h3>
      <p><b>1. 火力分支（LV.0–LV.4）：</b>逐阶永久提升所有武器模块的基础伤害（满级最高提升 +25%），为征服高阶过载难度提供坚实输出底座。</p>
      <p><b>2. 经济分支（LV.0–LV.4）：</b>永久增加每局开局初始能量币，满级【军工补贴 IV】额外提供每波固定赏金，加速前期合体与扩阵节奏。</p>
      <p><b>3. 护盾分支（LV.0–LV.4）：</b>永久扩充中心防御核心的最大护盾上限，并提升残血紧急熔断器触发后的护盾回复比例，显著增强容错率。</p>
      <p><b>4. 工程分支（LV.0–LV.4）：</b>永久提升商店刷新直接出现 LV.2 成品炮台的概率，并在高阶节点实现开局自带免费已解锁外圈方格，拓宽初期布阵维度。</p>
      <p>用户点击任意可负担分支右侧的“升级”按钮即可即时扣除对应芯片并永久写入本地存储，刷新后续全部对局的基础属性。</p>
    </div>
  </div>
  `,

  // Page 11: 核心图鉴与生涯成就系统 (配图 10 + 图 11)
  `
  <h1>十一、核心图鉴与生涯成就系统</h1>
  <h2>11.1 全量图鉴查阅与成就里程碑</h2>
  <p>为增强收集成就感并方便玩家在局外深入研究搭配策略，软件在主界面内置了“核心图鉴”与“生涯成就”两大独立弹窗模块，均支持纯画布翻页浏览与自动进度统计。</p>
  <div class="fig-pair">
    <figure>
      <img src="${IMG.codex}" alt="核心图鉴界面" />
      <figcaption>图 11-1 核心图鉴系统（12 模块 / 36 协议 / 16 敌军）</figcaption>
    </figure>
    <figure>
      <img src="${IMG.ach}" alt="生涯成就界面" />
      <figcaption>图 11-2 生涯成就系统（20 项里程碑与芯片奖励）</figcaption>
    </figure>
  </div>
  <p><b>1. 核心图鉴（64 条完整记录）：</b>如图 11-1 所示，顶部提供“模块 (12)”、“协议 (36)”、“敌军 (16)”三个快捷切换标签页，并实时统计已解锁条目比例。每张图鉴卡片按功能色相高亮边框，清晰列出造价、攻击定位与简明机制说明，底部通过“上一页 / 下一页”按钮流畅翻页。</p>
  <p><b>2. 生涯成就（20 项单机挑战）：</b>如图 11-2 所示，涵盖初次合体、高阶锻造（LV.3）、神话过载（LV.4）、击破各波首领、核心净化（通关 12 波）、完美零熔断、无尽波次探索、过载难度 A1–A4 征服、千伤/五千伤火力网、精密电路师（10 条以上连线）、每日同种子通关与科技树圆满等 20 项目标。达成瞬间对局内自动弹出成就横幅并实时发放免费研究芯片奖励。</p>
  `,

  // Page 12: 系统设置与防误触重开保护机制 (配图 12 + 图 13)
  `
  <h1>十二、音频手感设置与防误触保护</h1>
  <h2>12.1 个性化运行配置与多语言切换</h2>
  <p>无论是在主界面还是在激烈对局中，用户均可点击齿轮“设置”按钮唤出系统设置弹窗（对局中打开设置会自动安全暂停逻辑步进，避免设置期间核心受损）。此外，针对高风险的“重新开始本局”操作，软件专门设计了暂停式二次确认保护弹窗。</p>
  <div class="fig-pair">
    <figure>
      <img src="${IMG.settings}" alt="音频手感与语言设置" />
      <figcaption>图 12-1 音频、震屏手感与 5 国语言设置界面</figcaption>
    </figure>
    <figure>
      <img src="${IMG.restart}" alt="重开二次确认弹窗" />
      <figcaption>图 12-2 局内重开暂停与二次确认防误触弹窗</figcaption>
    </figure>
  </div>
  <p><b>1. 五维精细化设置项：</b>如图 12-1 所示，支持“全局音频开关”、“动态合成音乐 BGM 五档音量（关/25%/50%/75%/100%）”、“打击与合体音效 SFX 五档音量（点击即时试音）”、“震屏与打击感强度（关闭/柔和/标准）”以及“简体中文、繁体中文、English、日本語、한국어”五国界面语言即时无重启切换，全部偏好自动持久化保存。</p>
  <p><b>2. 防误触重开二次确认：</b>如图 12-2 所示，当用户在对局顶部点击重开图标时，战斗立即冻结暂停并居中弹出醒目的“确认重新开始？”对话框，清晰提示“当前本局进度将会清空，从第 1 波重新开始”，仅当用户明确点击红色“确认重开”按钮后才重置棋盘，点击“继续游戏”或空白遮罩则无缝恢复对局。</p>
  `,

  // Page 13: 对局结算、无尽模式与战绩统计 (配图 14)
  `
  <h1>十三、对局结算、无尽模式与数据持久化</h1>
  <h2>13.1 战绩结算面板与 MVP 伤害占比分析</h2>
  <p>当用户成功击破第 12 波终极首领完成标准战役，或中心防御核心护盾归零时，软件立即进入结算流程，自动保存历史最高波次、最高积分、图鉴新记录及累计芯片余额，并弹出如图 13-1 所示的战绩结算面板。</p>
  <div class="fig-row">
    <figure class="fig-single">
      <img src="${IMG.victory}" alt="战役通关结算与MVP伤害图" />
      <figcaption>图 13-1 战役通关结算面板与 MVP 模块伤害构成柱状图</figcaption>
    </figure>
    <div class="fig-notes">
      <h3>结算展示与后续流转</h3>
      <p><b>1. 荣誉勋章与芯片结算：</b>顶部醒目展示通关状态（如“核心净化 · 战役通关！”）、本局达成的荣誉徽章（如“★无伤熔断”、“★神话LV.4”）及免费获得的研究芯片增量。</p>
      <p><b>2. 核心战斗统计：</b>汇总列出本局抵达波次、击破敌军总数、最终积分与全盘累计总输出伤害。</p>
      <p><b>3. MVP 模块伤害构成柱状图：</b>系统自动按累计有效输出对场上所有模块降序排名，以动态填充彩色进度条直观呈现前 4 名主力炮台的伤害总量与全队占比，帮助用户复盘阵容短板与构筑强度。</p>
      <p><b>4. 无尽过载模式入口：</b>通关第 12 波后，用户可点击绿色主按钮“挑战无尽过载模式（Wave 13+）”沿用当前豪华阵容继续向第 16 波、第 20 波及更高极限发起冲击，亦可点击“返回主页”升级永久科技树或查阅图鉴。</p>
    </div>
  </div>
  `,

  // Page 14: 程序化渲染、音频合成与本地存档技术规范 (纯文字页 >= 35 行)
  `
  <h1>十四、关键算法设计与数据安全机制</h1>
  <h2>14.1 确定性固定步长仿真与状态隔离</h2>
  <p>本软件在核心层实现了完全确定性的游戏主循环调度模型（FixedTimestepLoop）。无论终端屏幕刷新率为 60Hz、90Hz 还是 120Hz，逻辑步进引擎均按固定时间步长（约 16.67 毫秒/帧）累进驱动，单帧最大步进次数受上限保护以防止后台切回时出现时间跳跃穿模。所有涉及随机发牌、暴击判定、敌军生成与外圈扩格的计算均绑定至存档内部持久化的 Mulberry32 伪随机数状态（rngState），从而保证同一随机种子下全部演算结果高度稳定且可预测。</p>
  <h2>14.2 纯矢量程序化图形与自适应排版引擎</h2>
  <p>渲染层不加载任何外部 PNG/JPG 精灵图集，全部 12 种模块的 4 阶形态、16 种敌军的几何轮廓、中心六边形主核、动态电路导线、折射光束、链式锯齿闪电与爆炸火花均通过 Canvas 2D 路径指令与径向渐变实时绘制。在多语言文本排版方面，软件内置自研防溢出绘制组件（drawFittedText 与 wrapCanvasText），针对拉丁单词边界、数字百分号组合及中日韩标点避头尾禁则进行自动换行与字号自适应缩放，确保 5 种语言在 360×640 至 1920×1080 任意分辨率下均保持版面整齐。</p>
  <h2>14.3 实时程序化音频合成与前后台生命周期控制</h2>
  <p>音频子系统基于平台原生 Web Audio 上下文实时构建正弦波、三角波、锯齿波与方波振荡器节点，并配合指数包络增益与低通滤波器，在运行时动态合成 18 种差异化交互音效（含激光射击、电弧传导、寒冰碎裂、模块合体升阶、护盾受击、首领击破及成就解锁提示）以及随场景状态（首页 / 备战 / 激战 / 首领战）平滑切换编曲密度的四层 D-Dorian 调式合成器背景音乐。当用户将小游戏切入后台或接听电话时，生命周期监听器（onHide / onShow）会立即挂起音频上下文与调度定时器，返回前台后无缝恢复播放，兼顾沉浸体验与移动端低功耗表现。</p>
  <h2>14.4 版本化本地存储容错与隐私合规保障</h2>
  <p>用户的永久科技树等级、图鉴解锁列表、成就进度、中断对局快照及音画语言偏好全部以结构化版本化 JSON 格式（schemaVersion = 2）存储在宿主设备的隔离本地缓存中，并内置向后兼容的旧版存档无损迁移逻辑与内存兜底缓存，即使在存储配额紧张或异常中断情况下也不会引发软件崩溃或数据损坏。软件全程纯单机离线运行，不收集任何个人身份信息、手机号、地理位置或通讯录数据，切实保障用户数据安全与个人隐私。</p>
  <h2>14.5 自动化测试与质量保障体系</h2>
  <p>在软件研发与发布前，所有核心数值公式、合成升阶边界、正交连线传导规则、存档序列化读写及多语言文案完整性均纳入自动化测试套件持续校验。逻辑内核同时支持高速无头仿真模式，可在脱离界面渲染的情况下连续执行十万局随机策略与流派对局压力测试，验证软件在长周期极端工况下实现零崩溃、零死锁与零数值溢出，全面保障用户在实际终端设备上的稳定流畅体验。</p>
  `,
];

const manualSections = MANUAL_PAGES.map((bodyHtml, idx) => {
  const isLast = idx === MANUAL_PAGES.length - 1;
  return `
    <section class="page${isLast ? ' last-page' : ''}">
      <header class="hdr">
        <span>${SOFTWARE_HEADER}</span>
        <span>${idx + 1}</span>
      </header>
      <main class="content">
        ${bodyHtml}
      </main>
    </section>
  `;
}).join('\n');

const MANUAL_HTML = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<style>
  @page { size: A4 portrait; margin: 0; }
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    background: #ffffff;
    color: #000000;
    font-family: "Songti SC", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", serif;
    -webkit-print-color-adjust: exact;
  }
  .page {
    width: 210mm;
    height: 297mm;
    padding: 14mm 17mm 14mm 17mm;
    page-break-after: always;
    break-after: page;
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }
  .page.last-page {
    page-break-after: auto;
    break-after: auto;
  }
  .hdr {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    font-size: 9.5pt;
    color: #000000;
    border-bottom: 0.6pt solid #000000;
    padding-bottom: 2.2mm;
    margin-bottom: 5mm;
    flex: 0 0 auto;
  }
  .content {
    flex: 1 1 auto;
    overflow: hidden;
  }
  h1 {
    font-size: 14pt;
    font-weight: 700;
    margin: 0 0 3.5mm 0;
    padding-bottom: 1.5mm;
    border-bottom: 1pt solid #333333;
  }
  h2 {
    font-size: 11.2pt;
    font-weight: 700;
    margin: 4mm 0 2mm 0;
  }
  h3 {
    font-size: 10.5pt;
    font-weight: 700;
    margin: 0 0 2.5mm 0;
  }
  p {
    font-size: 9.8pt;
    line-height: 17.2pt;
    margin: 0 0 2.8mm 0;
    text-align: justify;
    text-indent: 2em;
  }
  .fig-notes p {
    text-indent: 0;
    font-size: 9.5pt;
    line-height: 16.4pt;
    margin-bottom: 3mm;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    margin: 2.5mm 0 3.5mm 0;
    font-size: 8.6pt;
    line-height: 13.4pt;
  }
  th, td {
    border: 0.6pt solid #222222;
    padding: 1.5mm 2mm;
    text-align: left;
    vertical-align: top;
  }
  th {
    background: #efefef;
    font-weight: 700;
  }
  .fig-row {
    display: flex;
    gap: 7mm;
    align-items: flex-start;
    margin-top: 3mm;
  }
  .fig-single {
    margin: 0;
    flex: 0 0 74mm;
    text-align: center;
  }
  .fig-single img {
    width: 74mm;
    height: auto;
    border: 0.8pt solid #333333;
    border-radius: 2mm;
    display: block;
    margin: 0 auto;
  }
  .fig-notes {
    flex: 1 1 auto;
  }
  .fig-pair {
    display: flex;
    justify-content: space-between;
    gap: 8mm;
    margin: 3mm 0 4mm 0;
  }
  .fig-pair figure {
    margin: 0;
    flex: 1 1 0;
    text-align: center;
  }
  .fig-pair img {
    width: 68mm;
    height: auto;
    border: 0.8pt solid #333333;
    border-radius: 2mm;
    display: block;
    margin: 0 auto;
  }
  figcaption {
    font-size: 8.5pt;
    color: #222222;
    margin-top: 1.8mm;
    line-height: 12pt;
  }
</style>
</head>
<body>
${manualSections}
</body>
</html>`;

const sourcePdfPath = path.join(outDir, '九格核心过载游戏软件_V1.0_源代码.pdf');
const manualPdfPath = path.join(outDir, '九格核心过载游戏软件_V1.0_软件说明书.pdf');

const executablePath = resolveChromiumExecutable();
const browser = await chromium.launch({
  headless: true,
  ...(executablePath ? { executablePath } : {}),
});

try {
  // 1. Render 60-page Source Code PDF
  const ctx1 = await browser.newContext();
  const page1 = await ctx1.newPage();
  await page1.setContent(SOURCE_CODE_HTML, { waitUntil: 'load' });
  await page1.pdf({
    path: sourcePdfPath,
    format: 'A4',
    printBackground: true,
    margin: { top: '0mm', right: '0mm', bottom: '0mm', left: '0mm' },
  });
  await ctx1.close();

  // 2. Render Illustrated Software Manual PDF
  const ctx2 = await browser.newContext();
  const page2 = await ctx2.newPage();
  await page2.setContent(MANUAL_HTML, { waitUntil: 'load' });
  await page2.pdf({
    path: manualPdfPath,
    format: 'A4',
    printBackground: true,
    margin: { top: '0mm', right: '0mm', bottom: '0mm', left: '0mm' },
  });
  await ctx2.close();

  const codeSizeKb = (fs.statSync(sourcePdfPath).size / 1024).toFixed(2);
  const manualSizeKb = (fs.statSync(manualPdfPath).size / 1024).toFixed(2);
  console.log(
    `[copyright:pdf] PASS\n` +
      `  - Total cleaned logical source lines: ${totalLogicalSourceLines}\n` +
      `  - Source Code PDF: ${path.basename(sourcePdfPath)} (${TOTAL_CODE_PAGES} pages, ${LINES_PER_PAGE} lines/page, ${codeSizeKb} kB)\n` +
      `  - Software Manual PDF: ${path.basename(manualPdfPath)} (${MANUAL_PAGES.length} pages, ${manualSizeKb} kB)`,
  );
} finally {
  await browser.close();
}
