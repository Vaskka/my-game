# 《九格核心过载游戏软件 V1.0》软件设计与使用说明书（软著申报初稿）

> **申报软著全称**：九格核心过载游戏软件  
> **版本号**：V1.0  
> **开发完成日期**：2026 年 12 月  
> **运行环境**：微信小游戏运行环境（基础库 3.3.5+，iOS / Android）及桌面端（Windows / macOS）  
> **开发语言与引擎**：TypeScript 5.8 + 纯 HTML5/WeChat Canvas 2D 矢量渲染引擎 + 程序化 Web Audio 合成音频（零第三方美术与音频版权素材）  
> **有效源代码统计**：总计 **13765 行**（已去空行与注释），代码鉴别材料提取方式：**前 30 页（1,500 行）+ 后 30 页（1,500 行），共 60 页（源有效代码总计 13765 行）**

---

## 1. 软件概述与设计目标

《九格核心过载游戏软件 V1.0》（简称“九格核心过载”）是一款面向移动端与桌面端的策略电路构筑类单机塔防软件。软件采用**零外部位图/音效资产依赖**的纯程序化几何图形渲染与实时音频合成架构，将核心逻辑层（`@my-game/core`）、纯 Canvas 2D 渲染引擎层（`@my-game/engine`）与微信小游戏平台适配层（`@my-game/platform-wechat`）严格分层解耦。

用户在一块初始 3×3（最高可扩展至 5×5）的电路矩阵棋盘中部署、拖拽合成、并排连线 12 种功能各异的攻防与辅助模块，借助中心主核与相邻模块的电路乘区机制抵御 12 波敌潮及 5 位机制首领，并在每波间隙从 36 项过载协议中构筑多流派协同体系。

---

## 2. 系统总体架构与模块划分

```mermaid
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
```

### 核心源文件清单（有效代码行统计）

| 模块路径 | 有效代码行数 | 核心功能说明 |
| :--- | :---: | :--- |
| `packages/core/src/game/catalog.ts` | 888 | 12 模块、36 协议、16 敌军与科技树数值定义 |
| `packages/core/src/game/engine.ts` | 2288 | 确定性波次战斗、模块合成与状态转移内核 |
| `packages/core/src/game/i18n.ts` | 1358 | 多语言 UI 与内容词条本地化 |
| `packages/core/src/game/i18nContent.ts` | 503 | 多语言 UI 与内容词条本地化 |
| `packages/core/src/game/index.ts` | 6 | 核心基础数据结构与辅助算法 |
| `packages/core/src/game/meta.ts` | 284 | 3 存档槽序列化、16 节点科技树、图鉴与 20 成就 |
| `packages/core/src/game/synergy.ts` | 564 | 5×5 棋盘四邻连线与中继转发协同算法 |
| `packages/core/src/game/types.ts` | 395 | 核心基础数据结构与辅助算法 |
| `packages/core/src/helloWorld.ts` | 308 | 核心基础数据结构与辅助算法 |
| `packages/core/src/index.ts` | 41 | 核心基础数据结构与辅助算法 |
| `packages/core/src/platform.ts` | 153 | 核心基础数据结构与辅助算法 |
| `packages/core/src/rng.ts` | 46 | 核心基础数据结构与辅助算法 |
| `packages/engine/src/canvas.ts` | 140 | 核心基础数据结构与辅助算法 |
| `packages/engine/src/easing.ts` | 24 | 核心基础数据结构与辅助算法 |
| `packages/engine/src/helloWorldApp.ts` | 447 | 核心基础数据结构与辅助算法 |
| `packages/engine/src/hexcore/hexCoreApp.ts` | 3418 | Canvas 2D 主循环、拖拽交互、新手引导与全界面绘制 |
| `packages/engine/src/hexcore/index.ts` | 24 | 核心基础数据结构与辅助算法 |
| `packages/engine/src/hexcore/layout.ts` | 395 | 竖屏/横屏/安全区自适应布局计算器 |
| `packages/engine/src/hexcore/metaModals.ts` | 663 | 科技树、图鉴、成就与音画设置弹窗 |
| `packages/engine/src/hexcore/shapes.ts` | 836 | 纯矢量几何模块、敌军、电路脉冲与光束特效绘制 |
| `packages/engine/src/index.ts` | 25 | 核心基础数据结构与辅助算法 |
| `packages/engine/src/loop.ts` | 63 | 核心基础数据结构与辅助算法 |
| `packages/engine/src/ui.ts` | 219 | 核心基础数据结构与辅助算法 |
| `packages/platform-wechat/src/game.ts` | 8 | 微信小游戏 Canvas/触摸/存档/激励视频/分享适配 |
| `packages/platform-wechat/src/wechatAdapter.ts` | 549 | 微信小游戏 Canvas/触摸/存档/激励视频/分享适配 |
| `packages/platform-wechat/src/wxTypes.ts` | 120 | 微信小游戏 Canvas/触摸/存档/激励视频/分享适配 |

---

## 3. 主要功能模块与操作流程说明

### 3.1 主界面与多槽存档管理
1. 启动软件后进入标题大厅，顶部提供 **3 个独立存档槽（存档槽 1 / 2 / 3）**，自动读写本地持久化存储。
2. 中央提供 **过载难度选择器（A0 标准 ~ A4 终极过载）**、**启动核心矩阵**主按钮、**继续中断进度**按钮与**每日同种子挑战**入口。
3. 底部功能栏集成 **局外永久科技树（16 节点）**、**核心图鉴（12 模块 + 36 协议 + 16 敌军）**、**生涯成就（20 项）** 以及 **音频/手感/5国语言设置**。

