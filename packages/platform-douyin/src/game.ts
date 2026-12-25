import { HexCoreApp } from '@my-game/engine';
import { DouyinPlatformAdapter } from './douyinAdapter.js';

function bootstrapDouyinMiniGame(): void {
  const adapter = new DouyinPlatformAdapter();
  const app = new HexCoreApp(adapter, { startInTitle: true });
  app.start();
}

bootstrapDouyinMiniGame();
