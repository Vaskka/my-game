import { COMPILE_ALLOW_ADS, type EditionType, type LocaleCode } from '@my-game/core';
import { HexCoreApp, type HexCoreSnapshot } from '@my-game/engine';
import { WebPlatformAdapter } from './webAdapter.js';

declare const __ITCH_PLAYTEST__: boolean;

declare global {
  interface Window {
    __GAME_DEBUG__?: {
      readonly getSnapshot: () => HexCoreSnapshot;
      readonly previewEndScreen: (victory: boolean) => void;
      readonly setLocale: (locale: LocaleCode) => void;
    };
  }
}

const VALID_LOCALES = new Set<LocaleCode>(['zh-CN', 'zh-TW', 'en', 'ja', 'ko']);

function resolveInitialLocale(params: URLSearchParams): LocaleCode | null {
  const queryLang = params.get('lang');
  if (queryLang && VALID_LOCALES.has(queryLang as LocaleCode)) {
    return queryLang as LocaleCode;
  }

  const isItch = typeof __ITCH_PLAYTEST__ !== 'undefined' && __ITCH_PLAYTEST__;
  if (!isItch) {
    return null;
  }

  try {
    if (window.localStorage.getItem('hex_core_prefs_v1')) {
      return null;
    }
  } catch {
    // Fall through to navigator language detection
  }

  const nav = (navigator.language || 'en').toLowerCase();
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

function resolveEdition(params: URLSearchParams): EditionType {
  const raw = params.get('edition');
  if (raw === 'steam_demo') {
    return 'steam_demo';
  }
  if (COMPILE_ALLOW_ADS && raw === 'wechat_iaa') {
    return 'wechat_iaa';
  }
  return 'web_playtest';
}

function bootstrap(): void {
  const canvas = document.getElementById('game-canvas');
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error('Missing #game-canvas element.');
  }

  const params = new URLSearchParams(window.location.search);
  const initialLocale = resolveInitialLocale(params);
  if (initialLocale) {
    try {
      const existingRaw = window.localStorage.getItem('hex_core_prefs_v1');
      const existing = existingRaw ? (JSON.parse(existingRaw) as Record<string, unknown>) : {};
      window.localStorage.setItem(
        'hex_core_prefs_v1',
        JSON.stringify({ ...existing, locale: initialLocale }),
      );
    } catch {
      // Ignore storage failures in restricted iframes
    }
  }

  const edition = resolveEdition(params);
  const adapter = new WebPlatformAdapter(canvas, edition);
  const app = new HexCoreApp(adapter, { startInTitle: true });
  app.start();

  if (initialLocale) {
    app.setLocale(initialLocale);
  }

  window.__GAME_DEBUG__ = {
    getSnapshot: () => app.getSnapshot(),
    previewEndScreen: (victory: boolean) => app.debugPreviewEndScreen(victory),
    setLocale: (locale: LocaleCode) => app.setLocale(locale),
  };
}

bootstrap();
