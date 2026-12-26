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
const PREFS_KEY = 'hex_core_prefs_v1';
const ITCH_EN_DEFAULT_MIGRATION_KEY = 'hex_core_itch_default_en_v2';

function resolveInitialLocale(params: URLSearchParams): LocaleCode | null {
  const queryLang = params.get('lang');
  if (queryLang && VALID_LOCALES.has(queryLang as LocaleCode)) {
    return queryLang as LocaleCode;
  }

  const isItch = typeof __ITCH_PLAYTEST__ !== 'undefined' && __ITCH_PLAYTEST__;
  if (!isItch) {
    return null;
  }

  // Option B: itch.io public playtest bundle always defaults to English ('en') on first visit
  // (regardless of visitor browser locale), while preserving any subsequent manual language switch in Settings.
  try {
    const migrated = window.localStorage.getItem(ITCH_EN_DEFAULT_MIGRATION_KEY) === '1';
    if (!migrated) {
      const existingRaw = window.localStorage.getItem(PREFS_KEY);
      const existing = existingRaw ? (JSON.parse(existingRaw) as Record<string, unknown>) : {};
      window.localStorage.setItem(PREFS_KEY, JSON.stringify({ ...existing, locale: 'en' }));
      window.localStorage.setItem(ITCH_EN_DEFAULT_MIGRATION_KEY, '1');
      return 'en';
    }
    const existingRaw = window.localStorage.getItem(PREFS_KEY);
    if (existingRaw) {
      const parsed = JSON.parse(existingRaw) as { locale?: string };
      if (parsed.locale && VALID_LOCALES.has(parsed.locale as LocaleCode)) {
        return parsed.locale as LocaleCode;
      }
    }
  } catch {
    // Restricted third-party iframe (e.g. Safari ITP / incognito): fall back cleanly to English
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
  const edition = resolveEdition(params);
  const adapter = new WebPlatformAdapter(canvas, edition);

  if (initialLocale) {
    try {
      const existingRaw = window.localStorage.getItem(PREFS_KEY);
      const existing = existingRaw ? (JSON.parse(existingRaw) as Record<string, unknown>) : {};
      const nextRaw = JSON.stringify({ ...existing, locale: initialLocale });
      void adapter.storageSet(PREFS_KEY, nextRaw);
    } catch {
      void adapter.storageSet(PREFS_KEY, JSON.stringify({ locale: initialLocale }));
    }
  }

  const app = new HexCoreApp(adapter, {
    startInTitle: true,
    ...(initialLocale ? { initialLocale } : {}),
  });
  app.start();

  window.__GAME_DEBUG__ = {
    getSnapshot: () => app.getSnapshot(),
    previewEndScreen: (victory: boolean) => app.debugPreviewEndScreen(victory),
    setLocale: (locale: LocaleCode) => app.setLocale(locale),
  };
}

bootstrap();
