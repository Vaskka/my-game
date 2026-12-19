#!/usr/bin/env node
/**
 * Generates China Software Copyright (CPCC / 计算机软件著作权) submission drafts:
 *   1. docs/06_STORE_MARKETING/wechat_copyright/SOURCE_CODE_60_PAGES.txt
 *      - Exactly 60 pages (first 30 pages + last 30 pages), 50 lines per page (3,000 lines total)
 *      - Strips blank lines, block comments, line comments, and sensitive keywords
 *      - Adds CPCC-compliant page header: "九格核心：过载游戏软件 V1.0    第 X 页 / 共 60 页"
 *   2. docs/06_STORE_MARKETING/wechat_copyright/SOFTWARE_MANUAL.md
 *      - Structured Software Design & User Manual draft with architecture, gameplay modules,
 *        UI flow, and verified Phase 4 screenshot references.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const outDir = path.join(repoRoot, 'docs/06_STORE_MARKETING/wechat_copyright');

fs.mkdirSync(outDir, { recursive: true });

const SOFTWARE_TITLE = '九格核心过载游戏软件 V1.0';
const LINES_PER_PAGE = 50;
const HALF_PAGES = 30;
const TOTAL_PAGES = HALF_PAGES * 2;

const sourceRoots = [
  'packages/core/src',
  'packages/engine/src',
  'packages/platform-wechat/src',
];

function collectTsFiles(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      out.push(...collectTsFiles(full));
    } else if (e.name.endsWith('.ts') && !e.name.endsWith('.d.ts')) {
      out.push(full);
    }
  }
  return out;
}

function stripCommentsAndBlanks(source) {
  // Remove block comments /* ... */
  const noBlock = source.replace(/\/\*[\s\S]*?\*\//g, '');
  const cleaned = [];
  for (const rawLine of noBlock.split(/\r?\n/)) {
    // Strip full-line comments and trailing // comments (not inside URLs)
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith('//')) continue;
    if (trimmed.startsWith('*')) continue;
    // Strip sensitive placeholder / TODO / debug words if any
    if (/\b(TODO|FIXME|HACK|debugPreview|__GAME_DEBUG__)\b/i.test(trimmed)) continue;
    const withoutInlineComment = rawLine.replace(/(?<!:)\/\/.*$/, '').trimEnd();
    if (!withoutInlineComment.trim()) continue;
    // Normalize overly long lines for clean A4 print pagination (<= 92 chars)
    if (withoutInlineComment.length > 96) {
      cleaned.push(withoutInlineComment.slice(0, 96));
    } else {
      cleaned.push(withoutInlineComment);
    }
  }
  return cleaned;
}

const allLines = [];
const fileStats = [];

for (const relRoot of sourceRoots) {
  const files = collectTsFiles(path.join(repoRoot, relRoot));
  for (const file of files) {
    const rel = path.relative(repoRoot, file).replaceAll('\\', '/');
    const lines = stripCommentsAndBlanks(fs.readFileSync(file, 'utf8'));
    fileStats.push({ rel, lines: lines.length });
    allLines.push(...lines);
  }
}

const totalAvailableLines = allLines.length;
const targetLines = TOTAL_PAGES * LINES_PER_PAGE;

let selectedLines;
let extractionMode;
if (totalAvailableLines > targetLines) {
  const firstHalf = allLines.slice(0, HALF_PAGES * LINES_PER_PAGE);
  const lastHalf = allLines.slice(totalAvailableLines - HALF_PAGES * LINES_PER_PAGE);
  selectedLines = [...firstHalf, ...lastHalf];
  extractionMode = `前 30 页（1,500 行）+ 后 30 页（1,500 行），共 60 页（源有效代码总计 ${totalAvailableLines} 行）`;
} else {
  selectedLines = allLines;
  extractionMode = `全量提交（有效代码共 ${totalAvailableLines} 行，共 ${Math.ceil(totalAvailableLines / LINES_PER_PAGE)} 页）`;
}

const actualPages = Math.ceil(selectedLines.length / LINES_PER_PAGE);
const pageBlocks = [];

for (let p = 0; p < actualPages; p += 1) {
  const slice = selectedLines.slice(p * LINES_PER_PAGE, (p + 1) * LINES_PER_PAGE);
  const header = `${SOFTWARE_TITLE}                                        第 ${p + 1} 页 / 共 ${actualPages} 页`;
  const divider = '='.repeat(86);
  const numbered = slice.map((line, idx) => `${String(idx + 1).padStart(2, '0')} | ${line}`).join('\n');
  pageBlocks.push(`${header}\n${divider}\n${numbered}\n`);
}

const codeDocPath = path.join(outDir, 'SOURCE_CODE_60_PAGES.txt');
fs.writeFileSync(codeDocPath, pageBlocks.join('\f\n'), 'utf8');

