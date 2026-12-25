import { COMPILE_ALLOW_ADS, type EditionType, type LocaleCode } from '../platform.js';
import {
  ACHIEVEMENT_CATALOG,
  ASCENSION_CATALOG,
  ENEMY_CATALOG,
  MODULE_CATALOG,
  PROTOCOL_CATALOG,
  TECH_TREE_CATALOG,
} from './catalog.js';
import {
  ACHIEVEMENT_I18N,
  ASCENSION_I18N,
  ENEMY_I18N,
  MODULE_I18N,
  PROTOCOL_I18N,
  TECH_I18N,
} from './i18nContent.js';
import type { EnemyKind, ModuleKind, TechBranch } from './types.js';

export const SUPPORTED_LOCALES: readonly LocaleCode[] = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko'];

export const LOCALE_LABELS: Readonly<Record<LocaleCode, string>> = {
  'zh-CN': '简中',
  'zh-TW': '繁中',
  en: 'EN',
  ja: '日本語',
  ko: '한국어',
};

export interface UiStrings {
  readonly gameTitle: string;
  readonly gameSubtitleFull: string;
  readonly gameSubtitleDemo: string;
  readonly slotLabel: string;
  readonly titlePrismTag: string;
  readonly titleLaserTag: string;
  readonly ascUnlocked: string;
  readonly ascDemoLock: string;
  readonly btnStartRun: string;
  readonly btnContinueWave: string;
  readonly btnNoContinue: string;
  readonly btnDailyChallenge: string;
  readonly btnTech: string;
  readonly btnCodex: string;
  readonly btnAch: string;
  readonly titleRecord: string;
  readonly btnSettings: string;
  readonly btnSettingsMuted: string;
  readonly topWave: string;
  readonly topWaveShort: string;
  readonly topEndless: string;
  readonly topShield: string;
  readonly topShieldShort: string;
  readonly topDps: string;
  readonly topScoreKills: string;
  readonly topBtnSettings: string;
  readonly topBtnMuted: string;
  readonly topBtnRestart: string;
  readonly coreLabel: string;
  readonly incomingLabel: string;
  readonly hintMerge: string;
  readonly hintLinkSlot: string;
  readonly hintBuffSlot: string;
  readonly hintNeedWeapon: string;
  readonly hintPutHere: string;
  readonly badgeMergeShort: string;
  readonly badgeMergeFull: string;
  readonly badgeSwap: string;
  readonly badgePlace: string;
  readonly badgeCoreSpeed: string;
  readonly inspectorTitle: string;
  readonly inspectorEmptyTitle: string;
  readonly inspectorTip1: string;
  readonly inspectorTip2: string;
  readonly inspectorTip3: string;
  readonly inspectorActiveProtocols: string;
  readonly inspectorNoProtocols: string;
  readonly inspectorBreakerReady: string;
  readonly inspectorBreakerUsed: string;
  readonly inspectorClickToPlace: string;
  readonly shopTitle: string;
  readonly shopBossWarn: string;
  readonly shopLaneHint: string;
  readonly shopContractWarn: string;
  readonly shopDeployed: string;
  readonly shopLock: string;
  readonly shopKeep: string;
  readonly btnExpandSteam: string;
  readonly btnExpandShort: string;
  readonly btnRerollFree: string;
  readonly btnRerollCost: string;
  readonly btnRerollFreeShort: string;
  readonly btnSellActive: string;
  readonly btnSellIdle: string;
  readonly btnSellShort: string;
  readonly btnProtocolsShort: string;
  readonly btnStartWave: string;
  readonly btnStartWaveShort: string;
  readonly btnInCombat: string;
  readonly btnInCombatShort: string;
  readonly ctxSummary: string;
  readonly ctxSelectedShop: string;
  readonly guideStep1: string;
  readonly guideStep2: string;
  readonly guideStep3: string;
  readonly guideSkip: string;
  readonly guideDirRight: string;
  readonly guideDirBottom: string;
  readonly mobileProtocolsHeader: string;
  readonly mobileProtocolsEmpty: string;
  readonly draftTitle: string;
  readonly draftSubtitle: string;
  readonly draftOverloadBtn: string;
  readonly endVictoryTitle: string;
  readonly endDemoClearTitle: string;
  readonly endGameOverTitle: string;
  readonly endDemoTeaser: string;
  readonly endBadgeFlawless: string;
  readonly endBadgeMythic: string;
  readonly endBadgeDaily: string;
  readonly endBadgeChips: string;
  readonly endStatWaveKills: string;
  readonly endStatScoreDmg: string;
  readonly endMvpTitle: string;
  readonly endBtnEndless: string;
  readonly endBtnWishlist: string;
  readonly endBtnPlayAgain: string;
  readonly endBtnTitle: string;
  readonly endBtnTitleShort: string;
  readonly endBtnShareNative: string;
  readonly endBtnCopyReport: string;
  readonly endBtnCopied: string;
  readonly endBtnFeedback: string;
  readonly shareSummaryTemplate: string;
  readonly modalClose: string;
  readonly modalPrev: string;
  readonly modalNext: string;
  readonly modalPage: string;
  readonly techHeader: string;
  readonly techNextNode: string;
  readonly techMaxed: string;
  readonly techBtnUpgrade: string;
  readonly techBtnMaxed: string;
  readonly codexHeader: string;
  readonly codexTabModules: string;
  readonly codexTabProtocols: string;
  readonly codexTabEnemies: string;
  readonly codexCostTag: string;
  readonly codexUnseen: string;
  readonly codexDemoLocked: string;
  readonly codexProtoSeen: string;
  readonly codexProtoUnseen: string;
  readonly codexEnemyStat: string;
  readonly achHeader: string;
  readonly achUnlocked: string;
  readonly achReward: string;
  readonly settingsTitle: string;
  readonly settingsMasterAudio: string;
  readonly settingsSoundOn: string;
  readonly settingsSoundOff: string;
  readonly settingsBgmTitle: string;
  readonly settingsBgmSub: string;
  readonly settingsSfxTitle: string;
  readonly settingsSfxSub: string;
  readonly settingsShakeTitle: string;
  readonly settingsShakeOff: string;
  readonly settingsShakeLow: string;
  readonly settingsShakeStd: string;
  readonly settingsLangTitle: string;
  readonly settingsLangSub: string;
  readonly settingsFooter: string;
  readonly volOff: string;
  readonly branchFirepower: string;
  readonly branchEconomy: string;
  readonly branchShield: string;
  readonly branchEngineering: string;
  readonly catWeapon: string;
  readonly catSupport: string;
  readonly catEcon: string;
  readonly editionWechat: string;
  readonly editionSteamFull: string;
  readonly editionSteamDemo: string;
  readonly editionWeb: string;
  readonly inspSell: string;
  readonly inspDmgRate: string;
  readonly inspMultiCrit: string;
  readonly inspEstDps: string;
  readonly inspBankYield: string;
  readonly inspCapCharge: string;
  readonly inspLinked: string;
  readonly bossShieldTag: string;
  readonly btnRerollCostShort: string;
  readonly badgeMergeTier: string;
  readonly restartConfirmTitle: string;
  readonly restartConfirmBody: string;
  readonly restartConfirmCancel: string;
  readonly restartConfirmOk: string;
}

