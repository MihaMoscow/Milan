import Phaser from 'phaser';
import { W, H, RES } from './ui/kit';
import { BootScene } from './scenes/BootScene';
import { TitleScene } from './scenes/TitleScene';
import { audio } from './audio/audio';
import { settings } from './settings';
import { GameScene } from './scenes/GameScene';
import { GameOverScene } from './scenes/GameOverScene';

async function fontsReady(): Promise<void> {
  const load = Promise.all([document.fonts.load('16px "Press Start 2P"'), document.fonts.load('16px VT323')]);
  await Promise.race([load, new Promise((r) => setTimeout(r, 2500))]);
}

// Browsers only allow sound after a user gesture.
audio.setEnabled(settings.sound);
const unlock = () => {
  audio.unlock();
  audio.resumeMusic();
};
window.addEventListener('pointerdown', unlock);
window.addEventListener('keydown', unlock);

fontsReady().then(() => {
  new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    backgroundColor: '#15161A',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH, width: W * RES, height: H * RES },
    input: { activePointers: 4 },
    scene: [BootScene, TitleScene, GameScene, GameOverScene],
  });
});