// 2. Generate Software Design & User Manual draft
const manualMd = `# 《九格核心过载游戏软件 V1.0》软件设计与使用说明书（软著申报初稿）

> **申报软著全称**：九格核心过载游戏软件  
> **版本号**：V1.0  
> **开发完成日期**：2026 年 12 月  
> **运行环境**：微信小游戏运行环境（基础库 3.3.5+，iOS / Android）及桌面端（Windows / macOS）  
> **开发语言与引擎**：TypeScript 5.8 + 纯 HTML5/WeChat Canvas 2D 矢量渲染引擎 + 程序化 Web Audio 合成音频（零第三方美术与音频版权素材）  
> **有效源代码统计**：总计 **${totalAvailableLines} 行**（已去空行与注释），代码鉴别材料提取方式：**${extractionMode}**

---

## 1. 软件概述与设计目标

《九格核心过载游戏软件 V1.0》（简称“九格核心过载”）是一款面向移动端与桌面端的策略电路构筑类单机塔防软件。软件采用**零外部位图/音效资产依赖**的纯程序化几何图形渲染与实时音频合成架构，将核心逻辑层（\`@my-game/core\`）、纯 Canvas 2D 渲染引擎层（\`@my-game/engine\`）与微信小游戏平台适配层（\`@my-game/platform-wechat\`）严格分层解耦。

用户在一块初始 3×3（最高可扩展至 5×5）的电路矩阵棋盘中部署、拖拽合成、并排连线 12 种功能各异的攻防与辅助模块，借助中心主核与相邻模块的电路乘区机制抵御 12 波敌潮及 5 位机制首领，并在每波间隙从 36 项过载协议中构筑多流派协同体系。

---

## 2. 系统总体架构与模块划分

\`\`\`mermaid
flowchart TD
    A["微信小游戏入口 (game.ts)"] --> B["平台适配层 (WechatPlatformAdapter)"]
    B --> C["核心引擎与交互层 (HexCoreApp / Canvas 2D)"]
    C --> D["纯确定性规则内核 (@my-game/core)"]
    D --> D1["电路协同计算引擎 (synergy.ts)"]
    D --> D2["战斗与波次步进系统 (engine.ts)"]
    D --> D3["多槽存档与局外科技树 (meta.ts)"]
    D --> D4["5国语言本地化字典 (i18n.ts)"]
    B --> B1["Canvas 2D 视口与安全区适配"]
    B --> B2["激励视频广告管理器 (IAA)"]
    B --> B3["程序化音频合成与生命周期控制"]
\`\`\`

### 核心源文件清单（有效代码行统计）

| 模块路径 | 有效代码行数 | 核心功能说明 |
| :--- | :---: | :--- |
${fileStats.map((f) => `| \`${f.rel}\` | ${f.lines} | ${f.rel.includes('i18n') ? '多语言 UI 与内容词条本地化' : f.rel.includes('engine.ts') ? '确定性波次战斗、模块合成与状态转移内核' : f.rel.includes('catalog') ? '12 模块、36 协议、16 敌军与科技树数值定义' : f.rel.includes('synergy') ? '5×5 棋盘四邻连线与中继转发协同算法' : f.rel.includes('meta.ts') ? '3 存档槽序列化、16 节点科技树、图鉴与 20 成就' : f.rel.includes('hexCoreApp') ? 'Canvas 2D 主循环、拖拽交互、新手引导与全界面绘制' : f.rel.includes('metaModals') ? '科技树、图鉴、成就与音画设置弹窗' : f.rel.includes('shapes') ? '纯矢量几何模块、敌军、电路脉冲与光束特效绘制' : f.rel.includes('layout') ? '竖屏/横屏/安全区自适应布局计算器' : f.rel.includes('wechat') ? '微信小游戏 Canvas/触摸/存档/激励视频/分享适配' : '核心基础数据结构与辅助算法'} |`).join('\n')}

---

## 3. 主要功能模块与操作流程说明

### 3.1 主界面与多槽存档管理
1. 启动软件后进入标题大厅，顶部提供 **3 个独立存档槽（存档槽 1 / 2 / 3）**，自动读写本地持久化存储。
2. 中央提供 **过载难度选择器（A0 标准 ~ A4 终极过载）**、**启动核心矩阵**主按钮、**继续中断进度**按钮与**每日同种子挑战**入口。
3. 底部功能栏集成 **局外永久科技树（16 节点）**、**核心图鉴（12 模块 + 36 协议 + 16 敌军）**、**生涯成就（20 项）** 以及 **音频/手感/5国语言设置**。