export const UI_TEXT: Readonly<Record<LocaleCode, UiStrings>> = {
  'zh-CN': {
    gameTitle: '九格核心过载',
    gameSubtitleFull: '合体炮台 • 连线翻倍 • 爽快守塔',
    gameSubtitleDemo: '免费试玩 • 前 8 波战役 × 2 大首领 • 存档可继承',
    slotLabel: '存档槽 {n}',
    titlePrismTag: '棱镜 [辅助]',
    titleLaserTag: '激光 [武器]',
    ascUnlocked: '{name} (A0~A{max})',
    ascDemoLock: '{name} (试玩版)',
    btnStartRun: '开始游戏',
    btnContinueWave: '继续第 {w} 波',
    btnNoContinue: '暂无中断进度',
    btnDailyChallenge: '每日挑战',
    btnTech: '科技 ({cur}/16)',
    btnCodex: '图鉴 ({cur}/12)',
    btnAch: '成就 ({cur}/20)',
    titleRecord: '芯片 ⚡{chips} • 最高 {wave} 波 • 最高分 {score} • 通关 {runs} 次',
    btnSettings: '设置',
    btnSettingsMuted: '设置 (静音)',
    topWave: '第 {w}/{max} 波',
    topWaveShort: '{w}/{max}波',
    topEndless: '无尽 {w}波',
    topShield: '血量 {hp}/{max}',
    topShieldShort: '♥ {hp}/{max}',
    topDps: '战力 {dps}',
    topScoreKills: '分数 {score} • 击破 {kills}',
    topBtnSettings: '设置',
    topBtnMuted: '静音',
    topBtnRestart: '重开',
    coreLabel: '基地',
    incomingLabel: '敌人来袭',
    hintMerge: '可合体!',
    hintLinkSlot: '连线位',
    hintBuffSlot: '增幅位',
    hintNeedWeapon: '放炮台旁',
    hintPutHere: '放这里!',
    badgeMergeShort: '★合体',
    badgeMergeFull: '★可合体!',
    badgeSwap: '换位',
    badgePlace: '放置',
    badgeCoreSpeed: '+20%速',
    inspectorTitle: '玩法速查',
    inspectorEmptyTitle: '点选炮台查看连线与属性',
    inspectorTip1: '① 同名叠加 → 合体升级',
    inspectorTip2: '② 辅助放旁边 → 连线翻倍',
    inspectorTip3: '③ 紧邻基地 → 攻速 +20%',
    inspectorActiveProtocols: '已选强化 ({n})',
    inspectorNoProtocols: '每过 1 波可三选一强力技能',
    inspectorBreakerReady: '● 残血护盾清场：就绪',
    inspectorBreakerUsed: '○ 残血护盾清场：已用',
    inspectorClickToPlace: '点高亮格直接放置或合体',
    shopTitle: '炮台商店',
    shopBossWarn: '警告：第 {w} 波首领 BOSS 登场！',
    shopLaneHint: '第 {w} 波敌人从 {lanes} 个方向来袭',
    shopContractWarn: '高压扩容：下波敌血 ×{mult}',
    shopDeployed: '已放置',
    shopLock: '已锁',
    shopKeep: '锁',
    btnExpandSteam: '扩2格 (敌血+15%, 余{n})',
    btnExpandShort: '扩2格({n})',
    btnRerollFree: '免费换一批',
    btnRerollCost: '换一批 ⚡{cost}',
    btnRerollFreeShort: '免费刷新',
    btnSellActive: '出售 (+75%)',
    btnSellIdle: '拖来出售',
    btnSellShort: '出售',
    btnProtocolsShort: '强化({n})',
    btnStartWave: '开战！第 {w} 波',
    btnStartWaveShort: '开战！(第{w}波)',
    btnInCombat: '第 {w} 波激战中...',
    btnInCombatShort: '激战中...',
    ctxSummary: '战力 {dps} • 分数 {score}',
    ctxSelectedShop: '点高亮格子放置「{name}」',
    guideStep1: '① 把{dir}「激光」拖到场上「激光」→ 合体升级！',
    guideStep2: '② 把「棱镜」放到激光旁边 → 变双发激光！',
    guideStep3: '③ 战力飙升({dps})！点「开战」自动打怪！',
    guideSkip: '跳过',
    guideDirRight: '右侧',
    guideDirBottom: '下方',
    mobileProtocolsHeader: '已选强化（点击关闭）',
    mobileProtocolsEmpty: '通关第 1 波后即可三选一强力技能。',
    draftTitle: '第 {w} 波通关！选 1 个强化',
    draftSubtitle: '点击卡片或按 [1] [2] [3] 立刻生效',
    draftOverloadBtn: '扣 25% 血上限 → 3 个全拿！(余 {n})',
    endVictoryTitle: '核心净化 • 战役通关!',
    endDemoClearTitle: '免费试玩版通关 • 第 8 波首领击破!',
    endGameOverTitle: '护盾击穿 • 矩阵过载失守',
    endDemoTeaser: '正式版解锁 W9–W12、12 模块、A1–A4 与无尽模式（存档无缝继承）',
    endBadgeFlawless: '★ 无伤熔断',
    endBadgeMythic: '★ 神话LV.4',
    endBadgeDaily: '★ 每日挑战',
    endBadgeChips: '⚡+{n} 芯片',
    endStatWaveKills: '抵达波次：第 {w} 波  •  击破敌军：{kills}',
    endStatScoreDmg: '最终积分：{score}  •  总输出：{dmg}',
    endMvpTitle: 'MVP 模块伤害构成',
    endBtnEndless: '挑战无尽过载模式（Wave 13+）',
    endBtnWishlist: '★ 加入 Steam 愿望单（完整版立享）',
    endBtnPlayAgain: '再来一局 [SPACE]',
    endBtnTitle: '返回主页（升级科技树 / 图鉴）',
    endBtnTitleShort: '返回主页',
    endBtnShareNative: '★ 炫耀战绩',
    endBtnCopyReport: '复制战绩码',
    endBtnCopied: '✓ 已复制战绩',
    endBtnFeedback: '试玩反馈',
    shareSummaryTemplate: '⚡《九格核心过载》第{w}波({res}) • 积分{score} • 峰值战力{dps} • 主力:{mvp} • 种子#{seed}',
    modalClose: '关闭',
    modalPrev: '◀ 上一页',
    modalNext: '下一页 ▶',
    modalPage: '第 {cur} / {total} 页',
    techHeader: '局外永久科技树  •  可用研究芯片 ⚡{chips}',
    techNextNode: '下一阶【{name}】：{desc}',
    techMaxed: '已升至满级（全部永久增益生效）',
    techBtnUpgrade: '升级 ⚡{cost}',
    techBtnMaxed: '已满级',
    codexHeader: '核心图鉴 ({m}/12模块 • {p}/36协议 • {e}/16敌)',
    codexTabModules: '模块 (12)',
    codexTabProtocols: '协议 (36)',
    codexTabEnemies: '敌军 (16)',
    codexCostTag: '造价 ⚡{cost} • {role}',
    codexUnseen: ' • 未部署',
    codexDemoLocked: ' • 正式版解锁',
    codexProtoSeen: '已收录 • 上限×{max}',
    codexProtoUnseen: '未激活 • 上限×{max}',
    codexEnemyStat: '基础血 {hp}{shield} • 赏金⚡{reward}',
    achHeader: '生涯成就 ({cur}/20)  •  芯片 ⚡{chips}',
    achUnlocked: '已解锁 (+{n}芯片)',
    achReward: '奖励 +{n}芯片',
    settingsTitle: '音频、手感与语言设置',
    settingsMasterAudio: '全局音频输出',
    settingsSoundOn: '声音开启',
    settingsSoundOff: '已静音',
    settingsBgmTitle: '动态合成音乐 (BGM)',
    settingsBgmSub: '{pct}% • 自适应切层',
    settingsSfxTitle: '打击与合体音效 (SFX)',
    settingsSfxSub: '{pct}% • 点击试音',
    settingsShakeTitle: '震屏与打击感强度',
    settingsShakeOff: '关闭',
    settingsShakeLow: '柔和',
    settingsShakeStd: '标准',
    settingsLangTitle: '界面语言 (Language)',
    settingsLangSub: '即时生效 • 5 国语言',
    settingsFooter: 'HEX-CORE v1.0 • {edition} • 纯 Canvas 2D • 零 AI 美术',
    volOff: '关',
    branchFirepower: '火力分支',
    branchEconomy: '经济分支',
    branchShield: '护盾分支',
    branchEngineering: '工程分支',
    catWeapon: '武器',
    catSupport: '辅助',
    catEcon: '经济',
    editionWechat: '微信小游戏版',
    editionSteamFull: 'Steam 正式版',
    editionSteamDemo: 'Steam 免费试玩版',
    editionWeb: 'Web 试玩版',
    inspSell: '{role} • 售价 ⚡{val}',
    inspDmgRate: '单发 {dmg}  •  攻速 {rate}/s',
    inspMultiCrit: '多目标 ×{multi}  •  暴击 {crit}%',
    inspEstDps: '实时预估 DPS: {dps}',
    inspBankYield: '波次预计生息: +{val}⚡',
    inspCapCharge: '充能 {cur}/{max} • 核爆 {dmg}',
    inspLinked: '已连线: {links}',
    bossShieldTag: ' (+{shield}盾)',
    btnRerollCostShort: '刷新⚡{cost}',
    badgeMergeTier: '合体 LV.{tier}!',
    restartConfirmTitle: '确认重新开始？',
    restartConfirmBody: '当前本局进度将会清空，从第 1 波重新开始。',
    restartConfirmCancel: '继续游戏',
    restartConfirmOk: '确认重开',
  },
  'zh-TW': {
    gameTitle: '九格核心過載',
    gameSubtitleFull: '合體砲台 • 連線翻倍 • 爽快守塔',
    gameSubtitleDemo: '免費試玩 • 前 8 波戰役 × 2 大首領 • 存檔可繼承',
    slotLabel: '存檔槽 {n}',
    titlePrismTag: '稜鏡 [輔助]',
    titleLaserTag: '雷射 [武器]',
    ascUnlocked: '{name} (A0~A{max})',
    ascDemoLock: '{name} (試玩版)',
    btnStartRun: '開始遊戲',
    btnContinueWave: '繼續第 {w} 波',
    btnNoContinue: '尚無中斷進度',
    btnDailyChallenge: '每日挑戰',
    btnTech: '科技 ({cur}/16)',
    btnCodex: '圖鑑 ({cur}/12)',
    btnAch: '成就 ({cur}/20)',
    titleRecord: '晶片 ⚡{chips} • 最高 {wave} 波 • 最高分 {score} • 通關 {runs} 次',
    btnSettings: '設定',
    btnSettingsMuted: '設定 (靜音)',
    topWave: '第 {w}/{max} 波',
    topWaveShort: '{w}/{max}波',
    topEndless: '無盡 {w}波',
    topShield: '血量 {hp}/{max}',
    topShieldShort: '♥ {hp}/{max}',
    topDps: '戰力 {dps}',
    topScoreKills: '分數 {score} • 擊破 {kills}',
    topBtnSettings: '設定',
    topBtnMuted: '靜音',
    topBtnRestart: '重開',
    coreLabel: '基地',
    incomingLabel: '敵人來襲',
    hintMerge: '可合體!',
    hintLinkSlot: '連線位',
    hintBuffSlot: '增幅位',
    hintNeedWeapon: '放砲台旁',
    hintPutHere: '放這裡!',
    badgeMergeShort: '★合體',
    badgeMergeFull: '★可合體!',
    badgeSwap: '換位',
    badgePlace: '放置',
    badgeCoreSpeed: '+20%速',
    inspectorTitle: '玩法速查',
    inspectorEmptyTitle: '點選砲台檢視連線與屬性',
    inspectorTip1: '① 同名疊加 → 合體升級',
    inspectorTip2: '② 輔助放旁邊 → 連線翻倍',
    inspectorTip3: '③ 緊鄰基地 → 攻速 +20%',
    inspectorActiveProtocols: '已選強化 ({n})',
    inspectorNoProtocols: '每過 1 波可三選一強力技能',
    inspectorBreakerReady: '● 殘血護盾清場：就緒',
    inspectorBreakerUsed: '○ 殘血護盾清場：已用',
    inspectorClickToPlace: '點高亮格直接放置或合體',
    shopTitle: '砲台商店',
    shopBossWarn: '警告：第 {w} 波首領 BOSS 登場！',
    shopLaneHint: '第 {w} 波敵人從 {lanes} 個方向來襲',
    shopContractWarn: '高壓擴容：下波敵血 ×{mult}',
    shopDeployed: '已放置',
    shopLock: '已鎖',
    shopKeep: '鎖',
    btnExpandSteam: '擴2格 (敵血+15%, 餘{n})',
    btnExpandShort: '擴2格({n})',
    btnRerollFree: '免費換一批',
    btnRerollCost: '換一批 ⚡{cost}',
    btnRerollFreeShort: '免費刷新',
    btnSellActive: '出售 (+75%)',
    btnSellIdle: '拖來出售',
    btnSellShort: '出售',
    btnProtocolsShort: '強化({n})',
    btnStartWave: '開戰！第 {w} 波',
    btnStartWaveShort: '開戰！(第{w}波)',
    btnInCombat: '第 {w} 波激戰中...',
    btnInCombatShort: '激戰中...',
    ctxSummary: '戰力 {dps} • 分數 {score}',
    ctxSelectedShop: '點高亮格子放置「{name}」',
    guideStep1: '① 把{dir}「雷射」拖到場上「雷射」→ 合體升級！',
    guideStep2: '② 把「稜鏡」放到雷射旁邊 → 變雙發雷射！',
    guideStep3: '③ 戰力飆升({dps})！點「開戰」自動打怪！',
    guideSkip: '跳過',
    guideDirRight: '右側',
    guideDirBottom: '下方',
    mobileProtocolsHeader: '已選強化（點擊關閉）',
    mobileProtocolsEmpty: '通關第 1 波後即可三選一強力技能。',
    draftTitle: '第 {w} 波通關！選 1 個強化',
    draftSubtitle: '點擊卡片或按 [1] [2] [3] 立刻生效',
    draftOverloadBtn: '扣 25% 血上限 → 3 個全拿！(餘 {n})',
    endVictoryTitle: '核心淨化 • 戰役通關!',
    endDemoClearTitle: '免費試玩版通關 • 第 8 波首領擊破!',
    endGameOverTitle: '護盾擊穿 • 矩陣過載失守',
    endDemoTeaser: '正式版解鎖 W9–W12、12 模組、A1–A4 與無盡模式（存檔無縫繼承）',
    endBadgeFlawless: '★ 無傷熔斷',
    endBadgeMythic: '★ 神話LV.4',
    endBadgeDaily: '★ 每日挑戰',
    endBadgeChips: '⚡+{n} 晶片',
    endStatWaveKills: '抵達波次：第 {w} 波  •  擊破敵軍：{kills}',
    endStatScoreDmg: '最終積分：{score}  •  總輸出：{dmg}',
    endMvpTitle: 'MVP 模組傷害構成',
    endBtnEndless: '挑戰無盡過載模式（Wave 13+）',
    endBtnWishlist: '★ 加入 Steam 願望單（完整版立即解鎖）',
    endBtnPlayAgain: '再來一局 [SPACE]',
    endBtnTitle: '返回主頁（升級科技樹 / 圖鑑）',
    endBtnTitleShort: '返回主頁',
    endBtnShareNative: '★ 炫耀戰績',
    endBtnCopyReport: '複製戰績碼',
    endBtnCopied: '✓ 已複製戰績',
    endBtnFeedback: '試玩回饋',
    shareSummaryTemplate: '⚡《九格核心過載》第{w}波({res}) • 積分{score} • 峰值戰力{dps} • 主力:{mvp} • 種子#{seed}',
    modalClose: '關閉',
    modalPrev: '◀ 上一頁',
    modalNext: '下一頁 ▶',
    modalPage: '第 {cur} / {total} 頁',
    techHeader: '局外永久科技樹  •  可用研究晶片 ⚡{chips}',
    techNextNode: '下一階【{name}】：{desc}',
    techMaxed: '已升至滿級（全部永久增益生效）',
    techBtnUpgrade: '升級 ⚡{cost}',
    techBtnMaxed: '已滿級',
    codexHeader: '核心圖鑑 ({m}/12模組 • {p}/36協議 • {e}/16敵)',
    codexTabModules: '模組 (12)',
    codexTabProtocols: '協議 (36)',
    codexTabEnemies: '敵軍 (16)',
    codexCostTag: '造價 ⚡{cost} • {role}',
    codexUnseen: ' • 未部署',
    codexDemoLocked: ' • 正式版解鎖',
    codexProtoSeen: '已收錄 • 上限×{max}',
    codexProtoUnseen: '未啟用 • 上限×{max}',
    codexEnemyStat: '基礎血 {hp}{shield} • 賞金⚡{reward}',
    achHeader: '生涯成就 ({cur}/20)  •  晶片 ⚡{chips}',
    achUnlocked: '已解鎖 (+{n}晶片)',
    achReward: '獎勵 +{n}晶片',
    settingsTitle: '音訊、手感與語言設定',
    settingsMasterAudio: '全域音訊輸出',
    settingsSoundOn: '聲音開啟',
    settingsSoundOff: '已靜音',
    settingsBgmTitle: '動態合成音樂 (BGM)',
    settingsBgmSub: '{pct}% • 自適應切層',
    settingsSfxTitle: '打擊與合體音效 (SFX)',
    settingsSfxSub: '{pct}% • 點擊試音',
    settingsShakeTitle: '震屏與打擊感強度',
    settingsShakeOff: '關閉',
    settingsShakeLow: '柔和',
    settingsShakeStd: '標準',
    settingsLangTitle: '介面語言 (Language)',
    settingsLangSub: '即時生效 • 5 國語言',
    settingsFooter: 'HEX-CORE v1.0 • {edition} • 純 Canvas 2D • 零 AI 美術',
    volOff: '關',
    branchFirepower: '火力分支',
    branchEconomy: '經濟分支',
    branchShield: '護盾分支',
    branchEngineering: '工程分支',
    catWeapon: '武器',
    catSupport: '輔助',
    catEcon: '經濟',
    editionWechat: '微信小遊戲版',
    editionSteamFull: 'Steam 正式版',
    editionSteamDemo: 'Steam 免費試玩版',
    editionWeb: 'Web 試玩版',
    inspSell: '{role} • 售價 ⚡{val}',
    inspDmgRate: '單發 {dmg}  •  攻速 {rate}/s',
    inspMultiCrit: '多目標 ×{multi}  •  暴擊 {crit}%',
    inspEstDps: '即時預估 DPS: {dps}',
    inspBankYield: '波次預計生息: +{val}⚡',
    inspCapCharge: '充能 {cur}/{max} • 核爆 {dmg}',
    inspLinked: '已連線: {links}',
    bossShieldTag: ' (+{shield}盾)',
    btnRerollCostShort: '刷新⚡{cost}',
    badgeMergeTier: '合體 LV.{tier}!',
    restartConfirmTitle: '確認重新開始？',
    restartConfirmBody: '目前本局進度將會清空，從第 1 波重新開始。',
    restartConfirmCancel: '繼續遊戲',
    restartConfirmOk: '確認重開',
  },
  en: {
    gameTitle: 'HEX-CORE: OVERCLOCK',
    gameSubtitleFull: 'MERGE TURRETS • LINK POWER • DEFEND THE CORE',
    gameSubtitleDemo: 'FREE DEMO • 8 WAVES × 2 BOSSES • SAVES CARRY OVER',
    slotLabel: 'SLOT {n}',
    titlePrismTag: 'PRISM [SUP]',
    titleLaserTag: 'LASER [WPN]',
    ascUnlocked: '{name} (A0–A{max})',
    ascDemoLock: '{name} (Demo)',
    btnStartRun: 'PLAY NOW',
    btnContinueWave: 'RESUME W{w}',
    btnNoContinue: 'NO ACTIVE RUN',
    btnDailyChallenge: 'DAILY RUN',
    btnTech: 'TECH ({cur}/16)',
    btnCodex: 'CODEX ({cur}/12)',
    btnAch: 'ACHV ({cur}/20)',
    titleRecord: 'Chips ⚡{chips} • Best W{wave} • Score {score} • Clears {runs}',
    btnSettings: 'SETTINGS',
    btnSettingsMuted: 'SETTINGS (MUTED)',
    topWave: 'WAVE {w}/{max}',
    topWaveShort: 'W{w}/{max}',
    topEndless: 'ENDLESS W{w}',
    topShield: 'HP {hp}/{max}',
    topShieldShort: '♥ {hp}/{max}',
    topDps: 'PWR {dps}',
    topScoreKills: 'PTS {score} • KILLS {kills}',
    topBtnSettings: 'OPT',
    topBtnMuted: 'MUTE',
    topBtnRestart: 'RESET',
    coreLabel: 'CORE',
    incomingLabel: 'INCOMING',
    hintMerge: 'MERGE!',
    hintLinkSlot: 'LINK',
    hintBuffSlot: 'BUFF',
    hintNeedWeapon: 'NO LINK',
    hintPutHere: 'HERE!',
    badgeMergeShort: '★MERGE',
    badgeMergeFull: '★MERGE!',
    badgeSwap: 'SWAP',
    badgePlace: 'PLACE',
    badgeCoreSpeed: '+20% SPD',
    inspectorTitle: 'QUICK GUIDE',
    inspectorEmptyTitle: 'Tap any turret to inspect',
    inspectorTip1: '① Stack identical turrets to Merge',
    inspectorTip2: '② Put Supports next to Weapons',
    inspectorTip3: '③ Next to Core = +20% Fire Rate',
    inspectorActiveProtocols: 'UPGRADES ({n})',
    inspectorNoProtocols: 'Clear a wave to pick an upgrade',
    inspectorBreakerReady: '● Emergency EMP Shield: READY',
    inspectorBreakerUsed: '○ Emergency EMP Shield: USED',
    inspectorClickToPlace: 'Tap a glowing tile to place or merge',
    shopTitle: 'TURRET SHOP',
    shopBossWarn: 'WARNING: Wave {w} BOSS Incoming!',
    shopLaneHint: 'Wave {w}: {lanes} Attack Lanes',
    shopContractWarn: 'Overload: Next Enemy HP ×{mult}',
    shopDeployed: 'PLACED',
    shopLock: 'LCK',
    shopKeep: 'LOCK',
    btnExpandSteam: '+2 TILES (+15% HP, {n})',
    btnExpandShort: '+2 TILES({n})',
    btnRerollFree: 'FREE REROLL',
    btnRerollCost: 'REROLL ⚡{cost}',
    btnRerollFreeShort: 'REROLL',
    btnSellActive: 'SELL (+75%)',
    btnSellIdle: 'DRAG TO SELL',
    btnSellShort: 'SELL',
    btnProtocolsShort: 'BUFFS({n})',
    btnStartWave: 'FIGHT! WAVE {w}',
    btnStartWaveShort: 'FIGHT W{w}!',
    btnInCombat: 'WAVE {w} BATTLING...',
    btnInCombatShort: 'BATTLING...',
    ctxSummary: 'PWR {dps} • PTS {score}',
    ctxSelectedShop: 'Tap glowing tile for {name}',
    guideStep1: '① Drag {dir} Laser onto Laser → MERGE!',
    guideStep2: '② Put Prism next to Laser → DUAL BEAM!',
    guideStep3: '③ Power up ({dps})! Tap FIGHT to battle!',
    guideSkip: 'SKIP',
    guideDirRight: 'right',
    guideDirBottom: 'bottom',
    mobileProtocolsHeader: 'ACTIVE UPGRADES (TAP TO CLOSE)',
    mobileProtocolsEmpty: 'Clear Wave 1 to choose your first upgrade.',
    draftTitle: 'WAVE {w} CLEAR! PICK 1 UPGRADE',
    draftSubtitle: 'Click a card or press [1] [2] [3]',
    draftOverloadBtn: '-25% MAX HP → TAKE ALL 3! ({n} left)',
    endVictoryTitle: 'CORE PURIFIED • VICTORY!',
    endDemoClearTitle: 'DEMO CLEARED • WAVE 8 BOSS DEFEATED!',
    endGameOverTitle: 'SHIELD BREACHED • OVERLOAD LOST',
    endDemoTeaser: 'Full Game: Waves 9–12, 12 Modules, A1–A4 & Endless (Saves Carry Over!)',
    endBadgeFlawless: '★ FLAWLESS',
    endBadgeMythic: '★ MYTHIC LV.4',
    endBadgeDaily: '★ DAILY SEED',
    endBadgeChips: '⚡+{n} CHIPS',
    endStatWaveKills: 'Wave Reached: {w}  •  Kills: {kills}',
    endStatScoreDmg: 'Score: {score}  •  Total DMG: {dmg}',
    endMvpTitle: 'MVP MODULE DAMAGE',
    endBtnEndless: 'ENTER ENDLESS OVERCLOCK (W13+)',
    endBtnWishlist: '★ ADD TO STEAM WISHLIST',
    endBtnPlayAgain: 'PLAY AGAIN [SPACE]',
    endBtnTitle: 'MAIN HUB (TECH TREE / CODEX)',
    endBtnTitleShort: 'MAIN HUB',
    endBtnShareNative: '★ SHARE RUN',
    endBtnCopyReport: 'COPY BUILD',
    endBtnCopied: '✓ COPIED!',
    endBtnFeedback: 'FEEDBACK',
    shareSummaryTemplate: '⚡ HEX-CORE: OVERCLOCK | W{w} ({res}) | Score {score} | Peak DPS {dps} | MVP: {mvp} | Seed #{seed}',
    modalClose: 'CLOSE',
    modalPrev: '◀ PREV',
    modalNext: 'NEXT ▶',
    modalPage: 'PAGE {cur} / {total}',
    techHeader: 'META TECH TREE  •  CHIPS ⚡{chips}',
    techNextNode: 'Next [{name}]: {desc}',
    techMaxed: 'MAX LEVEL REACHED',
    techBtnUpgrade: 'UP ⚡{cost}',
    techBtnMaxed: 'MAXED',
    codexHeader: 'CODEX ({m}/12 MOD • {p}/36 PRO • {e}/16 FOE)',
    codexTabModules: 'MODULES (12)',
    codexTabProtocols: 'PROTOCOLS (36)',
    codexTabEnemies: 'ENEMIES (16)',
    codexCostTag: 'Cost ⚡{cost} • {role}',
    codexUnseen: ' • Unseen',
    codexDemoLocked: ' • Full Version',
    codexProtoSeen: 'Discovered • Max ×{max}',
    codexProtoUnseen: 'Undiscovered • Max ×{max}',
    codexEnemyStat: 'HP {hp}{shield} • Drop ⚡{reward}',
    achHeader: 'ACHIEVEMENTS ({cur}/20)  •  ⚡{chips}',
    achUnlocked: 'Unlocked (+{n} Chips)',
    achReward: 'Reward +{n} Chips',
    settingsTitle: 'AUDIO, FEEL & LANGUAGE',
    settingsMasterAudio: 'Master Audio',
    settingsSoundOn: 'SOUND ON',
    settingsSoundOff: 'MUTED',
    settingsBgmTitle: 'Adaptive Synth BGM',
    settingsBgmSub: '{pct}% • Dynamic',
    settingsSfxTitle: 'Combat & Merge SFX',
    settingsSfxSub: '{pct}% • Tap Test',
    settingsShakeTitle: 'Screen Shake Intensity',
    settingsShakeOff: 'OFF',
    settingsShakeLow: 'LOW',
    settingsShakeStd: 'FULL',
    settingsLangTitle: 'Language',
    settingsLangSub: 'Instant • 5 Locales',
    settingsFooter: 'HEX-CORE v1.0 • {edition} • Pure Canvas 2D • 0 AI Art',
    volOff: 'OFF',
    branchFirepower: 'Firepower',
    branchEconomy: 'Economy',
    branchShield: 'Shielding',
    branchEngineering: 'Engineering',
    catWeapon: 'WPN',
    catSupport: 'SUP',
    catEcon: 'ECO',
    editionWechat: 'WeChat Mini-Game',
    editionSteamFull: 'Steam Full Edition',
    editionSteamDemo: 'Steam Free Demo',
    editionWeb: 'Web Playtest',
    inspSell: '{role} • Sell ⚡{val}',
    inspDmgRate: 'DMG {dmg}  •  Rate {rate}/s',
    inspMultiCrit: 'Targets ×{multi}  •  Crit {crit}%',
    inspEstDps: 'Est. DPS: {dps}',
    inspBankYield: 'Wave Interest: +{val}⚡',
    inspCapCharge: 'Charge {cur}/{max} • Nova {dmg}',
    inspLinked: 'Links: {links}',
    bossShieldTag: ' (+{shield} SHD)',
    btnRerollCostShort: 'ROLL ⚡{cost}',
    badgeMergeTier: 'MERGE LV.{tier}!',
    restartConfirmTitle: 'Restart This Run?',
    restartConfirmBody: 'Current wave progress will be lost and restart from Wave 1.',
    restartConfirmCancel: 'Keep Playing',
    restartConfirmOk: 'Restart',
  },
  ja: {
    gameTitle: 'ヘックスコア：オーバークロック',
    gameSubtitleFull: '合体タレット • リンク強化 • 爽快防衛',
    gameSubtitleDemo: '体験版 • 全8波 × 2大ボス • セーブ引き継ぎ可',
    slotLabel: 'スロット {n}',
    titlePrismTag: 'プリズム [補助]',
    titleLaserTag: 'レーザー [武器]',
    ascUnlocked: '{name} (A0~A{max})',
    ascDemoLock: '{name} (体験版)',
    btnStartRun: 'プレイ開始',
    btnContinueWave: '第 {w} 波から再開',
    btnNoContinue: '中断データなし',
    btnDailyChallenge: 'デイリー挑戦',
    btnTech: '研究 ({cur}/16)',
    btnCodex: '図鑑 ({cur}/12)',
    btnAch: '実績 ({cur}/20)',
    titleRecord: 'チップ ⚡{chips} • 最高 W{wave} • スコア {score} • クリア {runs}回',
    btnSettings: '設定',
    btnSettingsMuted: '設定 (消音)',
    topWave: '第 {w}/{max} 波',
    topWaveShort: '{w}/{max}波',
    topEndless: '無限 {w}波',
    topShield: 'HP {hp}/{max}',
    topShieldShort: '♥ {hp}/{max}',
    topDps: '火力 {dps}',
    topScoreKills: 'スコア {score} • 撃破 {kills}',
    topBtnSettings: '設定',
    topBtnMuted: '消音',
    topBtnRestart: '再戦',
    coreLabel: 'コア',
    incomingLabel: '敵襲来',
    hintMerge: '合体可!',
    hintLinkSlot: 'リンク可',
    hintBuffSlot: '強化枠',
    hintNeedWeapon: '武器横へ',
    hintPutHere: 'ここ!',
    badgeMergeShort: '★合体',
    badgeMergeFull: '★合体可!',
    badgeSwap: '入替',
    badgePlace: '配置',
    badgeCoreSpeed: '+20%速',
    inspectorTitle: 'クイックガイド',
    inspectorEmptyTitle: 'タレットを選んで詳細確認',
    inspectorTip1: '① 同種を重ねて合体強化',
    inspectorTip2: '② 補助を武器横へ置いて倍増',
    inspectorTip3: '③ コア隣接で攻撃速度 +20%',
    inspectorActiveProtocols: '獲得強化 ({n})',
    inspectorNoProtocols: 'ウェーブクリアで強化を3択',
    inspectorBreakerReady: '● 緊急EMPシールド：待機中',
    inspectorBreakerUsed: '○ 緊急EMPシールド：使用済',
    inspectorClickToPlace: '光るマスをタップで配置/合体',
    shopTitle: 'タレットショップ',
    shopBossWarn: '警告：第 {w} 波 ボス襲来!',
    shopLaneHint: '第 {w} 波：{lanes} 方面から襲来',
    shopContractWarn: '高圧拡張：次波 敵HP ×{mult}',
    shopDeployed: '配備済',
    shopLock: '済',
    shopKeep: '固定',
    btnExpandSteam: '+2マス (敵HP+15%, 残{n})',
    btnExpandShort: '+2マス({n})',
    btnRerollFree: '無料更新',
    btnRerollCost: '更新 ⚡{cost}',
    btnRerollFreeShort: '無料更新',
    btnSellActive: '売却 (+75%)',
    btnSellIdle: 'ここへ売却',
    btnSellShort: '売却',
    btnProtocolsShort: '強化({n})',
    btnStartWave: '出撃！第 {w} 波',
    btnStartWaveShort: '出撃 W{w}',
    btnInCombat: '第 {w} 波 交戦中...',
    btnInCombatShort: '交戦中...',
    ctxSummary: '火力 {dps} • 点数 {score}',
    ctxSelectedShop: '光るマスへ「{name}」を配置',
    guideStep1: '① {dir}のレーザーを重ねて合体強化！',
    guideStep2: '② プリズムをレーザー横へ → 2連射！',
    guideStep3: '③ 火力UP({dps})！「出撃」で自動バトル！',
    guideSkip: '省略',
    guideDirRight: '右側',
    guideDirBottom: '下部',
    mobileProtocolsHeader: '獲得中の強化 (タップで閉じる)',
    mobileProtocolsEmpty: '第1波クリアで最初の強化を選べます。',
    draftTitle: '第 {w} 波クリア！強化を1つ選択',
    draftSubtitle: 'カード選択または [1] [2] [3] キー',
    draftOverloadBtn: '最大HP -25% → 3つ全部獲得！(残 {n})',
    endVictoryTitle: 'コア浄化 • 作戦完了!',
    endDemoClearTitle: '体験版クリア • 第8波ボス撃破!',
    endGameOverTitle: 'シールド崩壊 • 防衛失敗',
    endDemoTeaser: '製品版で W9–12・全12種・A1–A4・無限解放（セーブ引き継ぎ）',
    endBadgeFlawless: '★ ノーブレイク',
    endBadgeMythic: '★ 神話LV.4',
    endBadgeDaily: '★ デイリー',
    endBadgeChips: '⚡+{n} チップ',
    endStatWaveKills: '到達：第 {w} 波  •  撃破：{kills}',
    endStatScoreDmg: 'スコア：{score}  •  総ダメージ：{dmg}',
    endMvpTitle: 'MVP モジュール与ダメージ',
    endBtnEndless: '無限オーバークロックへ (W13+)',
    endBtnWishlist: '★ Steam ウィッシュリストに追加',
    endBtnPlayAgain: 'もう一度プレイ [SPACE]',
    endBtnTitle: 'ホームへ戻る（研究・図鑑）',
    endBtnTitleShort: 'ホームへ',
    endBtnShareNative: '★ 戦績シェア',
    endBtnCopyReport: '戦績コピー',
    endBtnCopied: '✓ コピー済!',
    endBtnFeedback: '感想を送る',
    shareSummaryTemplate: '⚡ HEX-CORE: OVERCLOCK | 第{w}波({res}) | スコア{score} | 最大DPS {dps} | 主力:{mvp} | Seed #{seed}',
    modalClose: '閉じる',
    modalPrev: '◀ 前へ',
    modalNext: '次へ ▶',
    modalPage: '{cur} / {total} ページ',
    techHeader: '永続研究ツリー  •  チップ ⚡{chips}',
    techNextNode: '次段階【{name}】：{desc}',
    techMaxed: '最大レベル到達（全効果発動中）',
    techBtnUpgrade: '強化 ⚡{cost}',
    techBtnMaxed: '最大',
    codexHeader: '図鑑 ({m}/12機 • {p}/36強化 • {e}/16敵)',
    codexTabModules: 'モジュール (12)',
    codexTabProtocols: 'プロトコル (36)',
    codexTabEnemies: '敵データ (16)',
    codexCostTag: 'コスト ⚡{cost} • {role}',
    codexUnseen: ' • 未配備',
    codexDemoLocked: ' • 製品版限定',
    codexProtoSeen: '記録済 • 上限×{max}',
    codexProtoUnseen: '未獲得 • 上限×{max}',
    codexEnemyStat: 'HP {hp}{shield} • 報酬⚡{reward}',
    achHeader: '実績 ({cur}/20)  •  チップ ⚡{chips}',
    achUnlocked: '達成 (+{n}チップ)',
    achReward: '報酬 +{n}チップ',
    settingsTitle: '音声・演出・言語設定',
    settingsMasterAudio: 'マスター音声',
    settingsSoundOn: 'オン',
    settingsSoundOff: 'ミュート',
    settingsBgmTitle: '動的シンセ BGM',
    settingsBgmSub: '{pct}% • 状況連動',
    settingsSfxTitle: '戦闘・合体 SE',
    settingsSfxSub: '{pct}% • 試聴可',
    settingsShakeTitle: '画面シェイク強度',
    settingsShakeOff: 'オフ',
    settingsShakeLow: '弱め',
    settingsShakeStd: '標準',
    settingsLangTitle: '表示言語 (Language)',
    settingsLangSub: '即時切替 • 5言語',
    settingsFooter: 'HEX-CORE v1.0 • {edition} • Canvas 2D • AI素材不使用',
    volOff: 'オフ',
    branchFirepower: '火力ツリー',
    branchEconomy: '経済ツリー',
    branchShield: '防衛ツリー',
    branchEngineering: '工学ツリー',
    catWeapon: '武器',
    catSupport: '補助',
    catEcon: '経済',
    editionWechat: 'WeChatミニゲーム版',
    editionSteamFull: 'Steam 製品版',
    editionSteamDemo: 'Steam 無料体験版',
    editionWeb: 'Web テスト版',
    inspSell: '{role} • 売却 ⚡{val}',
    inspDmgRate: '威力 {dmg}  •  速度 {rate}/s',
    inspMultiCrit: '対象 ×{multi}  •  会心 {crit}%',
    inspEstDps: '予測 DPS: {dps}',
    inspBankYield: '波終了時利息: +{val}⚡',
    inspCapCharge: '充電 {cur}/{max} • 爆発 {dmg}',
    inspLinked: 'リンク中: {links}',
    bossShieldTag: ' (+{shield}盾)',
    btnRerollCostShort: '更新⚡{cost}',
    badgeMergeTier: '合体 LV.{tier}!',
    restartConfirmTitle: '最初からやり直しますか？',
    restartConfirmBody: '現在の進行状況はリセットされ、第1波から再開始します。',
    restartConfirmCancel: '続ける',
    restartConfirmOk: 'やり直す',
  },
  ko: {
    gameTitle: '헥스코어: 오버클럭',
    gameSubtitleFull: '포탑 합체 • 시너지 연결 • 통쾌한 디펜스',
    gameSubtitleDemo: '무료 데모 • 8웨이브 × 2보스 • 세이브 연동',
    slotLabel: '슬롯 {n}',
    titlePrismTag: '프리즘 [보조]',
    titleLaserTag: '레이저 [무기]',
    ascUnlocked: '{name} (A0~A{max})',
    ascDemoLock: '{name} (데모)',
    btnStartRun: '게임 시작',
    btnContinueWave: 'W{w} 이어하기',
    btnNoContinue: '중단 기록 없음',
    btnDailyChallenge: '일일 도전',
    btnTech: '연구 ({cur}/16)',
    btnCodex: '도감 ({cur}/12)',
    btnAch: '업적 ({cur}/20)',
    titleRecord: '칩 ⚡{chips} • 최고 W{wave} • 점수 {score} • 클리어 {runs}회',
    btnSettings: '설정',
    btnSettingsMuted: '설정 (음소거)',
    topWave: '{w}/{max} 웨이브',
    topWaveShort: 'W{w}/{max}',
    topEndless: '무한 W{w}',
    topShield: '체력 {hp}/{max}',
    topShieldShort: '♥ {hp}/{max}',
    topDps: '화력 {dps}',
    topScoreKills: '점수 {score} • 처치 {kills}',
    topBtnSettings: '설정',
    topBtnMuted: '음소거',
    topBtnRestart: '재시작',
    coreLabel: '코어',
    incomingLabel: '적 접근',
    hintMerge: '합체!',
    hintLinkSlot: '링크',
    hintBuffSlot: '버프',
    hintNeedWeapon: '무기 옆으로',
    hintPutHere: '여기!',
    badgeMergeShort: '★합체',
    badgeMergeFull: '★합체!',
    badgeSwap: '교체',
    badgePlace: '배치',
    badgeCoreSpeed: '+20%속',
    inspectorTitle: '빠른 가이드',
    inspectorEmptyTitle: '포탑을 눌러 상세 정보 확인',
    inspectorTip1: '① 같은 포탑 겹쳐서 합체 승급',
    inspectorTip2: '② 보조를 무기 옆에 배치해 강화',
    inspectorTip3: '③ 코어 인접 시 공속 +20%',
    inspectorActiveProtocols: '활성 강화 ({n})',
    inspectorNoProtocols: '웨이브 클리어 시 3택 강화 획득',
    inspectorBreakerReady: '● 비상 EMP 실드: 대기 중',
    inspectorBreakerUsed: '○ 비상 EMP 실드: 소모됨',
    inspectorClickToPlace: '강조된 칸을 눌러 배치/합체',
    shopTitle: '포탑 상점',
    shopBossWarn: '경고: {w}웨이브 보스 출현!',
    shopLaneHint: '{w}웨이브: {lanes}방면 적 접근',
    shopContractWarn: '고압 확장: 다음 적 HP ×{mult}',
    shopDeployed: '배치됨',
    shopLock: '잠김',
    shopKeep: '잠금',
    btnExpandSteam: '+2칸 (적HP+15%, {n})',
    btnExpandShort: '+2칸({n})',
    btnRerollFree: '무료 갱신',
    btnRerollCost: '갱신 ⚡{cost}',
    btnRerollFreeShort: '무료갱신',
    btnSellActive: '판매 (+75%)',
    btnSellIdle: '여기로 판매',
    btnSellShort: '판매',
    btnProtocolsShort: '강화({n})',
    btnStartWave: '출격! {w}웨이브',
    btnStartWaveShort: 'W{w} 출격!',
    btnInCombat: '{w}웨이브 교전 중...',
    btnInCombatShort: '교전 중...',
    ctxSummary: '화력 {dps} • 점수 {score}',
    ctxSelectedShop: '강조된 칸에 {name} 배치',
    guideStep1: '① {dir} 레이저를 겹쳐서 합체 업그레이드!',
    guideStep2: '② 프리즘을 레이저 옆에 배치 → 2연사!',
    guideStep3: '③ 화력 UP({dps})! 출격을 눌러 전투 시작!',
    guideSkip: '건너뛰기',
    guideDirRight: '우측',
    guideDirBottom: '하단',
    mobileProtocolsHeader: '활성 강화 (터치해 닫기)',
    mobileProtocolsEmpty: '1웨이브 클리어 후 첫 강화를 고르세요.',
    draftTitle: '{w}웨이브 클리어! 강화 1종 선택',
    draftSubtitle: '카드 클릭 또는 [1] [2] [3] 키',
    draftOverloadBtn: '최대 HP -25% → 3개 모두 획득! ({n}회)',
    endVictoryTitle: '코어 정화 • 캠페인 승리!',
    endDemoClearTitle: '무료 데모 클리어 • 8웨이브 보스 격파!',
    endGameOverTitle: '실드 붕괴 • 방어 실패',
    endDemoTeaser: '정식판: 9~12웨이브·12모듈·A1~A4·무한모드 (세이브 연동)',
    endBadgeFlawless: '★ 무손실',
    endBadgeMythic: '★ 신화LV.4',
    endBadgeDaily: '★ 일일도전',
    endBadgeChips: '⚡+{n} 칩',
    endStatWaveKills: '도달: {w}웨이브  •  처치: {kills}',
    endStatScoreDmg: '최종 점수: {score}  •  총 피해: {dmg}',
    endMvpTitle: 'MVP 모듈 피해량 비중',
    endBtnEndless: '무한 오버클럭 도전 (W13+)',
    endBtnWishlist: '★ Steam 찜 목록에 추가',
    endBtnPlayAgain: '다시 플레이 [SPACE]',
    endBtnTitle: '메인 허브 (연구 트리 / 도감)',
    endBtnTitleShort: '메인 허브',
    endBtnShareNative: '★ 전적 공유',
    endBtnCopyReport: '빌드 복사',
    endBtnCopied: '✓ 복사 완료!',
    endBtnFeedback: '피드백',
    shareSummaryTemplate: '⚡ HEX-CORE: OVERCLOCK | {w}웨이브({res}) | 점수 {score} | 최고 DPS {dps} | 주력:{mvp} | Seed #{seed}',
    modalClose: '닫기',
    modalPrev: '◀ 이전',
    modalNext: '다음 ▶',
    modalPage: '{cur} / {total} 페이지',
    techHeader: '영구 연구 트리  •  칩 ⚡{chips}',
    techNextNode: '다음 [{name}]: {desc}',
    techMaxed: '최대 레벨 달성 (영구 보너스 활성)',
    techBtnUpgrade: '강화 ⚡{cost}',
    techBtnMaxed: '최대',
    codexHeader: '도감 ({m}/12모듈 • {p}/36강화 • {e}/16적)',
    codexTabModules: '모듈 (12)',
    codexTabProtocols: '프로토콜 (36)',
    codexTabEnemies: '적군 (16)',
    codexCostTag: '비용 ⚡{cost} • {role}',
    codexUnseen: ' • 미배치',
    codexDemoLocked: ' • 정식판 해금',
    codexProtoSeen: '수집됨 • 최대×{max}',
    codexProtoUnseen: '미수집 • 최대×{max}',
    codexEnemyStat: 'HP {hp}{shield} • 보상⚡{reward}',
    achHeader: '업적 ({cur}/20)  •  칩 ⚡{chips}',
    achUnlocked: '달성 (+{n}칩)',
    achReward: '보상 +{n}칩',
    settingsTitle: '오디오·연출·언어 설정',
    settingsMasterAudio: '전체 오디오 출력',
    settingsSoundOn: '소리 켜짐',
    settingsSoundOff: '음소거',
    settingsBgmTitle: '동적 신스 BGM',
    settingsBgmSub: '{pct}% • 상황 반응',
    settingsSfxTitle: '전투·합체 효과음',
    settingsSfxSub: '{pct}% • 클릭 테스트',
    settingsShakeTitle: '화면 흔들림 강도',
    settingsShakeOff: '끄기',
    settingsShakeLow: '약하게',
    settingsShakeStd: '표준',
    settingsLangTitle: '표시 언어 (Language)',
    settingsLangSub: '즉시 적용 • 5개 국어',
    settingsFooter: 'HEX-CORE v1.0 • {edition} • Canvas 2D • AI 아트 0%',
    volOff: '끔',
    branchFirepower: '화력 연구',
    branchEconomy: '경제 연구',
    branchShield: '방어 연구',
    branchEngineering: '공학 연구',
    catWeapon: '무기',
    catSupport: '보조',
    catEcon: '경제',
    editionWechat: '위챗 미니게임판',
    editionSteamFull: 'Steam 정식판',
    editionSteamDemo: 'Steam 무료 데모',
    editionWeb: 'Web 테스트판',
    inspSell: '{role} • 판매 ⚡{val}',
    inspDmgRate: '단발 {dmg}  •  공속 {rate}/s',
    inspMultiCrit: '대상 ×{multi}  •  치명 {crit}%',
    inspEstDps: '예상 DPS: {dps}',
    inspBankYield: '웨이브 이자: +{val}⚡',
    inspCapCharge: '충전 {cur}/{max} • 폭발 {dmg}',
    inspLinked: '연결됨: {links}',
    bossShieldTag: ' (+{shield}실드)',
    btnRerollCostShort: '갱신⚡{cost}',
    badgeMergeTier: '합체 LV.{tier}!',
    restartConfirmTitle: '처음부터 다시 시작할까요?',
    restartConfirmBody: '현재 진행 중인 라운드가 초기화되고 1웨이브부터 시작합니다.',
    restartConfirmCancel: '계속 플레이',
    restartConfirmOk: '다시 시작',
  },
};

