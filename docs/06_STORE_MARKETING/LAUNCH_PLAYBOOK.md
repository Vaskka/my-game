# 《九格核心过载 / HEX-CORE: OVERCLOCK》低成本冷启动宣发手册与新品节排期表

> **核心策略**：不花一分钱买量！先用 **itch.io 网页公开试玩版** + **微信小游戏体验版** 零成本换取首批真实玩家反馈与口碑传播；再借「程序员 + AI 零美术纯代码单库双端开发」的天然话题性在技术/独立游戏社区打爆第一波自然流量，把 Steam 愿望单滚到 **3,000~7,000+** 后参加 **Steam 新品节（Next Fest）** 冲榜发售！

---

## 一、GitHub Pages 国内秒开镜像 + itch.io 公开试玩包上架指南（今天即可零成本双渠道上线）

### 0. GitHub Pages 自动化部署与内置漏斗/战绩反馈闭环
- **自动部署流水线**：仓库已内置 [`.github/workflows/deploy-pages.yml`](file:///Users/gr/Desktop/my-game/.github/workflows/deploy-pages.yml)，每次推送到 `main` 自动跑通 i18n/TS/Vitest 门禁并将零广告试玩包部署至 GitHub Pages（在 GitHub 仓库 `Settings → Pages → Source` 选 **`GitHub Actions`** 即可开启 `https://vaskka.github.io/my-game/`，国内 V2EX / 即刻 / 小红书 / 微信群点击直达）。
- **零隐私风险试玩漏斗 & 战绩反馈**：
  - 结算页内置 **`复制战绩码 / COPY BUILD`**（一键复制波次、积分、峰值 DPS、主力模块、随机种子与试玩链接，方便玩家直接贴到评论区晒图）与 **`试玩反馈 / FEEDBACK`**（自动预填玩家当前漏斗进度与战绩摘要跳转反馈页）；
  - 浏览器端自动维护本地漏斗摘要 `window.__HEX_FUNNEL__`（记录会话数、开局数、新手引导完成/跳过数、各波次突破分布、通关/战败数与复玩次数），并兼容可选的 `window.plausible` / `window.umami` / `window.__HEX_TELEMETRY_URL__` 匿名统计。

### 1. 一键构建与上传文件
- 运行命令：`npm run build:itch`
- 输出目录：[`packages/platform-web/dist-itch/`](file:///Users/gr/Desktop/my-game/packages/platform-web/dist-itch/)（纯相对路径 `./assets/`，零广告，总计仅 ~273 kB）
- 一键上传压缩包：[`packages/platform-web/dist-itch-upload.zip`](file:///Users/gr/Desktop/my-game/packages/platform-web/dist-itch-upload.zip)（仅 ~89 kB！）

### 2. itch.io 后台推荐配置
- **Kind of project**：`HTML`
- **Upload file**：直接上传 `dist-itch-upload.zip` 并勾选 **`This file will be played in the browser`**
- **Viewport dimensions**：`1280 × 720`（勾选 **`Mobile friendly`** + **`Fullscreen button`** + **`Automatically start on page load`**）
- **Cover Image**：上传 `docs/06_STORE_MARKETING/steam_store/capsules/header_capsule_920x430.png`（或 `main_capsule_1232x706.png`）
- **分享链接语言技巧**：
  - 发给海外 Reddit / X / itch.io 玩家：默认自动按浏览器语言进入英文（也可强制加 `?lang=en` 或 `?edition=steam_demo&lang=en` 体验 8 波 Demo）；
  - 发给国内 V2EX / 即刻 / 小红书玩家：直接分享 `?lang=zh-CN` 链接。

---

## 二、8 周双端协同冷启动排期表（零买量路线）

| 周期 | 核心里程碑 | 微信小游戏线（国内 IAA） | Steam 买断线（全球买断） | 关键验收 KPI |
| :--- | :--- | :--- | :--- | :--- |
| **Week 1** | **外部公开试玩 & 软著提交** | 提交中国版权保护中心免费软著自申；开放微信体验版给 30~50 位朋友/群友试玩 | 上架 **itch.io 网页公开试玩版**；发首轮 V2EX / 即刻 / 小红书 / Reddit 试玩征集贴 | 收集 ≥ 20 条真实玩家反馈，修复首 3 分钟流失点 |
| **Week 2** | **Steam 商店页搭建** | 根据首批玩家反馈打磨微信体验版细节；准备个人主体 ICP 备案材料 | 支付 Steam Direct `\$100` 开通 AppID（正式版 + 独立 Demo AppID）；上传本包全部胶囊图、8 张 1080p 截图、三语文案与 45 秒预告片 | Steam 商店页审核通过，状态变为 **Coming Soon（即将推出）** |
| **Week 3–4** | **第一波 Devlog 内容破圈** | 持续等待软著下证；同步在微信游戏圈/小红书发布动图预告预热 | 发布 B 站 / 小红书 / Reddit / X 开发日志（聚焦“零美术纯代码双端塔防”故事）并附 Steam 愿望单 + itch.io 试玩链接 | 累计愿望单达到 **500 – 1,500** |
| **Week 5** | **Steam 免费 Demo 正式上线** | 软著获批后立即发起 **微信小游戏 ICP 备案** | 上线 Steam 免费 Demo（`steam_demo`：W1–W8 + 8 模块 + 存档继承 + 通关愿望单按钮），联系中小型肉鸽/塔防 UP 主与 YouTuber（如 Olexa / Retromation / B站肉鸽主播）免费试玩 | Demo 中位游玩时长 **≥ 25 分钟**，愿望单突破 **2,500+** |
| **Week 6** | **报名并备战 Steam 新品节** | ICP 备案获批 → 提交微信小游戏 `1.0.0` 正式审核 | 按 Steam Next Fest 时间窗口报名（每年 2 月 / 6 月 / 10 月），准备新品节 2 场实机直播录播循环（OBS 推流） | Demo 零崩溃，Steam 评测前预热完毕 |
| **Week 7** | **微信上线 & 流量主变现 + Next Fest 冲榜** | **微信小游戏正式上线！** 引流破 100 UV 开通流量主 → 替换真实 `adUnitId` 上线 `1.0.1` 开启广告变现 | **Steam 新品节爆发期（7 天）**：每日追踪 Demo 玩家反馈并热更调优 | 微信次留目标 **≥ 22%**；Steam 愿望单冲刺 **5,000 – 7,000+** |
| **Week 8** | **Steam 正式版买断发售** | 微信持续自然裂变 + 创意小游戏申报冲刺 **70% 分成** | **Steam 正式版发售（`\$4.99 / ¥24`，首发 `-15%`）**；全平台同步发发售战报与感恩更新 | 首发 7 天达标 **50+ 好评（85%+ 特别好评）** 触发 Steam 推荐算法二轮放量 |

---

## 三、全平台低成本爆款宣发文案框架（可直接套用）

### 1. B 站（视频 / 专栏 — 强“独立开发逆袭 + 爽游画面”共鸣）
- **备选高点击标题**：
  1. `不会画画怎么办？我用纯代码写了款极简霓虹肉鸽塔防，连线瞬间全屏激光太解压了！`
  2. `【独立游戏开发】0 美术素材、300KB 包体！一个人如何用一套代码同时做出微信小游戏 + Steam 买断版？`
- **封面构图**：直接采用 `09_zh_peak_combat_1920x1080.png`（6 道霓虹激光交错暴击），左上角加超大醒目黄白撞色粗体字：`纯代码 0 美术` + `连线火力×3！`
- **视频前 15 秒钩子口播**：
  > “都说做独立游戏最贵的是美术，但如果你完全不会画画，还能做出一眼让人上头的游戏吗？先看这 5 秒实机——拖两个炮台合体，再把棱镜贴在它旁边，电路一亮，单发激光直接分裂清光全屏！这就是我用纯 Canvas 矢量代码写出来的《九格核心过载》……”
- **评论区置顶**：放 Steam 商店页愿望单链接 + itch.io 免费网页试玩链接（微信上线后补小游戏名称搜索引导）。

### 2. 小红书（图文 / 短实机录屏 — 极简美学 + 摸鱼爽感）
- **首图**：`10_zh_mobile_showcase_390x844.png`（竖屏激战图）或 `share_cover_500x400.png` + `09_zh_peak_combat_1920x1080.png` 拼图
- **标题**：`摸鱼停不下来😭 自己用纯代码做了款极简霓虹小塔防，免费能玩！`
- **正文框架**：
  ```text
  平时上班摸鱼想玩点不用动太多脑子但又很爽的策略小游戏，干脆自己动手做了一款！✨

  玩法超级简单，3 秒就懂：
  🔹 同级炮台拖在一起 = 合体升级（升到 3 级还会长出旋转光环！）
  🔹 辅助芯片贴在炮台上下左右 = 电路连线翻倍（激光变三道、闪电连劈一整屏！）
  🔹 每过一波肉鸽三选一，36 种强化随便配，一局 3~5 分钟超解压！

  零氪零广告的网页试玩版我放到主页/评论区啦，手机和电脑浏览器打开就能直接玩～
  大家试玩完欢迎疯狂吐槽哪里不顺手，我连夜改！🙏
  ```
- **高热度标签**：`#独立游戏 #游戏开发 #塔防游戏 #肉鸽游戏 #摸鱼小游戏 #极简美学 #steam游戏推荐`

### 3. 即刻 / V2EX（技术社区 — 强工程干货复盘，最容易获得首批高质量种子用户）
- **标题**：`[分享创造] 零美术素材、单代码库双端（微信小游戏 309KB + Steam Tauri 零广告）：我做了款纯 Canvas 2D 电路肉鸽塔防《九格核心过载》`
- **核心亮点大纲**（技术人最爱看、自发转发率最高）：
  1. **为什么选 Pure Canvas 2D + Monorepo？** 无引擎黑盒、零 DOM 依赖一套核心逻辑直接跑 Web / 微信小游戏 / Steam Tauri；
  2. **怎么用工程解决“不会画画”和“数值崩坏”？** 程序化矢量发光 + 运行时 Web Audio 4 层动态合成 BGM + 写无头仿真器跑了 **10 万局 AI 对战（0 崩溃 / 0 死锁）** 调平衡；
  3. **商业化克制设计**：微信个人主体纯 IAA（不碰版号、不塞强制弹窗），Steam 买断版编译期用常量物理剥离 100% 广告代码；
  4. **试玩链接 + 求拍砖**：放 itch.io 网页即玩链接 + GitHub / Steam 愿望单链接，诚恳邀请 V 友提 UX 和数值建议。

### 4. Reddit（`r/TowerDefense`、`r/roguelites`、`r/indiegaming`、`r/WebGames`）
> **发帖守则**：严禁硬广！用**实机 GIF / 15 秒实机视频**直接发 Media Post，把链接放到首条评论中，语气真诚谦逊：
- **Title**：`I built a minimalist geometric roguelite TD where snapping support chips into orthogonal grid slots rewires your turrets' lasers — Free playable browser demo!`
- **First Comment**：
  ```text
  Hey everyone! I'm a solo dev who can't draw sprites to save my life, so I leaned 100% into procedural Canvas 2D neon geometry and runtime Web Audio synth music.

  The core twist in HEX-CORE: OVERCLOCK:
  - Start on a compact 3×3 grid (expands to 5×5 as waves escalate)
  - Drag identical turrets together to merge up to Lv.4 mythic tiers
  - Snap Prism, Overclock, Capacitor, Relay, or Gravity chips onto orthogonal tiles to light up circuit traces and multiply nearby weapons
  - Draft from 36 build-defining protocols after every wave

  No ads, no sign-up, runs straight in your browser (also coming to Steam with a free Wave 1–8 Demo that carries your save over):
  - Play free in browser (itch.io): https://vaskka.itch.io/hex-core-overclock
  - Steam Page / Wishlist: [COMING SOON]

  Would genuinely love brutal feedback on early-wave pacing and turret readability!
  ```

### 5. X / Twitter（`#screenshotsaturday` / `#indiedev` 短视频串）
- **Post 1（附 12 秒无字高燃合体+连线激光视频）**：
  > `Zero image assets. Zero audio files. Just pure procedural Canvas 2D vectors & Web Audio synth.` ⚡
  >
  > `Drag turrets to merge. Wire orthogonal support chips. Watch one laser turn into a screen-clearing storm.`
  >
  > `Free browser playtest live now 👇`
  > `#indiedev #gamedev #towerdefense #roguelite #screenshotsaturday`
- **Post 2（跟评放链接）**：
  > `Play free on itch.io: https://vaskka.itch.io/hex-core-overclock`
  > `Wishlist on Steam: [LINK]`

---

## 四、上线前商业指标自检基线（KPI Benchmarks）

| 平台 | 核心指标 | 及格线（可持续优化） | 爆款起飞线（值得加码内容） |
| :--- | :--- | :---: | :---: |
| **微信小游戏（纯 IAA）** | 次日留存（D1） | `≥ 20%` | `≥ 30%` |
| **微信小游戏（纯 IAA）** | 激励视频人均观看次数 / 日 | `≥ 1.5 次` | `≥ 3.0 次` |
| **微信小游戏（纯 IAA）** | 激励视频千次展示收益（eCPM） | `¥25 – ¥45` | `¥50+` |
| **Steam（`\$4.99` 买断）** | Demo 中位游玩时长 | `≥ 20 分钟` | `≥ 35 分钟` |
| **Steam（`\$4.99` 买断）** | 发售前愿望单总量 | `≥ 3,000` | `≥ 7,000`（进新品热门榜单） |
| **Steam（`\$4.99` 买断）** | 玩家好评率 | `≥ 80%（特别好评）` | `≥ 90%（特别好评）` |
