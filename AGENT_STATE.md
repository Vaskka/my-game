# AGENT_STATE — 项目自主执行状态机

- **最后更新**：2026-12-26
- **当前阶段**：`Phase 6+（itch.io 国际版 https://vaskka.itch.io/hex-core-overclock 与 GitHub Pages 国内镜像已正式 Public 上线） → 软著等待期 & 首波真人试玩留存验证阶段`
- **已立项方案**：方案 A《九格核心过载》（*HEX-CORE: OVERCLOCK*，微信 AppID：`wx4aeb4234acfbba06`、抖音 AppID：`tt0a957c2894e2b8e502`，个人主体纯 IAA 零内购）｜全平台并行（Steam 买断 `\$4.99 / ¥24` + 免费 Demo + 微信/抖音小游戏纯 IAA + itch.io 试玩）
- **远程仓库**：`https://github.com/Vaskka/my-game`（已同步推送 Phase 6 全套商店物料、抖音小游戏工程、微信/抖音零广告首发提审构建开关、战斗期商店锁卡与 CPCC 软著 PDF 生成链路）
- **全周期完成度**：**Phase 0 → Phase 6 全部研发、平衡、视觉、双端打包、5 国语言、商业发行物料与软著备案材料 100% 交付完毕**，正式进入人类外部实名/支付提审阶段。

---

## 1. Blueprint §6 最终完成定义（Definition of Done）全项验收

