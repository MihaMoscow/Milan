import Phaser from 'phaser';
import { W, H, RES } from './ui/kit';
import { TitleScene } from './scenes/TitleScene';
import { GameScene } from './scenes/GameScene';
import { GameOverScene } from './scenes/GameOverScene';

async function fontsReady(): Promise<void> {
  const load = Promise.all([document.fonts.load('16px "Press Start 2P"'), document.fonts.load('16px VT323')]);
  await Promise.race([load, new Promise((r) => setTimeout(r, 2500))]);
}

fontsReady().then(() => {
  new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    backgroundColor: '#15161A',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH, width: W * RES, height: H * RES },
    input: { activePointers: 4 },
    scene: [TitleScene, GameScene, GameOverScene],
  });
});
