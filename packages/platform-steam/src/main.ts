import type { LocaleCode } from '@my-game/core';
import { HexCoreApp, type HexCoreSnapshot } from '@my-game/engine';
import { SteamPlatformAdapter, type SteamEdition } from './steamAdapter.js';

declare const __STEAM_EDITION__: SteamEdition;
declare const __STEAM_APP_ID__: string;

declare global {
  interface Window {
    __GAME_DEBUG__?: {
      readonly getSnapshot: () => HexCoreSnapshot;
      readonly previewEndScreen: (victory: boolean) => void;
      readonly setLocale: (locale: LocaleCode) => void;
    };
  }
}

function detectSystemLocale(): LocaleCode {
  const nav = (
    typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'en'
  ).toLowerCase();
  if (nav.startsWith('zh-tw') || nav.startsWith('zh-hk') || nav.startsWith('zh-hant')) {
    return 'zh-TW';
  }
  if (nav.startsWith('zh')) {
    return 'zh-CN';
  }
  if (nav.startsWith('ja')) {
    return 'ja';
  }
  if (nav.startsWith('ko')) {
    return 'ko';
  }
  return 'en';
}

function bootstrapSteam(): void {
  const canvas = document.getElementById('game-canvas');
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error('Missing #game-canvas element.');
  }

  const edition: SteamEdition =
    typeof __STEAM_EDITION__ !== 'undefined' ? __STEAM_EDITION__ : 'steam_premium';
  const appId = typeof __STEAM_APP_ID__ !== 'undefined' ? __STEAM_APP_ID__ : '480';

  const adapter = new SteamPlatformAdapter(canvas, edition, appId);
  if (adapter.isAdEnabled) {
    throw new Error('Fatal: Steam edition must never enable ads.');
  }

  const app = new HexCoreApp(adapter, {
    startInTitle: true,
    initialLocale: detectSystemLocale(),
  });
  app.start();

  window.__GAME_DEBUG__ = {
    getSnapshot: () => app.getSnapshot(),
    previewEndScreen: (victory: boolean) => app.debugPreviewEndScreen(victory),
    setLocale: (locale: LocaleCode) => app.setLocale(locale),
  };
}

bootstrapSteam();