- [x] `packages/core` 单测全通（`24/24`，含战斗期商店锁卡回归用例），`100,000` 局无头仿真实现 **`0` 崩溃、`0` 死锁、`0` NaN/Infinity 数值溢出**（12 模块与 36 协议全部落入健康平衡区间，A0 单局 5.59–5.73 分钟）。
- [x] 4 种基准分辨率（`390×844`、`360×640`、`1280×800`、`1920×1080`）与 5 种语言（`zh-CN` / `zh-TW` / `en` / `ja` / `ko`）全流程 Playwright 截图审计通过，**0 重叠、0 截断、0 遮挡**，并已吸收真机微信体验者反馈完成首屏精简、左上角胶囊避让、纯矢量图标、重开防误触二次确认及战斗期即时锁卡优化。
- [x] `packages/platform-wechat`（AppID `wx4aeb4234acfbba06`）与 `packages/platform-douyin`（AppID `tt0a957c2894e2b8e502`）均实现纯 Canvas 2D **0 DOM 依赖**；默认构建（`build:wechat` / `build:douyin`）编译期彻底剥离全部激励视频广告代码与文案（`262.84 kB` / `262.64 kB`，专供首版无流量主提审），待开通流量主后执行 `build:wechat:ads` / `build:douyin:ads` 一键开启纯 IAA 激励视频。
- [x] `packages/platform-steam` 通过编译期 `__HEX_ALLOW_ADS__ = false` 彻底物理剥离 100% 广告逻辑（`verify:steam` 扫描 `dist-full` & `dist-demo` 均 **0 违禁广告 token**），Tauri v2 Rust 后端（Steamworks 20 成就 + 云存档跨版继承 + 全屏快捷键）与 Demo/Full 双目标打包完毕（注：本机无 `rustc`/`cargo`，安装 Rust 后即可一键出 `.app`/`.dmg`/`.exe`）。
- [x] [`ASSET_MANIFEST.json`](file:///Users/gr/Desktop/my-game/ASSET_MANIFEST.json)（`v1.5.0`）100% 登记所有程序化图形、音频、微信图标、分享图与 8 张 Steam 胶囊图，严格保持 **`containsAiGeneratedAssets: false`**，无版权及 AI 披露风险。
- [x] [`docs/06_STORE_MARKETING/`](file:///Users/gr/Desktop/my-game/docs/06_STORE_MARKETING/) 备齐 itch.io 公开试玩包、Steam 三语文案/标签/8 张 HD 胶囊图/10 张实机高清截图/45 秒预告片分镜/官方英文零 AI 披露声明、微信上线与隐私/备案清单、CPCC 60 页软著代码与说明书、全平台冷启动宣发手册。

---

## 2. Phase 6 新增交付物清单

- [x] **公开 Web 试玩包（itch.io / 社区收集反馈）**：
  - [`packages/platform-web/vite.config.ts`](file:///Users/gr/Desktop/my-game/packages/platform-web/vite.config.ts) & [`scripts/buildItch.mjs`](file:///Users/gr/Desktop/my-game/packages/platform-web/scripts/buildItch.mjs)（`npm run build:itch`）：输出严格相对路径 `./assets/`、零广告剥离的 `packages/platform-web/dist-itch/`（`263.33 kB`）与一键上传包 `packages/platform-web/dist-itch-upload.zip`（`85.64 kB`）；支持 `?lang=en|zh-CN|ja|ko|zh-TW` 与 `?edition=steam_demo` 链接分享，已在模拟 itch.io 嵌套子路径 `/html/999999/` 实测 0 报错通过。
- [x] **Steam 商店页全套高清商业物料（`docs/06_STORE_MARKETING/steam_store/`）**：
  - 8 张程序化高清 Steam 官方规范胶囊图（[`tools/generate-steam-capsules.mjs`](file:///Users/gr/Desktop/my-game/tools/generate-steam-capsules.mjs) 生成，逐张视觉复检 0 裁切 0 重叠）：Header `920×430`、Small `462×174`、Main `1232×706`、Vertical `748×896`、Library Capsule `600×900`、Library Hero `3840×1240`（无文字）、Library Logo `1280×720`（透明 PNG）、Page Background `1438×810`。
  - 10 张真实引擎实拍高清卖点截图（[`tools/capture-store-screenshots.mjs`](file:///Users/gr/Desktop/my-game/tools/capture-store-screenshots.mjs) 生成，含 8 张英文 `1920×1080` Steam 商店主图 + 2 张简体中文 PC/手机宣传图，逐张视觉复检通过）。
  - [`STORE_COPY_TRILINGUAL.md`](file:///Users/gr/Desktop/my-game/docs/06_STORE_MARKETING/steam_store/STORE_COPY_TRILINGUAL.md)（中/英/日三语短描述 + Steam BBCode 长描述 + Top 15 标签策略 + 区域定价矩阵）。
  - [`TRAILER_STORYBOARD.md`](file:///Users/gr/Desktop/my-game/docs/06_STORE_MARKETING/steam_store/TRAILER_STORYBOARD.md)（45 秒逐镜预告片脚本 + OBS 1080p60 参数 + 3 张 GIF 截取与 FFmpeg 命令）。
  - [`STEAM_AI_DISCLOSURE.md`](file:///Users/gr/Desktop/my-game/docs/06_STORE_MARKETING/steam_store/STEAM_AI_DISCLOSURE.md)（Steamworks 后台勾选指引 + 官方英文零 AI 披露声明）。
- [x] **微信小游戏上线包与软著刷新（`docs/06_STORE_MARKETING/wechat_launch/` & `wechat_copyright/`）**：
  - [`WECHAT_LAUNCH_PACK.md`](file:///Users/gr/Desktop/my-game/docs/06_STORE_MARKETING/wechat_launch/WECHAT_LAUNCH_PACK.md)（针对 `九格核心过载` / `wx4aeb4234acfbba06` / 个人主体纯 IAA 的 120 字简介、5 套裂变文案、广告位替换表、隐私保护指引与软著/ICP/流量主 4 步实操清单）。
  - 新增程序化 5:4 微信转发封面图 [`share_cover_500x400.png`](file:///Users/gr/Desktop/my-game/docs/06_STORE_MARKETING/wechat_launch/share_cover_500x400.png)（与已有 `avatar_144x144.png`、`icon_512x512.png` 配套）。
  - 同步生成中国版权保护中心（CPCC R11）免转换直传 A4 PDF 材料（`npm run copyright:pdf` / [`tools/generate-copyright-pdfs.mjs`](file:///Users/gr/Desktop/my-game/tools/generate-copyright-pdfs.mjs)）：[`九格核心过载游戏软件_V1.0_源代码.pdf`](file:///Users/gr/Desktop/my-game/docs/06_STORE_MARKETING/wechat_copyright/九格核心过载游戏软件_V1.0_源代码.pdf)（严格 60 页、52 行/页、346 KB，对应清洗有效代码 12,994 行）与 [`九格核心过载游戏软件_V1.0_软件说明书.pdf`](file:///Users/gr/Desktop/my-game/docs/06_STORE_MARKETING/wechat_copyright/九格核心过载游戏软件_V1.0_软件说明书.pdf)（完整 14 页图文说明书，3.27 MB，13 张实机中文竖屏截图），及微信 ICP 备案 6 系统截图（`docs/06_STORE_MARKETING/wechat_launch/icp_systems/`）。
- [x] **抖音小游戏独立发布包与功能体验优化**：
  - 新增 [`packages/platform-douyin/`](file:///Users/gr/Desktop/my-game/packages/platform-douyin/)（AppID `tt0a957c2894e2b8e502`，纯 ByteDance `tt.*` 零 DOM 适配、Android `createBiquadFilter` 降级保护、动态胶囊避让与首次触摸音频解锁）及 600×600 图标 [`icon_600x600.png`](file:///Users/gr/Desktop/my-game/docs/06_STORE_MARKETING/douyin_launch/icon_600x600.png)。
  - 支持敌方进攻期间实时锁定底部商店卡片（`TOGGLE_LOCK_OFFER` 开放至 `combat` 阶段并补齐 Vitest 单元测试）。
- [x] **低成本冷启动宣发手册与新品节排期**：[`LAUNCH_PLAYBOOK.md`](file:///Users/gr/Desktop/my-game/docs/06_STORE_MARKETING/LAUNCH_PLAYBOOK.md)（GitHub Pages 自动部署镜像、itch.io 上架配置、8 周双端协同排期、B 站 / 小红书 / 即刻 & V2EX / Reddit / X 现成发帖模板与 KPI 基线）。
- [x] **第一性原理转化闭环与交付加固（2026-12-25 追加落地）**：
  - **国内外网页秒玩镜像 & 零隐私风险漏斗闭环**：新增 [`.github/workflows/deploy-pages.yml`](file:///Users/gr/Desktop/my-game/.github/workflows/deploy-pages.yml)（推送 `main` 自动部署零广告相对路径网页试玩包至 GitHub Pages）；在 `HexCoreApp` 与 [`webAdapter.ts`](file:///Users/gr/Desktop/my-game/packages/platform-web/src/webAdapter.ts) 接入本地/可选匿名埋点漏斗 `window.__HEX_FUNNEL__`，并在结算页新增「复制战绩码 / ★ 炫耀战绩」与「试玩反馈」一键入口。
  - **补齐微信 / 抖音结算页高转化 `double_chips`（双倍研究芯片）激励广告位**：在核心状态机新增幂等防刷的 `WECHAT_AD_DOUBLE_CHIPS`（每局限 1 次），微信/抖音端配置 `double_chips` 广告槽位与 5 语言标签，Steam 与零广告提审包通过编译期死代码消除物理剥离 100% 广告 token。
  - **程序化实机商店 GIF 与 13.3 秒高燃短片**：新增 [`tools/capture-store-gifs.mjs`](file:///Users/gr/Desktop/my-game/tools/capture-store-gifs.mjs)（`npm run gifs:store`），直接从真实零广告引擎导出 3 张 Steam 规范 `616×346` 循环 GIF（`0.31 MB` / `1.01 MB` / `0.46 MB`）及配套 720p MP4 与 [`trailer_15s_hook.mp4`](file:///Users/gr/Desktop/my-game/docs/06_STORE_MARKETING/steam_store/gifs/trailer_15s_hook.mp4)。
  - **Steam Tauri Rust 桥接修复与 Windows / macOS 双端云构建 CI**：修复 [`steam.rs`](file:///Users/gr/Desktop/my-game/packages/platform-steam/src-tauri/src/steam.rs) 中 `SingleClient` 独立回调泵线程生命周期与全部 20 项成就 ID 1:1 映射（单测强制守卫），通过 [`tools/generate-tauri-icons.mjs`](file:///Users/gr/Desktop/my-game/tools/generate-tauri-icons.mjs) 生成全套 RGBA `.png`/`.ico`/`.icns` 桌面图标，并新增 [`.github/workflows/build-steam.yml`](file:///Users/gr/Desktop/my-game/.github/workflows/build-steam.yml) 跨平台自动编译 Windows `.exe` 与 macOS `.dmg`（Full + Demo）。

---

## 3. 最近一次全量自动化验证结果（2026-12-25）

| 检查项 | 命令 | 结果 | 关键指标 |
| :--- | :--- | :---: | :--- |
| 5 国语言静态完整性校验 | `npm run check:i18n` | **PASS** | 5 语言 × 167 UI 键 + 全目录，0 缺失、0 占位符错配、0 广告泄漏 |
| TypeScript 严格校验 | `npm run typecheck` | **PASS** | 全部 7 个 workspace（含 `platform-douyin`）0 报错 |
| Vitest 单元测试 | `npm run test` | **PASS (26/26)** | 6 个测试套件全通（含双倍芯片幂等校验与 Steam Rust 20 成就 1:1 映射守卫） |
| itch.io / GitHub Pages 公开试玩包构建 | `npm run build:itch` + Playwright | **PASS** | `dist-itch`（`272.59 kB`）+ `dist-itch-upload.zip`（`88.74 kB`），漏斗埋点与战绩复制通过，0 广告 token |
| 微信 / 抖音双模式构建（零广告提审 & IAA 全广告） | `build:wechat(:ads)` & `build:douyin(:ads)` | **PASS** | 零广告提审包 `269.30 kB` / `269.10 kB`（0 DOM、0 广告）；IAA 包完整包含 4 大激励视频位 |
| Steam Full / Demo 打包 + 零广告扫描 + Rust 编译校验 | `build:steam:*` + `verify:steam` + `rustc` | **PASS** | `dist-full` & `dist-demo` 均 `269.23 kB`（**0 违禁广告 token**），`steam.rs` 通过 `rustc` 编译校验 |
| 商店动态 GIF & 实机短片录制 | `npm run gifs:store` | **PASS (3 GIF + 4 MP4)** | 3 张 `616×346` Steam 动图（`< 1.05 MB`）+ `trailer_15s_hook.mp4` 视觉复检通过 |
| CPCC 软著 PDF 生成与版面复检 | `npm run copyright:pdf` | **PASS** | 源代码严格 60 页（52 行/页，12,994 行），说明书完整 14 页图文（3.27 MB） |
| 商店胶囊图 & 1080p 截图视觉复检 | `capsules:gen` & `screenshots:store` | **PASS (19 PNGs)** | 8 张 Steam 胶囊图 + 1 张微信 5:4 封面 + 10 张实机高清截图逐张人工复检 0 错位 0 裁切 |

---

## 4. 下一步（软著等待期并行事项）

1. 并行推进微信小游戏 ICP 备案、抖音开放平台名称占位与双端体验版真机全流程验真；
2. 依托已公开上线的 **itch.io 国际英文试玩站**（`https://vaskka.itch.io/hex-core-overclock`）与 **GitHub Pages 国内秒玩镜像**（`https://vaskka.github.io/my-game/?lang=zh-CN`）投放首波 20~50 名真实玩家试玩，检验首局完局率与复玩率；
3. 待真人留存验证达标后开通 Steam Direct 上架 Coming Soon 商店页积攒愿望单；待软著电子证书下发后完成微信/抖音小游戏首发提审，满足流量主条件后切至 `build:wechat:ads` / `build:douyin:ads` 启用纯 IAA 激励视频。