export function t(
  locale: LocaleCode,
  key: keyof UiStrings,
  params?: Readonly<Record<string, string | number>>,
): string {
  const dict = UI_TEXT[locale] ?? UI_TEXT['zh-CN'];
  let str = dict[key];
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      str = str.replaceAll(`{${k}}`, String(v));
    }
  }
  return str;
}

export function getLocalizedEditionLabel(edition: EditionType, locale: LocaleCode): string {
  if (COMPILE_ALLOW_ADS && edition === 'wechat_iaa') return t(locale, 'editionWechat');
  if (edition === 'steam_premium') return t(locale, 'editionSteamFull');
  if (edition === 'steam_demo') return t(locale, 'editionSteamDemo');
  return t(locale, 'editionWeb');
}

export function localizeLinkLabel(label: string, locale: LocaleCode): string {
  if (locale === 'zh-CN') return label;
  const repl: Record<Exclude<LocaleCode, 'zh-CN'>, readonly (readonly [string, string])[]> = {
    'zh-TW': [
      ['分裂', '分裂'],
      ['减伤', '減傷'],
      ['转发', '轉發'],
      ['接入转发', '接入轉發'],
      ['金', '⚡'],
    ],
    en: [
      ['接入转发', 'RELAY'],
      ['转发', 'ECHO'],
      ['减伤', 'DR'],
      ['分裂', 'SPL'],
      ['暴+', 'CR+'],
      ['金', '⚡'],
      ['速', ' SPD'],
    ],
    ja: [
      ['接入转发', '中継'],
      ['转发', '転送'],
      ['减伤', '軽減'],
      ['分裂', '分裂'],
      ['暴+', '会+'],
      ['金', '⚡'],
      ['速', '速'],
    ],
    ko: [
      ['接入转发', '중계'],
      ['转发', '중계'],
      ['减伤', '감소'],
      ['分裂', '분열'],
      ['暴+', '치+'],
      ['金', '⚡'],
      ['速', '속'],
    ],
  };
  let out = label;
  for (const [from, to] of repl[locale]) {
    out = out.replaceAll(from, to);
  }
  return out;
}