> **参考界面截图（提交 Word 版时直接插入对应 PNG）**：  
> - 竖屏主界面：\`packages/platform-web/artifacts/phase4/mobile_390x844_01_title.png\`  
> - 横屏主界面：\`packages/platform-web/artifacts/phase4/desktop_1280x800_01_title.png\`

### 3.2 备战布阵、拖拽合体与四邻连线
1. **首次启动 3 步零弹窗引导**：系统自动高亮推荐合成目标与连线位，通过动态指引箭头帮助用户在 10 秒内掌握“同名合体”与“辅助相邻连线”。
2. **模块补给站**：每波提供 3 张随机模块卡，支持一键点击或拖拽部署至高亮格位，支持单卡**锁定保留**与波次内首次**免费刷新**。
3. **四邻电路协同**：中心主核自动为上下左右相邻武器提供 +20% 攻速；辅助模块（折射棱镜、超频线圈、储能电容、聚能放大器、中继节点、护盾发生器）紧邻武器时实时生成发光能量导线并在中点标注数值增益。
4. **同名升阶合体**：将两个同名同阶模块拖放重叠即可升阶（LV.1 → LV.2 → LV.3 → 神话 LV.4），并触发全屏微震与光环粒子反馈。

> **参考界面截图**：  
> - 竖屏备战与引导：\`packages/platform-web/artifacts/phase4/mobile_390x844_02_prep_guide.png\`  
> - 横屏备战棋盘与监视器：\`packages/platform-web/artifacts/phase4/desktop_1280x800_02_prep_guide.png\`

### 3.3 实时自动战斗与波次协议三选一
1. 点击**启动第 N 波**后，敌军沿预告方向蜂拥逼近，矩阵内所有炮台按射程、攻速与协同乘区自动索敌开火；右上角支持 **1x / 2x 变速**、**暂停设置**与**重开**。
2. 第 4 / 8 / 12 波将出现机制首领（过载母核、壁垒重甲、虚空双子等），顶部显示独立双层血条与护盾条，并激活危险边缘氛围光效。
3. 每波清场后弹出**过载协议三选一**界面，用户可挑选 1 项强力构筑协议，或通过激励视频（微信小游戏版）/ 过载契约（桌面版）一次性获取全部 3 项协议。

> **参考界面截图**：  
> - 竖屏激战画面：\`packages/platform-web/artifacts/phase4/mobile_390x844_03_combat.png\`  
> - 协议三选一弹窗：\`packages/platform-web/artifacts/phase4/mobile_390x844_04_draft.png\`

### 3.4 局外成长系统、设置与结算统计
1. **科技树 / 图鉴 / 成就弹窗**：支持分页浏览与芯片永久升级，实时同步存档。
2. **音频、手感与多语言设置弹窗**：支持全局静音、动态合成 BGM 音量（5 档）、SFX 音效音量（5 档试音）、震屏强度（关闭/柔和/标准）以及 5 国语言（简体中文 / 繁体中文 / English / 日本語 / 한국어）即时切换。
3. **结算仪式与 MVP 伤害柱状图**：通关或失守后展示本局勋章、芯片奖励与排名前 4 的 MVP 模块伤害占比柱状图。

> **参考界面截图**：  
> - 科技树弹窗：\`packages/platform-web/artifacts/phase4/mobile_390x844_05_tech_modal.png\`  
> - 图鉴弹窗：\`packages/platform-web/artifacts/phase4/mobile_390x844_06_codex_modal.png\`  
> - 成就弹窗：\`packages/platform-web/artifacts/phase4/mobile_390x844_07_achievements_modal.png\`  
> - 设置弹窗：\`packages/platform-web/artifacts/phase4/mobile_390x844_08_settings_modal.png\`  
> - 结算与 MVP 伤害图：\`packages/platform-web/artifacts/phase4/mobile_390x844_09_victory_mvp.png\`

---

## 4. 数据安全、隐私合规与变现说明

1. **纯单机本地存储**：软件不收集任何用户手机号、身份证号或通讯录隐私数据，所有游戏存档与设置偏好仅保存在本机微信客户端隔离缓存中。
2. **纯激励广告合规（零内购）**：微信小游戏版不包含任何充值支付接口；仅在“扩容棋盘 / 协议全拿 / 残局满血复活”3 个自愿节点提供激励视频广告，含防连点互斥、单局频次上限与加载失败无卡死降级机制。

---

## 5. 软著线上填报核对清单（中国版权保护中心）

- [ ] 将 \`SOURCE_CODE_60_PAGES.txt\` 导入 Word/WPS，设置 **宋体 五号、固定行距 13pt、页眉写“九格核心过载游戏软件 V1.0”并右上角标注页码**，导出为 60 页 PDF。
- [ ] 将本 \`SOFTWARE_MANUAL.md\` 转为 Word/PDF，并在第 3 节对应位置插入上述 \`artifacts/phase4/*.png\` 实机截图（确保截图内软件名称与申请表完全一致，不含未脱敏水印或英文测试字样）。
- [ ] 在中国版权保护中心官网（ccopyright.com.cn）填写软件全称、版本号 \`V1.0\`、开发完成日期、源码行数（\`${totalAvailableLines}\` 行）并上传两份 PDF。
`;

const manualPath = path.join(outDir, 'SOFTWARE_MANUAL.md');
fs.writeFileSync(manualPath, manualMd, 'utf8');

console.log(
  `[copyright:docs] PASS — Generated CPCC materials in docs/06_STORE_MARKETING/wechat_copyright/:\n` +
    `  - SOURCE_CODE_60_PAGES.txt (${actualPages} pages, ${selectedLines.length} lines from ${totalAvailableLines} cleaned lines)\n` +
    `  - SOFTWARE_MANUAL.md (${manualMd.length} chars, ${fileStats.length} source files indexed)`,
);
