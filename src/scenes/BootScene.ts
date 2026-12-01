import Phaser from 'phaser';
import { buildSpriteTextures } from '../ui/sprites';

/** Builds every sprite texture once, then shows the title screen. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    buildSpriteTextures(this);
    this.scene.start('Title');
  }
}