export function localizeRuntimeText(text: string, locale: LocaleCode): string {
  if (!text || locale === 'zh-CN') return text;
  if (locale === 'zh-TW') {
    return text
      .replaceAll('每日同种子挑战', '每日同種子挑戰')
      .replaceAll('来袭警告', '來襲警告')
      .replaceAll('布阵阶段', '佈陣階段')
      .replaceAll('高压扩容', '高壓擴容')
      .replaceAll('下波敌血', '下波敵血')
      .replaceAll('合体', '合體')
      .replaceAll('神话过载', '神話過載')
      .replaceAll('连线激活', '連線啟用')
      .replaceAll('紧急熔断器激活', '緊急熔斷器啟動')
      .replaceAll('紧急护盾重启', '緊急護盾重啟')
      .replaceAll('过载契约达成', '過載契約達成')
      .replaceAll('进入无尽过载模式', '進入無盡過載模式')
      .replaceAll('战役通关', '戰役通關')
      .replaceAll('敌潮来袭', '敵潮來襲')
      .replaceAll('波肃清', '波肅清')
      .replaceAll('选择过载协议', '選擇過載協議')
      .replaceAll('成就解锁', '成就解鎖')
      .replaceAll('芯片', '晶片')
      .replaceAll('击破', '擊破')
      .replaceAll('满血再战', '滿血再戰')
      .replaceAll('清场护盾重启', '清場護盾重啟')
      .replaceAll('启动', '啟動')
      .replaceAll('模块', '模組')
      .replaceAll('紧邻', '緊鄰')
      .replaceAll('相邻', '相鄰')
      .replaceAll('增幅', '增幅');
  }
  // Structured translations for en / ja / ko dynamic combat & prep banners
  const waveBoss = /^第 (\d+) 波 • BOSS 来袭警告$/.exec(text);
  if (waveBoss) {
    const w = waveBoss[1]!;
    return locale === 'en'
      ? `WAVE ${w} • BOSS WARNING!`
      : locale === 'ja'
        ? `第 ${w} 波 • ボス襲来警告!`
        : `${w}웨이브 • 보스 출현 경고!`;
  }
  const wavePrep = /^第 (\d+) 波 • 布阵阶段$/.exec(text);
  if (wavePrep) {
    const w = wavePrep[1]!;
    return locale === 'en'
      ? `WAVE ${w} • PREP PHASE`
      : locale === 'ja'
        ? `第 ${w} 波 • 配備フェーズ`
        : `${w}웨이브 • 배치 단계`;
  }
  const waveStart = /^第 (\d+) 波 • 敌潮来袭$/.exec(text);
  if (waveStart) {
    const w = waveStart[1]!;
    return locale === 'en'
      ? `WAVE ${w} • SWARM INCOMING`
      : locale === 'ja'
        ? `第 ${w} 波 • 敵群襲来`
        : `${w}웨이브 • 적군 습격`;
  }
  const bossStart = /^BOSS 波次 (\d+) 启动!$/.exec(text);
  if (bossStart) {
    const w = bossStart[1]!;
    return locale === 'en'
      ? `BOSS WAVE ${w} ENGAGED!`
      : locale === 'ja'
        ? `ボス第 ${w} 波 交戦開始!`
        : `보스 ${w}웨이브 교전 개시!`;
  }
  const waveClear = /^第 (\d+) 波肃清!/.exec(text);
  if (waveClear) {
    const w = waveClear[1]!;
    return locale === 'en'
      ? `WAVE ${w} CLEARED! DRAFT PROTOCOL`
      : locale === 'ja'
        ? `第 ${w} 波クリア！プロトコル選択`
        : `${w}웨이브 클리어! 프로토콜 선택`;
  }
  const expandBanner = /^高压扩容 \+(\d+)/.exec(text);
  if (expandBanner) {
    const n = expandBanner[1]!;
    return locale === 'en'
      ? `OVERLOAD +${n} TILES (Next HP +15%)`
      : locale === 'ja'
        ? `高圧拡張 +${n} マス (次波敵HP+15%)`
        : `고압 확장 +${n}칸 (다음 적HP+15%)`;
  }
  const daily = /^每日同种子挑战 • (.+)$/.exec(text);
  if (daily) {
    const d = daily[1]!;
    return locale === 'en'
      ? `DAILY SEED • ${d}`
      : locale === 'ja'
        ? `デイリーシード • ${d}`
        : `일일 시드 • ${d}`;
  }
  const mergeFloat = /^合体 LV\.(\d+)!$/.exec(text);
  if (mergeFloat) {
    const lv = mergeFloat[1]!;
    return locale === 'en'
      ? `MERGE LV.${lv}!`
      : locale === 'ja'
        ? `合体 LV.${lv}!`
        : `합체 LV.${lv}!`;
  }
  if (text.startsWith('神话过载')) {
    return locale === 'en' ? 'MYTHIC LV.4!' : locale === 'ja' ? '神話過負荷 LV.4!' : '신화 과부하 LV.4!';
  }
  if (text.startsWith('过载契约达成')) {
    return locale === 'en'
      ? 'OVERLOAD PACT • ALL 3 PROTOCOLS!'
      : locale === 'ja'
        ? '過負荷契約成立 • 全3種獲得!'
        : '과부하 계약 달성 • 3종 모두 획득!';
  }
  if (text.startsWith('紧急熔断器激活')) {
    return locale === 'en'
      ? 'CIRCUIT BREAKER • EMP SHIELD REBOOT!'
      : locale === 'ja'
        ? '緊急ブレーカー発動 • EMP掃討!'
        : '비상 차단기 발동 • EMP 실드 복구!';
  }
  if (text.startsWith('紧急护盾重启')) {
    return locale === 'en'
      ? 'SHIELD REBOOT • FULL HP RESTORED!'
      : locale === 'ja'
        ? 'シールド再起動 • 全回復!'
        : '실드 재가동 • 체력 완전 회복!';
  }
  if (text.startsWith('进入无尽过载模式')) {
    return locale === 'en'
      ? 'ENTERING ENDLESS OVERCLOCK!'
      : locale === 'ja'
        ? '無限オーバークロック突入!'
        : '무한 오버클럭 모드 돌입!';
  }
  if (text.startsWith('战役通关')) {
    return locale === 'en'
      ? 'CAMPAIGN CLEARED • CORE PURIFIED!'
      : locale === 'ja'
        ? '作戦完了 • コア浄化完了!'
        : '캠페인 클리어 • 코어 정화 완료!';
  }
  const bossKill = /^BOSS 击破 \+(\d+)⚡$/.exec(text);
  if (bossKill) {
    const r = bossKill[1]!;
    return locale === 'en'
      ? `BOSS DOWN +${r}⚡`
      : locale === 'ja'
        ? `ボス撃破 +${r}⚡`
        : `보스 격파 +${r}⚡`;
  }
  if (text.startsWith('合体成功')) {
    return locale === 'en'
      ? 'Merged! Module upgraded for massive damage!'
      : locale === 'ja'
        ? '合体成功！モジュールが大幅強化されました！'
        : '합체 성공! 모듈 화력이 대폭 상승했습니다!';
  }
  if (text.startsWith('提示：')) {
    return locale === 'en'
      ? 'Tip: Place Support modules adjacent to Weapons to link!'
      : locale === 'ja'
        ? 'ヒント：補助モジュールは武器の上下左右に配置してください！'
        : '팁: 보조 모듈은 무기 상하좌우에 인접 배치해야 연결됩니다!';
  }
  if (text.startsWith('连线激活')) {
    return locale === 'en'
      ? 'Circuit Linked! Adjacent weapon boosted!'
      : locale === 'ja'
        ? '回路リンク完了！隣接武器を強化中！'
        : '회로 연결 완료! 인접 무기를 강화 중입니다!';
  }
  if (text.startsWith('小提示：')) {
    return locale === 'en'
      ? 'Tip: Drag two identical modules together to Merge!'
      : locale === 'ja'
        ? 'ヒント：同じモジュールを重ねると合体して強化されます！'
        : '팁: 같은 모듈 두 개를 겹치면 합체하여 승급합니다!';
  }
  if (text.startsWith('成就解锁：')) {
    const m = /\(\+(\d+)芯片\)/.exec(text);
    const chips = m ? m[1] : '20';
    return locale === 'en'
      ? `Achievement Unlocked! (+${chips} Chips)`
      : locale === 'ja'
        ? `実績解除！(+${chips}チップ)`
        : `업적 달성! (+${chips}칩)`;
  }
  return text;
}

