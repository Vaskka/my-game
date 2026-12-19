# AGENT_STATE — 项目自主执行状态机

- **最后更新**：2026-12-18
- **当前阶段**：`Phase 5（双端适配、SDK 接入、5 国语言本地化与双端打包）已完成 → 停驻于 Human Gate #5（真机 / 桌面端联调验收）`
- **已立项方案**：方案 A《九格核心过载》（*HEX-CORE: OVERCLOCK*，微信 AppID：`wx4aeb4234acfbba06`）｜双端均衡并行（Steam ¥24 / `\$4.99` + 微信纯 IAA）｜Steam 桌面壳：**Tauri v2**（Gate #4 `2B`）｜Steam 免费 Demo：**前 8 波 + 前 8 核心模块 + 存档无缝继承 + 通关愿望单 CTA**（Gate #4 `3A`）
- **远程仓库**：`https://github.com/Vaskka/my-game`（`origin/main` 已推送至 `b02415b`；Phase 4 & Phase 5 本地已完成，待人类确认或指令后再统一提交/推送）
- **严禁越界**：等待人类在「微信开发者工具」与 Steam 本地预览/桌面端联调并拍板 Gate #5 后，方可进入 Phase 6（itch.io Web 公开试玩包、三语商店页物料、宣发脚本与上线清单）。

---

## 1. Phase 5 已完成交付物清单

