import type { LocaleCode } from '@my-game/core';
import { HexCoreApp, type HexCoreSnapshot } from '@my-game/engine';
import { WebPlatformAdapter } from './webAdapter.js';

declare global {
  interface Window {
    __GAME_DEBUG__?: {
      readonly getSnapshot: () => HexCoreSnapshot;
      readonly previewEndScreen: (victory: boolean) => void;
      readonly setLocale: (locale: LocaleCode) => void;
    };
  }
}

function bootstrap(): void {
  const canvas = document.getElementById('game-canvas');
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error('Missing #game-canvas element.');
  }

  const adapter = new WebPlatformAdapter(canvas, 'web_playtest');
  const app = new HexCoreApp(adapter, { startInTitle: true });
  app.start();

  window.__GAME_DEBUG__ = {
    getSnapshot: () => app.getSnapshot(),
    previewEndScreen: (victory: boolean) => app.debugPreviewEndScreen(victory),
    setLocale: (locale: LocaleCode) => app.setLocale(locale),
  };
}

bootstrap();