export function getLocalizedBranchLabel(branch: TechBranch, locale: LocaleCode): string {
  if (branch === 'firepower') return t(locale, 'branchFirepower');
  if (branch === 'economy') return t(locale, 'branchEconomy');
  if (branch === 'shield') return t(locale, 'branchShield');
  return t(locale, 'branchEngineering');
}

export function getLocalizedModule(
  kind: ModuleKind,
  locale: LocaleCode,
): {
  readonly name: string;
  readonly shortName: string;
  readonly categoryLabel: string;
  readonly roleTag: string;
  readonly plainSummary: string;
  readonly description: string;
} {
  const base = MODULE_CATALOG[kind];
  const catLabel =
    base.categoryLabel === '武器'
      ? t(locale, 'catWeapon')
      : base.categoryLabel === '辅助'
        ? t(locale, 'catSupport')
        : t(locale, 'catEcon');
  if (locale === 'zh-CN') {
    return {
      name: base.name,
      shortName: base.shortName,
      categoryLabel: catLabel,
      roleTag: base.roleTag,
      plainSummary: base.plainSummary,
      description: base.description,
    };
  }
  const entry = MODULE_I18N[locale][kind];
  return {
    name: entry.name,
    shortName: entry.shortName,
    categoryLabel: catLabel,
    roleTag: entry.roleTag,
    plainSummary: entry.plainSummary,
    description: entry.description,
  };
}

