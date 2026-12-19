import { HexCoreApp } from '@my-game/engine';
import { WechatPlatformAdapter } from './wechatAdapter.js';

function bootstrapWechatMiniGame(): void {
  const adapter = new WechatPlatformAdapter();
  const app = new HexCoreApp(adapter, { startInTitle: true });
  app.start();
}

bootstrapWechatMiniGame();