> **参考界面截图（提交 Word 版时直接插入对应 PNG）**：  
> - 竖屏主界面：`packages/platform-web/artifacts/phase4/mobile_390x844_01_title.png`  
> - 横屏主界面：`packages/platform-web/artifacts/phase4/desktop_1280x800_01_title.png`

### 3.2 备战布阵、拖拽合体与四邻连线
1. **首次启动 3 步零弹窗引导**：系统自动高亮推荐合成目标与连线位，通过动态指引箭头帮助用户在 10 秒内掌握“同名合体”与“辅助相邻连线”。
2. **模块补给站**：每波提供 3 张随机模块卡，支持一键点击或拖拽部署至高亮格位，支持单卡**锁定保留**与波次内首次**免费刷新**。
3. **四邻电路协同**：中心主核自动为上下左右相邻武器提供 +20% 攻速；辅助模块（折射棱镜、超频线圈、储能电容、聚能放大器、中继节点、护盾发生器）紧邻武器时实时生成发光能量导线并在中点标注数值增益。
4. **同名升阶合体**：将两个同名同阶模块拖放重叠即可升阶（LV.1 → LV.2 → LV.3 → 神话 LV.4），并触发全屏微震与光环粒子反馈。

> **参考界面截图**：  
> - 竖屏备战与引导：`packages/platform-web/artifacts/phase4/mobile_390x844_02_prep_guide.png`  
> - 横屏备战棋盘与监视器：`packages/platform-web/artifacts/phase4/desktop_1280x800_02_prep_guide.png`

### 3.3 实时自动战斗与波次协议三选一
1. 点击**启动第 N 波**后，敌军沿预告方向蜂拥逼近，矩阵内所有炮台按射程、攻速与协同乘区自动索敌开火；右上角支持 **1x / 2x 变速**、**暂停设置**与**重开**。
2. 第 4 / 8 / 12 波将出现机制首领（过载母核、壁垒重甲、虚空双子等），顶部显示独立双层血条与护盾条，并激活危险边缘氛围光效。
3. 每波清场后弹出**过载协议三选一**界面，用户可挑选 1 项强力构筑协议，或通过激励视频（微信小游戏版）/ 过载契约（桌面版）一次性获取全部 3 项协议。

> **参考界面截图**：  
> - 竖屏激战画面：`packages/platform-web/artifacts/phase4/mobile_390x844_03_combat.png`  
> - 协议三选一弹窗：`packages/platform-web/artifacts/phase4/mobile_390x844_04_draft.png`

### 3.4 局外成长系统、设置与结算统计
1. **科技树 / 图鉴 / 成就弹窗**：支持分页浏览与芯片永久升级，实时同步存档。
2. **音频、手感与多语言设置弹窗**：支持全局静音、动态合成 BGM 音量（5 档）、SFX 音效音量（5 档试音）、震屏强度（关闭/柔和/标准）以及 5 国语言（简体中文 / 繁体中文 / English / 日本語 / 한국어）即时切换。
3. **结算仪式与 MVP 伤害柱状图**：通关或失守后展示本局勋章、芯片奖励与排名前 4 的 MVP 模块伤害占比柱状图。

> **参考界面截图**：  
> - 科技树弹窗：`packages/platform-web/artifacts/phase4/mobile_390x844_05_tech_modal.png`  
> - 图鉴弹窗：`packages/platform-web/artifacts/phase4/mobile_390x844_06_codex_modal.png`  
> - 成就弹窗：`packages/platform-web/artifacts/phase4/mobile_390x844_07_achievements_modal.png`  
> - 设置弹窗：`packages/platform-web/artifacts/phase4/mobile_390x844_08_settings_modal.png`  
> - 结算与 MVP 伤害图：`packages/platform-web/artifacts/phase4/mobile_390x844_09_victory_mvp.png`

---

## 4. 数据安全、隐私合规与变现说明

1. **纯单机本地存储**：软件不收集任何用户手机号、身份证号或通讯录隐私数据，所有游戏存档与设置偏好仅保存在本机微信客户端隔离缓存中。
2. **纯激励广告合规（零内购）**：微信小游戏版不包含任何充值支付接口；仅在“扩容棋盘 / 协议全拿 / 残局满血复活”3 个自愿节点提供激励视频广告，含防连点互斥、单局频次上限与加载失败无卡死降级机制。

---

## 5. 软著线上填报核对清单（中国版权保护中心）

- [ ] 将 `SOURCE_CODE_60_PAGES.txt` 导入 Word/WPS，设置 **宋体 五号、固定行距 13pt、页眉写“九格核心过载游戏软件 V1.0”并右上角标注页码**，导出为 60 页 PDF。
- [ ] 将本 `SOFTWARE_MANUAL.md` 转为 Word/PDF，并在第 3 节对应位置插入上述 `artifacts/phase4/*.png` 实机截图（确保截图内软件名称与申请表完全一致，不含未脱敏水印或英文测试字样）。
- [ ] 在中国版权保护中心官网（ccopyright.com.cn）填写软件全称、版本号 `V1.0`、开发完成日期、源码行数（`13765` 行）并上传两份 PDF。
