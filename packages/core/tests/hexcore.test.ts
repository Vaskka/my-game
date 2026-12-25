import { describe, expect, it } from 'vitest';
import {
  applyGameAction,
  cellIndex,
  computeBoardSynergies,
  computeGameChecksum,
  createGameState,
  getCell,
  getExpandCellCost,
  getModuleSellValue,
  isCellExpandable,
  isSupportUnlinked,
  MODULE_CATALOG,
  PRISM_DMG_BY_TIER,
  previewModuleDrop,
  stepGame,
  TIER_MULTIPLIERS,
  validateGameState,
} from '../src/index.js';

describe('Hex-Core: Overclock deterministic game rules', () => {
  it('initializes 5x5 matrix with Center Core, 8 unlocked inner slots, starter Laser and CORE LINK', () => {
    const state = createGameState({ seed: 2026, edition: 'steam_premium', startInTitle: false });
    expect(state.phase).toBe('prep');
    expect(state.grid.length).toBe(25);
    expect(state.grid.filter((c) => c.isCore).length).toBe(1);
    expect(state.grid.filter((c) => c.unlocked).length).toBe(8);
    expect(state.grid.filter((c) => !c.unlocked && !c.isCore).length).toBe(16);

    const starterCell = getCell(state.grid, 2, 1);
    expect(starterCell?.module?.kind).toBe('laser');
    expect(starterCell?.module?.tier).toBe(1);

    const syn = computeBoardSynergies(state);
    const starterStats = syn.statsByCell.get(cellIndex(2, 1));
    expect(starterStats).toBeDefined();
    expect(starterStats!.incomingLinks.some((l) => l.kind === 'core')).toBe(true);
    // Core link grants +20% fire rate
    expect(starterStats!.fireRate).toBeCloseTo(MODULE_CATALOG.laser.baseFireRate * 1.2, 4);
  });

  it('supports direct buy-merge, adjacency Prism refraction, move/swap, and 75% sell refund', () => {
    let state = createGameState({ seed: 2026, edition: 'steam_premium', startInTitle: false });
    // Wave 1 starter shop offers: [0]=laser(4), [1]=prism(5), [2]=arc(4)
    const laserOffer = state.shop[0]!;
    const prismOffer = state.shop[1]!;

    // Preview direct merge onto starter Laser at (2, 1)
    const mergePreview = previewModuleDrop(
      state,
      { source: 'shop', kind: laserOffer.kind, tier: laserOffer.tier },
      2,
      1,
    );
    expect(mergePreview.action).toBe('merge');
    expect(mergePreview.resultingTier).toBe(2);

    // Execute direct buy-merge -> Lv.2 Laser!
    state = applyGameAction(state, {
      type: 'BUY_AND_PLACE',
      offerId: laserOffer.offerId,
      col: 2,
      row: 1,
    });
    expect(getCell(state.grid, 2, 1)?.module?.tier).toBe(2);
    expect(state.credits).toBe(8);

    // Place Prism at (1, 1) orthogonally adjacent to Laser (2, 1)
    state = applyGameAction(state, {
      type: 'BUY_AND_PLACE',
      offerId: prismOffer.offerId,
      col: 1,
      row: 1,
    });
    expect(state.credits).toBe(3);

    const syn = computeBoardSynergies(state);
    const laserStats = syn.statsByCell.get(cellIndex(2, 1))!;
    // Lv.2 multiplier * Prism Lv.1 dmg bonus and +1 split target
    expect(laserStats.multiTargets).toBe(2);
    expect(laserStats.damage).toBeCloseTo(
      MODULE_CATALOG.laser.baseDamage * TIER_MULTIPLIERS[2] * (1 + PRISM_DMG_BY_TIER[1]),
      3,
    );

    // Swap Prism (1,1) with empty unlocked cell (3,1) -> still adjacent to (2,1)!
    state = applyGameAction(state, {
      type: 'MOVE_OR_MERGE',
      fromCol: 1,
      fromRow: 1,
      toCol: 3,
      toRow: 1,
    });
    expect(getCell(state.grid, 1, 1)?.module).toBeNull();
    expect(getCell(state.grid, 3, 1)?.module?.kind).toBe('prism');

    // Sell Lv.2 Laser -> refunds ceil(4 * 2 * 0.75) = 6
    const beforeSellCredits = state.credits;
    const expectedRefund = getModuleSellValue('laser', 2);
    expect(expectedRefund).toBe(6);
    state = applyGameAction(state, { type: 'SELL_MODULE', col: 2, row: 1 });
    expect(getCell(state.grid, 2, 1)?.module).toBeNull();
    expect(state.credits).toBe(beforeSellCredits + expectedRefund);
  });

  it('enforces outer cell expansion costs and Steam High-Voltage risk contract', () => {
    let state = createGameState({ seed: 1001, edition: 'steam_premium', startInTitle: false });
    // (2,0) is adjacent to unlocked (2,1); (0,0) is corner not orthogonally adjacent yet
    expect(isCellExpandable(state.grid, 2, 0)).toBe(true);
    expect(isCellExpandable(state.grid, 0, 0)).toBe(false);

    const cost0 = getExpandCellCost(0);
    expect(cost0).toBe(6);
    state = applyGameAction(state, { type: 'UNLOCK_CELL', col: 2, row: 0 });
    expect(getCell(state.grid, 2, 0)?.unlocked).toBe(true);
    expect(state.credits).toBe(12 - cost0);
    expect(state.expandedOuterCount).toBe(1);

    // Steam High-Voltage Expand unlocks 2 cells for free & raises next wave enemy HP +15%
    state = applyGameAction(state, { type: 'HIGH_VOLTAGE_EXPAND' });
    expect(state.expandedOuterCount).toBe(3);
    expect(state.nextWaveEnemyHpMult).toBeCloseTo(1.15, 2);
    expect(state.highVoltageUsesLeft).toBe(2);

    // Steam build strictly ignores WeChat ad expand
    const ignored = applyGameAction(state, { type: 'WECHAT_AD_EXPAND' });
    expect(ignored.expandedOuterCount).toBe(3);
  });

  it('clears Wave 1 combat deterministically and transitions to Protocol Draft & Overload Contract', () => {
    const runWave1 = (seed: number) => {
      let s = createGameState({ seed, edition: 'steam_premium', startInTitle: false });
      s = applyGameAction(s, { type: 'BUY_AND_PLACE', offerId: s.shop[0]!.offerId, col: 2, row: 1 });
      s = applyGameAction(s, { type: 'BUY_AND_PLACE', offerId: s.shop[1]!.offerId, col: 1, row: 1 });
      s = applyGameAction(s, { type: 'START_WAVE' });
      expect(s.phase).toBe('combat');

      let steps = 0;
      while (s.phase === 'combat' && steps < 2500) {
        s = stepGame(s, 33.333);
        expect(validateGameState(s)).toEqual([]);
        steps += 1;
      }
      return s;
    };

    const a = runWave1(7777);
    const b = runWave1(7777);
    expect(a.phase).toBe('draft');
    expect(a.draftChoices.length).toBe(3);
    expect(a.totalKills).toBeGreaterThanOrEqual(11);
    expect(computeGameChecksum(a)).toBe(computeGameChecksum(b));

    // Test Steam Overload Contract (-25% max HP -> activates all 3 draft protocols!)
    const prevMaxHp = a.coreMaxHp;
    const afterAll = applyGameAction(a, { type: 'OVERLOAD_TAKE_ALL_PROTOCOLS' });
    expect(afterAll.phase).toBe('prep');
    expect(afterAll.wave).toBe(2);
    expect(afterAll.overloadContractUsesLeft).toBe(1);
    // Shield matrix protocol could add +25 maxHp if drawn, otherwise maxHp dropped to 75
    const shieldPicked = a.draftChoices.includes('shield_matrix');
    expect(afterAll.coreMaxHp).toBe(shieldPicked ? Math.round(prevMaxHp * 0.75) + 25 : Math.round(prevMaxHp * 0.75));
    expect(Object.keys(afterAll.activeProtocols).length).toBe(3);
  });

  it('activates Emergency Circuit Breaker on first lethal core hit before Game Over', () => {
    let state = createGameState({ seed: 3030, edition: 'steam_premium', startInTitle: false });
    // Sell starter Laser so enemies reach the Core unhindered
    state = applyGameAction(state, { type: 'SELL_MODULE', col: 2, row: 1 });
    state = { ...state, coreHp: 5 };
    state = applyGameAction(state, { type: 'START_WAVE' });

    let breakerSeen = false;
    for (let i = 0; i < 600; i += 1) {
      state = stepGame(state, 33.333);
      if (state.breakerUsed) {
        breakerSeen = true;
        break;
      }
    }

    expect(breakerSeen).toBe(true);
    expect(state.phase).toBe('combat');
    expect(state.coreHp).toBeGreaterThanOrEqual(25);
    expect(state.breakerAvailable).toBe(false);
  });

  it('gates WeChat IAA ad actions exclusively to wechat_iaa edition', () => {
    let wxState = createGameState({ seed: 4040, edition: 'wechat_iaa', startInTitle: false });
    expect(wxState.isAdEnabled).toBe(true);
    wxState = applyGameAction(wxState, { type: 'WECHAT_AD_EXPAND' });
    expect(wxState.expandedOuterCount).toBe(2);
    // High-Voltage Steam contract is disabled in wechat_iaa mode
    const noSteamContract = applyGameAction(wxState, { type: 'HIGH_VOLTAGE_EXPAND' });
    expect(noSteamContract.expandedOuterCount).toBe(2);
  });

  it('progresses 3-step interactive onboarding cleanly and flags unlinked support modules', () => {
    let state = createGameState({ seed: 2026, edition: 'web_playtest', startInTitle: false });
    expect(state.onboardingStep).toBe(0);

    // Step 0 -> Step 1 via direct merge of starter Laser
    state = applyGameAction(state, {
      type: 'BUY_AND_PLACE',
      offerId: state.shop[0]!.offerId,
      col: 2,
      row: 1,
    });
    expect(state.onboardingStep).toBe(1);
    expect(state.coachTipText).toContain('合体成功');

    // Placing Prism at isolated (3,3) triggers unlinked warning & does NOT complete Step 1
    state = applyGameAction(state, {
      type: 'BUY_AND_PLACE',
      offerId: state.shop[1]!.offerId,
      col: 3,
      row: 3,
    });
    expect(isSupportUnlinked(state, 3, 3)).toBe(true);
    expect(state.onboardingStep).toBe(1);
    expect(state.coachTipText).toContain('辅助模块');

    // Moving Prism next to Laser at (1,1) activates link -> Step 2!
    state = applyGameAction(state, {
      type: 'MOVE_OR_MERGE',
      fromCol: 3,
      fromRow: 3,
      toCol: 1,
      toRow: 1,
    });
    expect(isSupportUnlinked(state, 1, 1)).toBe(false);
    expect(state.onboardingStep).toBe(2);

    // Starting Wave 1 completes onboarding -> Step 3!
    state = applyGameAction(state, { type: 'START_WAVE' });
    expect(state.onboardingStep).toBe(3);
  });

  it('allows locking and unlocking shop offers during combat and preserves locked items into the next wave', () => {
    let state = createGameState({ seed: 2026, edition: 'web_playtest', startInTitle: false });
    // Buy starter laser so wave 1 clears easily, leave offer[2] (Arc) unpurchased
    state = applyGameAction(state, {
      type: 'BUY_AND_PLACE',
      offerId: state.shop[0]!.offerId,
      col: 2,
      row: 1,
    });
    state = applyGameAction(state, {
      type: 'BUY_AND_PLACE',
      offerId: state.shop[1]!.offerId,
      col: 1,
      row: 1,
    });
    state = applyGameAction(state, { type: 'START_WAVE' });
    expect(state.phase).toBe('combat');

    const targetOffer = state.shop[2]!;
    expect(targetOffer.purchased).toBe(false);
    expect(targetOffer.locked).toBe(false);

    // Lock during active combat
    state = applyGameAction(state, { type: 'TOGGLE_LOCK_OFFER', offerId: targetOffer.offerId });
    expect(state.shop[2]!.locked).toBe(true);

    // Unlock and re-lock during combat to confirm full toggle behavior
    state = applyGameAction(state, { type: 'TOGGLE_LOCK_OFFER', offerId: targetOffer.offerId });
    expect(state.shop[2]!.locked).toBe(false);
    state = applyGameAction(state, { type: 'TOGGLE_LOCK_OFFER', offerId: targetOffer.offerId });
    expect(state.shop[2]!.locked).toBe(true);

    // Advance combat until wave 1 clears -> draft -> pick protocol -> Wave 2 prep
    for (let i = 0; i < 2000 && state.phase === 'combat'; i += 1) {
      state = stepGame(state, 50);
    }
    expect(state.phase).toBe('draft');
    state = applyGameAction(state, { type: 'PICK_PROTOCOL', protocolId: state.draftChoices[0]! });
    expect(state.phase).toBe('prep');
    expect(state.wave).toBe(2);

    // Locked offer from combat must be preserved into Wave 2's shop!
    expect(state.shop[2]!.offerId).toBe(targetOffer.offerId);
    expect(state.shop[2]!.kind).toBe(targetOffer.kind);
    expect(state.shop[2]!.locked).toBe(true);
  });

  it('doubles settlement chips once per run on IAA editions and strictly blocks on Steam/Web editions', () => {
    for (const iaaEdition of ['wechat_iaa', 'douyin_iaa'] as const) {
      let iaaWin = createGameState({
        seed: 91827,
        edition: iaaEdition,
        startInTitle: false,
      });
      expect(iaaWin.isAdEnabled).toBe(true);
      expect(iaaWin.adChipsDoubled).toBe(false);

      // Simulate clearing Wave 12 into victory settlement
      iaaWin = stepGame(
        {
          ...iaaWin,
          phase: 'combat',
          wave: 12,
          spawnQueue: [],
          enemies: [],
        },
        100,
      );
      expect(iaaWin.phase).toBe('victory');
      const baseEarned = iaaWin.chipsEarned;
      const baseTotal = iaaWin.progress.totalChips;
      expect(baseEarned).toBeGreaterThan(0);

      // First rewarded ad claim doubles settlement chips and adds exact delta to persistent progress
      const doubled = applyGameAction(iaaWin, { type: 'WECHAT_AD_DOUBLE_CHIPS' });
      expect(doubled.adChipsDoubled).toBe(true);
      expect(doubled.chipsEarned).toBe(baseEarned * 2);
      expect(doubled.progress.totalChips).toBe(baseTotal + baseEarned);

      // Second claim in same settlement is strictly idempotent (cannot double-dip)
      const secondAttempt = applyGameAction(doubled, { type: 'WECHAT_AD_DOUBLE_CHIPS' });
      expect(secondAttempt.chipsEarned).toBe(baseEarned * 2);
      expect(secondAttempt.progress.totalChips).toBe(baseTotal + baseEarned);

      // Starting a fresh run resets adChipsDoubled while keeping earned totalChips
      const nextRun = applyGameAction(secondAttempt, { type: 'START_RUN' });
      expect(nextRun.adChipsDoubled).toBe(false);
      expect(nextRun.progress.totalChips).toBe(baseTotal + baseEarned);
    }

    // Steam Premium, Steam Demo, and Web Playtest strictly reject WECHAT_AD_DOUBLE_CHIPS
    for (const nonAdEdition of ['steam_premium', 'steam_demo', 'web_playtest'] as const) {
      const state = stepGame(
        {
          ...createGameState({ seed: 555, edition: nonAdEdition, startInTitle: false }),
          phase: 'combat',
          wave: nonAdEdition === 'steam_demo' ? 8 : 12,
          spawnQueue: [],
          enemies: [],
        },
        100,
      );
      expect(state.phase).toBe('victory');
      const baseEarned = state.chipsEarned;
      const attempted = applyGameAction(state, { type: 'WECHAT_AD_DOUBLE_CHIPS' });
      expect(attempted.adChipsDoubled).toBe(false);
      expect(attempted.chipsEarned).toBe(baseEarned);
    }
  });
});