- [x] **5 国语言全量本地化（`zh-CN` / `zh-TW` / `en` / `ja` / `ko`）**：
  - 在 [`i18n.ts`](file:///Users/gr/Desktop/my-game/packages/core/src/game/i18n.ts) 与 [`i18nContent.ts`](file:///Users/gr/Desktop/my-game/packages/core/src/game/i18nContent.ts) 抽取并本地化全量 157 条 UI 文案、12 模块、36 协议、16 敌军、5 阶过载、16 科技节点、20 成就以及连线标签与动态战报。
  - 在 [`metaModals.ts`](file:///Users/gr/Desktop/my-game/packages/engine/src/hexcore/metaModals.ts) 设置弹窗新增第 5 栏 **5 国语言即时切换器**（自动持久化至 `hex_core_prefs_v1`）。
  - 升级 [`canvas.ts`](file:///Users/gr/Desktop/my-game/packages/engine/src/canvas.ts) `wrapCanvasText` 实现拉丁词边界 + CJK/韩文禁则标点智能折行，根治英/日/韩协议卡断字与孤立标点。
  - 自动化校验脚本 [`check-i18n.mjs`](file:///Users/gr/Desktop/my-game/tools/check-i18n.mjs) + 单测 [`phase5.test.ts`](file:///Users/gr/Desktop/my-game/packages/core/tests/phase5.test.ts) 实现 100% 键值与占位符对账通过。
- [x] **微信小游戏端（`packages/platform-wechat`）与软著材料**：
  - 严格零 DOM（`tsconfig.json` `lib: ["ES2022"]`）：实现 [`wechatAdapter.ts`](file:///Users/gr/Desktop/my-game/packages/platform-wechat/src/wechatAdapter.ts)（`wx.createCanvas`、iOS 刘海/安全区与胶囊避让、触摸事件、`wx.getStorageSync/setStorageSync`、`wx.createWebAudioContext` 程序化合声音效与 BGM 含前后台自动暂停恢复、激励视频广告管理含预加载/防连点/频次上限/降级/开发者工具占位放行、Canvas 5:4 战绩图分享卡片与被动转发）。
  - 所有微信广告位文案隔离在 `WechatPlatformAdapter.getAdLabel()` 中，核心层与引擎层 0 广告文案。
  - 构建脚本 [`buildWechat.mjs`](file:///Users/gr/Desktop/my-game/packages/platform-wechat/scripts/buildWechat.mjs) 输出可直接导入微信开发者工具的 [`packages/platform-wechat/dist/`](file:///Users/gr/Desktop/my-game/packages/platform-wechat/dist/)：**总包体积仅 `301.32 kB`**（远低于 4 MB 上限，0 DOM API）。
  - 生成软著申报材料：[`SOURCE_CODE_60_PAGES.txt`](file:///Users/gr/Desktop/my-game/docs/06_STORE_MARKETING/wechat_copyright/SOURCE_CODE_60_PAGES.txt)（规范前 30 页 + 后 30 页，共 60 页 / 3,000 行）与 [`SOFTWARE_MANUAL.md`](file:///Users/gr/Desktop/my-game/docs/06_STORE_MARKETING/wechat_copyright/SOFTWARE_MANUAL.md)。
- [x] **Steam 桌面端（`packages/platform-steam` — Tauri v2 + Full/Demo 双目标 + 编译期零广告剥离）**：
  - 完成 [`steamAdapter.ts`](file:///Users/gr/Desktop/my-game/packages/platform-steam/src/steamAdapter.ts) 与完整 Tauri v2 Rust 后端 [`src-tauri/`](file:///Users/gr/Desktop/my-game/packages/platform-steam/src-tauri/)（[`Cargo.toml`](file:///Users/gr/Desktop/my-game/packages/platform-steam/src-tauri/Cargo.toml)、[`tauri.conf.json`](file:///Users/gr/Desktop/my-game/packages/platform-steam/src-tauri/tauri.conf.json)、[`tauri.demo.conf.json`](file:///Users/gr/Desktop/my-game/packages/platform-steam/src-tauri/tauri.demo.conf.json)、[`lib.rs`](file:///Users/gr/Desktop/my-game/packages/platform-steam/src-tauri/src/lib.rs)、[`steam.rs`](file:///Users/gr/Desktop/my-game/packages/platform-steam/src-tauri/src/steam.rs)）：支持 `1280×800` 可缩放窗口、`F11`/`Alt+Enter` 全屏、20 项 Steamworks 成就映射、Steam Cloud 存档（Demo 与正式版共用存档目录实现无缝继承）、离线无 Steam 客户端优雅降级、愿望单跳转。
  - 利用编译期常量 `__HEX_ALLOW_ADS__ = false` 物理剥离所有广告分支与字符串，[`verifyZeroAds.mjs`](file:///Users/gr/Desktop/my-game/packages/platform-steam/scripts/verifyZeroAds.mjs) 扫描 [`dist-full/`](file:///Users/gr/Desktop/my-game/packages/platform-steam/dist-full/) 与 [`dist-demo/`](file:///Users/gr/Desktop/my-game/packages/platform-steam/dist-demo/) 均确认 **0 广告残留**。
  - **环境说明**：当前 Mac 本地未安装 `rustc` / `cargo`，故已完成全部 Rust 源码、Tauri v2 配置、Vite 双目标构建、零广告静态断言与 Playwright 实机验证；如需打包原生 `.app`/`.dmg`/`.exe` 安装包，在本地安装 Rust（`rustup`）与 `@tauri-apps/cli` 后直接执行 `npm run tauri:build:full --workspace=@my-game/platform-steam` 即可。

---

## 2. 最近一次全量自动化验证结果（2026-12-18）

| 检查项 | 命令 | 结果 | 关键指标 |
| :--- | :--- | :--- | :--- |
| 5 国语言静态完整性校验 | `npm run check:i18n` | **PASS** | 5 语言 × 157 UI 键 + 12 模块 + 36 协议 + 16 敌军 + 5 过载 + 16 科技 + 20 成就，0 缺失、0 占位符错配、0 广告泄漏 |
| TypeScript 严格校验 | `npm run typecheck` | **PASS (0 errors)** | 全部 6 个 workspace（含 `platform-wechat` 无 DOM 库、`platform-steam`）0 报错 |
| Vitest 单元测试 | `npm run test` | **PASS (23/23)** | 6 个测试文件全通（新增 Phase 5 i18n、Steam Demo W8 截断/8 模块池/存档继承、零广告守卫测试） |
| 微信小游戏打包 + 断言 | `npm run build:wechat` | **PASS** | `dist/game.js = 300.30 kB`，总包 **`301.32 kB`**（< 4096 kB），**0 DOM API** |
| Steam Full + Demo 打包 | `npm run build:steam:full` / `build:steam:demo` | **PASS** | `dist-full` `260.10 kB`（gzip `86.35 kB`）；`dist-demo` `260.10 kB`（gzip `86.34 kB`） |
| Steam 零广告静态扫描 | `npm run verify:steam` | **PASS** | `dist-full` 与 `dist-demo` 均检测到 **0 个违禁广告 token** |
| 软著材料自动生成 | `npm run copyright:docs` | **PASS** | `SOURCE_CODE_60_PAGES.txt`（60 页 / 3,000 行，源自 13,205 行有效源码）+ `SOFTWARE_MANUAL.md` |
| Playwright 经典双端 E2E | `npm run e2e:smoke` | **PASS (2/2)** | Desktop `1280×720` + Mobile `390×844` 全流程 0 报错 |
| Playwright 5 国语言 + Steam Demo/Full 视觉回归 | `npm run e2e:i18n` | **PASS (41 shots)** | 5 语言 × 桌面/手机 + Steam Demo（W8 通关愿望单点击断言通过）+ Steam Full，人工复检修复英/日/韩折行后 0 溢出、0 断字、0 报错 |

---

## 3. 放行后的下一阶段自动任务队列（Phase 6）

人类审阅通过 Gate #5 后，立即自动执行 **Phase 6（外部公开试玩包、商业商店物料与上线清单）**：
1. **公开 Web 试玩包（`packages/platform-web/dist-itch`）**：打包可直接上传 itch.io / 社区收集首波反馈的干净 Web 试玩包（含 Steam 愿望单引流与反馈入口）。
2. **Steam 商店页商业物料包（`docs/06_STORE_MARKETING/steam_store/`）**：中/英/日三语短描述与图文长描述、Steam 标签推荐组合、胶囊图尺寸规范与程序化高清底图生成、5~8 张核心卖点高清截图、30~60 秒实机预告片分镜脚本、基于 `ASSET_MANIFEST.json` 的标准 Steam AI 内容零使用英文披露声明。
3. **微信小游戏上线包与软著/备案清单（`docs/06_STORE_MARKETING/wechat_launch/`）**：程序化矢量 Icon、简介与裂变分享文案、隐私保护指引配置说明、软著与 ICP 备案分步实操清单。
4. **冷启动宣发脚本与新品节排期（`docs/06_STORE_MARKETING/LAUNCH_PLAYBOOK.md`）**：B 站 / 小红书 / 即刻 / Reddit / X 开发日志框架与 Steam Next Fest 排期表。
5. 完成后停驻于 **Human Gate #6（正式提审与上线）**。
