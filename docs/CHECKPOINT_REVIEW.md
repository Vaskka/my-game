# Phase 6 终审验收汇报（Human Gate #6 — 公开试玩包、双端商业发行物料与正式上线清单）

> **停驻节点**：**Human Gate #6（研发全流程收官 → 进入外部实名提审与双端上线）**  
> 本轮已先按 Gate #5 拍板（`1A / 2A / 3A`）将 Phase 4–5 全量代码推送至 GitHub（`b2150d5`），并全自动完成 Phase 6 所有商业发行物料、公开试玩包与上线手册。

---

## 1. 本阶段交付摘要

1. **itch.io / 社区公开 Web 试玩包（零广告、一键上传）**：新增 [`buildItch.mjs`](file:///Users/gr/Desktop/my-game/packages/platform-web/scripts/buildItch.mjs)（`npm run build:itch`），产出相对路径 `./assets/` 的干净网页试玩目录 [`packages/platform-web/dist-itch/`](file:///Users/gr/Desktop/my-game/packages/platform-web/dist-itch/)（`263.33 kB`）与直接拖入 itch.io 的压缩包 [`dist-itch-upload.zip`](file:///Users/gr/Desktop/my-game/packages/platform-web/dist-itch-upload.zip)（仅 **`85.64 kB`**）；支持 `?lang=en|zh-CN|ja|ko|zh-TW` 与 `?edition=steam_demo` 参数分享。
2. **Steam 商店页 8 张程序化高清胶囊图（0 AI 版权风险）**：通过 [`generate-steam-capsules.mjs`](file:///Users/gr/Desktop/my-game/tools/generate-steam-capsules.mjs) 按 **2024–2026 Steamworks 最新高清尺寸** 全量生成 Header (`920×430`)、Small (`462×174`)、Main (`1232×706`)、Vertical (`748×896`)、Library Capsule (`600×900`)、Library Hero (`3840×1240` 无字)、Library Logo (`1280×720` 透明 PNG) 与 Store Page Background (`1438×810`)，全部位于 [`docs/06_STORE_MARKETING/steam_store/capsules/`](file:///Users/gr/Desktop/my-game/docs/06_STORE_MARKETING/steam_store/capsules/)，已逐张视觉复检并修复 `Main Capsule` 排版留白与透明 Logo 描边。
3. **10 张真实引擎 1080p 卖点高清截图**：通过 [`capture-store-screenshots.mjs`](file:///Users/gr/Desktop/my-game/tools/capture-store-screenshots.mjs) 从编译后的 Steam 正式版实拍 **8 张 `1920×1080` 英文 Steam 商店主图**（5×5 正交连线布阵、巅峰激光/电弧混战、Wave 12 Boss 战、协议三选一、16 节点科技树、64 词条图鉴、MVP 伤害柱状图结算、动态首页）+ **2 张简体中文 PC/手机高燃宣传图**，保存于 [`docs/06_STORE_MARKETING/steam_store/screenshots/`](file:///Users/gr/Desktop/my-game/docs/06_STORE_MARKETING/steam_store/screenshots/)。
4. **Steam 三语文案、45 秒预告片分镜与官方零 AI 披露声明**：产出 [`STORE_COPY_TRILINGUAL.md`](file:///Users/gr/Desktop/my-game/docs/06_STORE_MARKETING/steam_store/STORE_COPY_TRILINGUAL.md)（简中/英/日短描述 + BBCode 长描述 + Top 15 标签策略 + 区域定价）、[`TRAILER_STORYBOARD.md`](file:///Users/gr/Desktop/my-game/docs/06_STORE_MARKETING/steam_store/TRAILER_STORYBOARD.md)（45 秒逐镜脚本 + OBS 参数 + FFmpeg GIF 命令）与基于 [`ASSET_MANIFEST.json`](file:///Users/gr/Desktop/my-game/ASSET_MANIFEST.json)（`v1.5.0`，`containsAiGeneratedAssets: false`）生成的 [`STEAM_AI_DISCLOSURE.md`](file:///Users/gr/Desktop/my-game/docs/06_STORE_MARKETING/steam_store/STEAM_AI_DISCLOSURE.md)。
5. **微信小游戏个人主体上线包 & 零成本冷启动宣发手册**：针对 **`九格核心过载` / AppID `wx4aeb4234acfbba06` / 个人主体纯 IAA** 交付 [`WECHAT_LAUNCH_PACK.md`](file:///Users/gr/Desktop/my-game/docs/06_STORE_MARKETING/wechat_launch/WECHAT_LAUNCH_PACK.md)、5:4 程序化转发封面 [`share_cover_500x400.png`](file:///Users/gr/Desktop/my-game/docs/06_STORE_MARKETING/wechat_launch/share_cover_500x400.png)、同步刷新至最新代码的 CPCC 软著 60 页文档 [`SOURCE_CODE_60_PAGES.txt`](file:///Users/gr/Desktop/my-game/docs/06_STORE_MARKETING/wechat_copyright/SOURCE_CODE_60_PAGES.txt)（`13,780` 行有效源码），以及覆盖 B 站 / 小红书 / 即刻 / V2EX / Reddit / X 与 8 周 Steam 新品节排期的 [`LAUNCH_PLAYBOOK.md`](file:///Users/gr/Desktop/my-game/docs/06_STORE_MARKETING/LAUNCH_PLAYBOOK.md)。

---

## 2. 一键预览与分发方式

- **A. 直接上传 itch.io 开启零成本外部公开试玩**：
  - 直接上传 [`packages/platform-web/dist-itch-upload.zip`](file:///Users/gr/Desktop/my-game/packages/platform-web/dist-itch-upload.zip)（仅 `85.64 kB`，HTML5 项目，按 `LAUNCH_PLAYBOOK.md` 第 1 节勾选项配置即可 3 分钟上线）。
  - 本地重打命令：`npm run build:itch`。
- **B. 微信小游戏上传提审**：
  - 用「微信开发者工具」导入 `/Users/gr/Desktop/my-game/packages/platform-wechat/dist`（AppID 已固化为 `wx4aeb4234acfbba06`，总包 `308.99 kB`）→ 预览确认后点击「上传」。
  - MP 后台头像传 [`avatar_144x144.png`](file:///Users/gr/Desktop/my-game/docs/06_STORE_MARKETING/wechat_launch/avatar_144x144.png)，简介、隐私声明与软著/ICP 流程直接照 [`WECHAT_LAUNCH_PACK.md`](file:///Users/gr/Desktop/my-game/docs/06_STORE_MARKETING/wechat_launch/WECHAT_LAUNCH_PACK.md) 粘贴办理。
- **C. Steam 商店页与双版本本地预览**：
  - 预览 Steam 正式版 / Demo：`npm run dev:full --workspace=@my-game/platform-steam` / `npm run dev:demo --workspace=@my-game/platform-steam`。
  - 商店后台全部视觉与文案资产已按槽位整理在 [`docs/06_STORE_MARKETING/steam_store/`](file:///Users/gr/Desktop/my-game/docs/06_STORE_MARKETING/steam_store/)。

---

## 3. 客观验证证据

| 验证项 | 命令 | 结果 | 实测关键数据 |
| :--- | :--- | :---: | :--- |
| 5 国语言静态完整性 | `npm run check:i18n` | **PASS** | 5 语言 × 161 UI 键 + 12 模块/36 协议/16 敌军/5 过载/16 科技/20 成就，0 缺失 0 泄漏 |
| 全仓严格 TypeScript | `npm run typecheck` | **PASS** | 全部 6 个 workspace 0 报错 |
| Vitest 单元测试 | `npm run test` | **PASS (23/23)** | 6 套测试全通（含 100k 仿真核心确定性与零广告守卫） |
| 10 万局无头平衡仿真 | `docs/05_BALANCE_REPORT.md` | **PASS** | **100,000 局**，`0` 崩溃 / `0` 死锁 / `0` 数值溢出，6 大流派 A0 胜率 94%–98% |
| itch.io 试玩包构建与嵌套路径验真 | `npm run build:itch` + Playwright | **PASS** | `dist-itch` `263.33 kB` / ZIP `85.64 kB`，模拟 itch `/html/999999/` 子路径 + `?lang=` + `?edition=steam_demo` 0 报错、0 广告 |
| 微信主包与零 DOM 断言 | `npm run build:wechat` | **PASS** | 总包 **`308.99 kB`**（`< 4096 kB`），0 DOM API |
| Steam 双目标零广告扫描 | `npm run verify:steam` | **PASS** | `dist-full` 与 `dist-demo` 均 `262.94 kB`，**0 违禁广告 token** |
| Playwright E2E + 19 张商店物料视觉复检 | `e2e:smoke` + `capsules:gen` + `screenshots:store` | **PASS** | 双端 E2E 0 报错；8 张胶囊图 + 1 张微信 5:4 封面 + 10 张实机高清截图逐张复检通过 |

- **精选商店视觉成品直链（点击即看）**：
  - Steam 头图 / 主胶囊 / 竖版海报：[header_capsule_920x430.png](file:///Users/gr/Desktop/my-game/docs/06_STORE_MARKETING/steam_store/capsules/header_capsule_920x430.png) · [main_capsule_1232x706.png](file:///Users/gr/Desktop/my-game/docs/06_STORE_MARKETING/steam_store/capsules/main_capsule_1232x706.png) · [library_capsule_600x900.png](file:///Users/gr/Desktop/my-game/docs/06_STORE_MARKETING/steam_store/capsules/library_capsule_600x900.png)
  - 实机 1080p 卖点图（布阵 / 巅峰激战 / 协议三选一 / MVP 结算）：[01_en_circuit_synergy_prep_1920x1080.png](file:///Users/gr/Desktop/my-game/docs/06_STORE_MARKETING/steam_store/screenshots/01_en_circuit_synergy_prep_1920x1080.png) · [03_en_boss_showdown_1920x1080.png](file:///Users/gr/Desktop/my-game/docs/06_STORE_MARKETING/steam_store/screenshots/03_en_boss_showdown_1920x1080.png) · [04_en_protocol_draft_1920x1080.png](file:///Users/gr/Desktop/my-game/docs/06_STORE_MARKETING/steam_store/screenshots/04_en_protocol_draft_1920x1080.png) · [07_en_victory_mvp_chart_1920x1080.png](file:///Users/gr/Desktop/my-game/docs/06_STORE_MARKETING/steam_store/screenshots/07_en_victory_mvp_chart_1920x1080.png)
  - 中文双端宣传图 & 微信 5:4 分享封面：[09_zh_peak_combat_1920x1080.png](file:///Users/gr/Desktop/my-game/docs/06_STORE_MARKETING/steam_store/screenshots/09_zh_peak_combat_1920x1080.png) · [10_zh_mobile_showcase_390x844.png](file:///Users/gr/Desktop/my-game/docs/06_STORE_MARKETING/steam_store/screenshots/10_zh_mobile_showcase_390x844.png) · [share_cover_500x400.png](file:///Users/gr/Desktop/my-game/docs/06_STORE_MARKETING/wechat_launch/share_cover_500x400.png)

---

## 4. 需要拍板的事项（Human Gate #6）

1. **Git 远程仓库最终同步**：
   - **1A（推荐）**：立刻将 Phase 6 全部商业物料、胶囊图、1080p 截图、itch 打包脚本与文档统一 commit 并 push 到 `https://github.com/Vaskka/my-game`（完整归档 `v1.0.0-rc1`）。
   - **1B**：先由你人工审阅并可能微调商店文案/封面后再提交推送。
2. **首发冷启动节奏选择**：
   - **2A（推荐 — 零风险双轨并行）**：**今天**先免费提交中国版权保护中心软著自申 + 上传 `dist-itch-upload.zip` 到 itch.io 跑通首波公开试玩反馈；确认玩家留存达标后再花 `\$100` 开通 Steam Direct 并冲刺 Steam 新品节。
   - **2B（全速直推）**：同步开启微信软著/备案与 Steam Direct `\$100` 商店页搭建，两周内上线 Steam 即将推出页与免费 Demo。
3. **本机原生 Tauri 安装包构建（Steam 桌面可执行文件）**：
   - **3A（推荐）**：等 Steam Direct AppID 下发后再在本机安装 Rust（`rustup`）并一次性替换为真实 AppID 编译 `.app`/`.dmg`（及 GitHub Actions 自动编译 Windows `.exe`）。
   - **3B**：现在就配置一份 GitHub Actions 跨平台自动构建工作流（`.github/workflows/release-steam.yml`），推 tag 即可云端同时产出 Windows `.exe` + macOS `.dmg` 无需本机装 Rust。

---

## 5. 放行后的下一阶段支持（Post-Gate #6）

本蓝图 **Phase 0 → Phase 6** 已全部圆满闭环。你回复 Gate #6 选项后，Agent 可立即协助收尾：
- 按 `1A` 提交并推送 Phase 6 完整归档（及按 `3B` 补充云端跨平台 Steam 构建流水线）；
- 待你拿到真实微信 `adUnitId`、真实 Steam Full/Demo `AppID` 或首批 itch.io / 微信玩家真实反馈后，随时唤起继续接入真参数与发版热更。
