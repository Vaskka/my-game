# 《九格核心过载》微信小游戏上线物料包与合规提审实操清单

> **当前真实主体与账号信息（已固化到工程配置）**：
> - **小游戏正式名称**：`九格核心过载`
> - **AppID**：`wx4aeb4234acfbba06`（已写入 [`packages/platform-wechat/project.config.json`](file:///Users/gr/Desktop/my-game/packages/platform-wechat/project.config.json)）
> - **主体类型**：个人主体（纯 IAA 激励视频变现，**严格零内购 IAP，无需游戏版号 ISBN**）
> - **主包构建产物**：[`packages/platform-wechat/dist/`](file:///Users/gr/Desktop/my-game/packages/platform-wechat/dist/)（实测总包约 **`309 kB`**，仅为 4 MB 主包上限的 **7.5%**，严格 0 DOM API）

---

## 一、微信公众平台（MP 后台）基础资料直贴版

### 1. 小游戏名称
`九格核心过载`

### 2. 小游戏头像 / Icon（已程序化生成，0 AI 版权风险）
- **后台直接上传文件**：[`docs/06_STORE_MARKETING/wechat_launch/avatar_144x144.png`](file:///Users/gr/Desktop/my-game/docs/06_STORE_MARKETING/wechat_launch/avatar_144x144.png)（`144×144` PNG，`23.43 kB`，严格圆形裁切安全区）
- **高清母版（游戏圈/宣传图备用）**：[`docs/06_STORE_MARKETING/wechat_launch/icon_512x512.png`](file:///Users/gr/Desktop/my-game/docs/06_STORE_MARKETING/wechat_launch/icon_512x512.png)（`512×512` PNG）
- **5:4 微信转发默认封面图**：[`docs/06_STORE_MARKETING/wechat_launch/share_cover_500x400.png`](file:///Users/gr/Desktop/my-game/docs/06_STORE_MARKETING/wechat_launch/share_cover_500x400.png)（`500×400` PNG，适配 `wx.shareAppMessage`）

### 3. 服务类目选择（提审前必选）
- 一级类目：`游戏`
- 二级类目：`策略` 或 `休闲`（建议优先选 **`策略`** 或 **`塔防`**，若个人主体下拉列表仅展示二级大类则选 `游戏 → 策略` / `休闲游戏`）

### 4. 小游戏简介（119 字符，严格 ≤ 120 字符限制）
> 拖放合体，连线翻倍，爽快守塔！《九格核心过载》是一款极简科幻风肉鸽塔防：从3×3九格起步扩建至5×5芯片矩阵，自由搭配12种炮台与36项强化协议，正交连线触发分裂激光与连锁闪电，更有16项永久科技与每日挑战，单手三分钟上头！

### 5. 微信搜索标签 / 关键词建议（最多 5~10 个）
`塔防`、`肉鸽`、`合成`、`策略`、`单机`、`极简`、`科幻`、`激光`、`休闲`、`守塔`

---

## 二、微信主动/被动分享裂变文案库（5:4 卡片配图）

> 当前代码已在 [`packages/platform-wechat/src/wechatAdapter.ts`](file:///Users/gr/Desktop/my-game/packages/platform-wechat/src/wechatAdapter.ts) 中自动截取 **Canvas 5:4 实机战绩图** 并绑定被动转发（右上角 `...` 转发与朋友圈分享）。以下 5 套高点击率文案可直接用于运营轮换或游戏圈置顶帖：

| 场景 | 分享标题文案（建议 ≤ 24 字，避免微信折叠） | 适用触发点 |
| :--- | :--- | :--- |
| **默认被动转发** | `把棱镜贴在激光旁边，火力直接翻 3 倍！敢来破我的记录吗？` | 右上角「转发给朋友」 |
| **第 6 / 12 波高分炫耀** | `刚打到第 {wave} 波，战力飙到 {dps}！这九格连线太上头了` | 结算页「炫耀战绩」按钮 |
| **每日挑战约战** | `今日芯片种子我打了 {score} 分，不服来同题 PK！` | 每日挑战结算页 |
| **惜败求救裂变** | `第 12 波 Boss 就差一丝血！谁懂怎么摆 5×5 连线最猛？` | 战败结算页 |
| **微信游戏圈首帖** | `【实机】自己做的极简肉鸽塔防上线了！3×3 摆炮台连线清屏` | 微信游戏圈（累计 5 帖可辅助开通流量主） |

---

## 三、激励视频广告位对接与实测清单（纯 IAA 变现核心）

当微信小游戏上线且满足流量主门槛（现行规则：**累计独立访客 UV > 100**，或在微信游戏圈持续发布官方内容达标即可一键申请）后，在 MP 后台「推广 → 流量主 → 广告管理」创建 **1~4 个激励视频广告位**，将生成的真实 `adunit-xxxxxxxxxxxxxxxx` 填入 [`packages/platform-wechat/src/wechatAdapter.ts`](file:///Users/gr/Desktop/my-game/packages/platform-wechat/src/wechatAdapter.ts) 顶部 `WechatAdUnitConfig`（抖音端同步填入 [`packages/platform-douyin/src/douyinAdapter.ts`](file:///Users/gr/Desktop/my-game/packages/platform-douyin/src/douyinAdapter.ts) `DouyinAdUnitConfig`），然后执行 `npm run build:wechat:ads`（抖音执行 `npm run build:douyin:ads`）：

| 代码配置键名 (`AdUnitConfig`) | 触发场景与玩家价值 | 频次与防骚扰保护 |
| :--- | :--- | :--- |
| `double_chips` | 胜利/战败结算页点击「结算芯片 ×2 (+⚡N)」翻倍研究芯片（加速点亮 16 节点永久科技树，最高转化核心位） | **每局严格限 1 次**（`adChipsDoubled` 幂等防刷），仅结算自愿点击 |
| `expand_grid` | 布阵期免金币立刻解锁 2 个相邻外圈矩阵格 | **每局限 3 次**，内置请求防连点锁 |
| `take_all_protocols` | 波次结算三选一协议时「看视频 3 条协议全都要」 | **每局限 2 次**，看完完整回调 `isEnded === true` 才发奖 |
| `revive_core` | 基地归零时观看激励视频满血复活并清空当前普通敌群 | **每局严格限 1 次**，明确展示文案，严禁诱导误点 |

> **合规红线检查（微信审核必查）**：
> - 严禁强制弹窗广告、严禁假关闭按钮、严禁未完整看完视频就发奖（当前代码已严格校验 `res.isEnded`）；
> - 严禁任何引导充值/加群转账/二维码收款文字（全工程已确保纯单机零 IAP）。

---

## 四、《用户隐私保护指引》最小化声明配置（MP 后台设置 → 基本设置）

因为《九格核心过载》是**纯净单机离线小游戏**，不收集手机号、不读取通讯录、不获取定位、不要求强制登录微信头像昵称，因此在 MP 后台《小程序用户隐私保护指引》中只需做**极简声明**即可秒过审核：

1. **是否收集用户个人信息**：选择 **「否（不收集除微信基础运行缓存外的任何用户隐私信息）」**（若勾选收集，仅需极简说明「本地存储游戏存档数据，不上传第三方服务器」）；
2. **实际调用的微信 API 清单（全量透明核对）**：
   - `wx.createCanvas` / `wx.getSystemInfoSync` / `wx.getMenuButtonBoundingClientRect`（画布渲染与安全区避让）
   - `wx.getStorageSync` / `wx.setStorageSync`（本地存档与设置持久化）
   - `wx.createWebAudioContext`（程序化音效合成）
   - `wx.createRewardedVideoAd`（官方激励视频广告组件）
   - `wx.shareAppMessage` / `wx.onShareAppMessage` / `wx.showShareMenu`（玩家主动点击转发分享）
3. **无任何外网域名请求**：无需配置 `request` 合法域名（`0` 后端服务器成本！）。

---

## 五、个人主体上架 4 步实操路线图（软著 → 备案 → 提审 → 流量主）

> **并行加速技巧**：**软著自申（免费）** 与 **小游戏开发完善** 可完全并行；拿到软著电子证书当天即可发起 **微信小游戏 ICP 备案**，零中介费总成本为 **￥0**！

### Step 1：中国版权保护中心免费自申计算机软件著作权（约 30~45 工作日，费用 ￥0）
1. 注册并实名认证 **中国版权保护中心官网**（`https://www.ccopyright.com.cn`）个人账号；
2. 点击「我要登记 → R11 计算机软件著作权登记申请」：
   - **软件全称**：`九格核心过载游戏软件`（版本号：`V1.0`）
   - **开发方式**：独立开发；**发表状态**：未发表
   - **编程语言**：TypeScript / JavaScript；**源程序量**：见 [`SOURCE_CODE_60_PAGES.txt`](file:///Users/gr/Desktop/my-game/docs/06_STORE_MARKETING/wechat_copyright/SOURCE_CODE_60_PAGES.txt) 头部统计（约 13,000+ 行有效代码）
3. **直接上传本项目已自动生成的合规附件**（导出为 PDF 后上传）：
   - **程序鉴别材料（前 30 页 + 后 30 页，每页 50 行，共 3,000 行）**：[`docs/06_STORE_MARKETING/wechat_copyright/SOURCE_CODE_60_PAGES.txt`](file:///Users/gr/Desktop/my-game/docs/06_STORE_MARKETING/wechat_copyright/SOURCE_CODE_60_PAGES.txt)
     > 转 PDF 小技巧：用 Word / Pages / WPS 打开，设置宋体/等宽 `10pt`、固定行距保证每页恰好 50 行，页眉居中加注 `九格核心过载游戏软件 V1.0`，页脚右对齐加注页码 `1/60`~`60/60`。
   - **文档鉴别材料（软件说明书）**：[`docs/06_STORE_MARKETING/wechat_copyright/SOFTWARE_MANUAL.md`](file:///Users/gr/Desktop/my-game/docs/06_STORE_MARKETING/wechat_copyright/SOFTWARE_MANUAL.md)（插入 `docs/06_STORE_MARKETING/steam_store/screenshots/09_zh_peak_combat_1920x1080.png` 与 `10_zh_mobile_showcase_390x844.png` 两张清晰中文实机截图后导出 PDF，页数建议 15~25 页）。
4. 全程线上签章提交，坐等电子版《计算机软件著作权登记证书》下发。

### Step 2：微信小游戏 ICP 备案（约 7~20 工作日，费用 ￥0）
1. 在微信公众平台 MP 后台 →「设置 → 小程序备案 → 去备案」；
2. 填写个人身份证信息、手机号短信核验、人脸识别核身，上传个人承诺书；
3. 微信初审（1~2 天）后自动提交省管局终审（约 7~15 工作日），注意接听工信部核验短信并在 24 小时内回填验证码。

### Step 3：微信开发者工具上传提审（约 1~3 工作日）
1. 运行 `npm run build:wechat` 生成最新产物 [`packages/platform-wechat/dist/`](file:///Users/gr/Desktop/my-game/packages/platform-wechat/dist/)；
2. 用「微信开发者工具」导入该目录（自动读取 AppID `wx4aeb4234acfbba06`）→ 真机扫码预览过一遍：
   - 标题页 → 新手 3 步引导 → 第 1~3 波战斗 → 暂停/重开确认弹窗 → 协议三选一 → 设置切换音效/语言；
3. 点击右上角「上传」版本号 `1.0.0` → 进入 MP 后台「版本管理」→ 填好《软著证书编号》与《自审自查报告》（勾选纯单机/无内购/无版号需求）→ 提交审核。

### Step 4：正式发布与开通流量主变现
1. 审核通过点击「发布上线」；
2. 同步发朋友群 + 即刻/小红书/V2EX/微信游戏圈引流首批 **100+ 真实玩家 UV**；
3. UV 达标后在 MP 后台一键开通 **流量主** → 创建激励视频广告位 → 填入真实 `adUnitId` → `npm run build:wechat` 上传 `1.0.1` 热更新上线，即可正式开始广告分账（个人主体常规 50%，若后续获评「微信创意小游戏」分成提升至 **70%**，腾讯按月自动代扣个税并打款至绑定银行卡）。