export function getLocalizedProtocol(
  id: string,
  locale: LocaleCode,
): { readonly name: string; readonly tag: string; readonly description: string } {
  const base = PROTOCOL_CATALOG.find((p) => p.id === id);
  if (!base) return { name: id, tag: '', description: '' };
  if (locale === 'zh-CN') {
    return { name: base.name, tag: base.tag, description: base.description };
  }
  return PROTOCOL_I18N[locale][id] ?? { name: base.name, tag: base.tag, description: base.description };
}

export function getLocalizedEnemy(
  kind: EnemyKind,
  locale: LocaleCode,
): { readonly name: string; readonly trait: string } {
  const base = ENEMY_CATALOG[kind];
  if (locale === 'zh-CN') {
    return { name: base.name, trait: base.trait };
  }
  return ENEMY_I18N[locale][kind];
}

export function getLocalizedAscension(
  level: number,
  locale: LocaleCode,
): { readonly name: string; readonly description: string } {
  const clamped = Math.max(0, Math.min(ASCENSION_CATALOG.length - 1, level));
  const base = ASCENSION_CATALOG[clamped]!;
  if (locale === 'zh-CN') {
    return { name: base.name, description: base.description };
  }
  return ASCENSION_I18N[locale][clamped]!;
}

export function getLocalizedTechNode(
  branch: TechBranch,
  tier: number,
  locale: LocaleCode,
): { readonly name: string; readonly description: string } {
  const base = TECH_TREE_CATALOG.find((n) => n.branch === branch && n.tier === tier);
  if (!base) return { name: '', description: '' };
  if (locale === 'zh-CN') {
    return { name: base.name, description: base.description };
  }
  return TECH_I18N[locale][base.id] ?? { name: base.name, description: base.description };
}

export function getLocalizedAchievement(
  id: string,
  locale: LocaleCode,
): { readonly name: string; readonly description: string } {
  const base = ACHIEVEMENT_CATALOG.find((a) => a.id === id);
  if (!base) return { name: id, description: '' };
  if (locale === 'zh-CN') {
    return { name: base.name, description: base.description };
  }
  return ACHIEVEMENT_I18N[locale][id] ?? { name: base.name, description: base.description };
}
