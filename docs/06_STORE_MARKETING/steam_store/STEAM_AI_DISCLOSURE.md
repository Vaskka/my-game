# Steam AI Generated Content Disclosure Statement（《九格核心过载 / HEX-CORE: OVERCLOCK》）

> **Source of Truth**：本文档与仓库根目录 [`ASSET_MANIFEST.json`](file:///Users/gr/Desktop/my-game/ASSET_MANIFEST.json)（`containsAiGeneratedAssets: false`）保持 100% 严格一致。  
> **适用场景**：Steamworks 商店后台「Content Survey → AI-Generated Content Disclosure」必填调查问卷与人工复审说明。

---

## 1. Steamworks 后台调查问卷勾选指引

根据 Valve 现行《AI-Generated Content on Steam》披露规范（重点审查面向玩家的**预生成美术/音频/文本资产**以及**运行期实时 AI 生成内容**）：

1. **Pre-Generated AI Content（预生成 AI 内容 — 美术/音效/音乐/游戏内素材）**：
   - **是否包含向玩家展示的 AI 生成图像、音频或贴图资产？** → **No（否）**
   - **依据**：游戏内 100% 图形画面（全部 12 种炮台与模块 4 阶矢量形态、16 种敌军与 5 大 Boss 几何体、霓虹电路粒子与 UI 控件）均为 TypeScript + Pure Canvas 2D 纯代码实时绘制；100% 音效与 4 层自适应背景音乐均为运行时 Web Audio API 程序化振荡器合成；所有 Steam 胶囊图（Capsules）与图标亦由仓库内确定性 Canvas 2D 脚本（`tools/generate-steam-capsules.mjs`、`tools/generate-wechat-icon.mjs`）纯代码几何矢量渲染产出，**全仓零外部第三方素材、零生成式图像/音频扩散模型产出文件**。
2. **Live-Generated AI Content（运行时实时 AI 生成内容）**：
   - **游戏运行期间是否调用任何 LLM / 图像生成 API 实时生成内容？** → **No（否）**
   - **依据**：游戏为 100% 本地确定性离线单机运行（Seeded PRNG），无任何 AI 模型推理或外部生成服务调用。

> **关于开发工具使用 AI 编码辅助的合规说明**：Valve 政策主要针对游戏内包含的生成式内容资产（Pre-Generated / Live-Generated Content）；若你在提交审核时希望额外保持最高透明度（例如说明使用了 AI 编程助手协助编写代码与整理本地化初稿并经人工全量审校），可按需附上第 2 节中的可选说明，或保持上述严格“No + 零生成式资产”声明（由于游戏不包含任何 AI 生成的图像、音频、视频或运行时生成内容，勾选 **No** 完全合规且无须在商店页展示黄色 AI 警示横幅）。

---

## 2. Official English Disclosure & Review Note（英文标准审核说明，可直接粘贴至 Steamworks 审核备注）

```text
AI-Generated Content Disclosure Summary — HEX-CORE: OVERCLOCK

Pre-Generated AI Assets: None (0%).
Live-Generated AI Content: None (0%).

Asset Provenance (verified via ASSET_MANIFEST.json):
1. Visuals & UI: 100% of in-game graphics, turret/enemy geometric sprites, circuit VFX, particles, and UI components are rendered procedurally in real time using deterministic Pure Canvas 2D vector code (packages/engine/src/hexcore/). No external image files or AI-generated textures are included in the build.
2. Store Marketing Art & Icons: All Steam Store Capsules (Header, Small, Main, Vertical, Library Capsule/Hero/Logo, Page Background) and application icons are generated deterministically via our in-house procedural Canvas 2D vector rendering scripts (tools/generate-steam-capsules.mjs and tools/generate-wechat-icon.mjs). Zero AI image generators were used.
3. Audio & Music: All 18 sound effects and the adaptive 4-layer D-Dorian synthesizer soundtrack are synthesized procedurally at runtime via the Web Audio API (packages/platform-steam/src/steamAdapter.ts). Zero external audio samples or AI music generators are used.
4. Runtime Behavior: The game runs 100% deterministically offline with no live AI generation, no external AI APIs, and no advertisements or microtransactions.
```

---

## 3. 中文对应备案与声明（用于社区宣发 / 软著原创说明）

> 《九格核心过载》（*HEX-CORE: OVERCLOCK*）不含任何 AI 生成的图像贴图、配音、音乐素材或运行时生成内容。游戏全部画面、特效、图标、商店胶囊图均由自研 Pure Canvas 2D 矢量代码确定性绘制，全部 18 种交互音效与 4 层动态背景音乐均由运行时 Web Audio 程序化波形合成，全量资产已在 `ASSET_MANIFEST.json` 中 100% 溯源登记，无任何第三方素材或 AI 美术版权风险。
