import Phaser from 'phaser';
import { t, sub } from '../i18n';
import { settings, saveSettings } from '../settings';
import { dailySeed } from '../sim/rng';
import { levels } from '../content/registry';
import { C, CSS, W, H, button, setupCamera, txt } from '../ui/kit';
import { audio } from '../audio/audio';
import { spriteScale, texKey } from '../ui/sprites';

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('Title');
  }

  create(): void {
    setupCamera(this);
    const seed = dailySeed();

    txt(this, W / 2, 96, t('ui.kicker'), { pixel: true, size: 7, color: CSS.yellow, origin: [0.5, 0.5] });
    txt(this, W / 2, 150, 'MILANO', { pixel: true, size: 32, color: CSS.orange, origin: [0.5, 0.5] }).setShadow(4, 4, '#000', 0, false, true);
    txt(this, W / 2, 196, 'DA SCHIVARE', { pixel: true, size: 20, origin: [0.5, 0.5] }).setShadow(3, 3, '#000', 0, false, true);
    const tag = txt(this, W / 2, 226, t('ui.tagline'), { size: 24, align: 'center', wrap: 320, origin: [0.5, 0] });
    const tagSub = sub('ui.tagline');
    if (tagSub) txt(this, W / 2, tag.y + tag.height + 2, tagSub, { size: 18, color: CSS.muted, align: 'center', wrap: 320, origin: [0.5, 0] });

    button(this, 40, 320, 310, 64, t('ui.start'), () => {
      audio.play('bell');
      this.scene.start('Game', { levelId: levels[0].id, seed });
    }, {
      fill: C.orange, color: CSS.bg, size: 12, subtitle: sub('ui.start'),
    });

    const lang = `${t('ui.language')}: ${settings.lang.toUpperCase()}`;
    button(this, 40, 406, 148, 52, lang, () => {
      settings.lang = settings.lang === 'it' ? 'en' : 'it';
      saveSettings();
      this.scene.restart();
    }, { size: 8 });
    const subs = `${t('ui.subtitles')}: ${settings.subtitles ? t('ui.on') : t('ui.off')}`;
    button(this, 202, 406, 148, 52, subs, () => {
      settings.subtitles = !settings.subtitles;
      saveSettings();
      this.scene.restart();
    }, { size: 7 });
    const sound = `${t('ui.sound')}: ${settings.sound ? t('ui.yes') : t('ui.no')}`;
    button(this, 40, 470, 310, 44, sound, () => {
      settings.sound = !settings.sound;
      audio.setEnabled(settings.sound);
      saveSettings();
      this.scene.restart();
    }, { size: 8 });

    txt(this, W / 2, 530, t('ui.controlsHint'), { size: 18, color: CSS.muted, align: 'center', wrap: 320, origin: [0.5, 0] });
    txt(this, W / 2, 572, t('ui.keysHint'), { size: 16, color: CSS.muted, align: 'center', wrap: 320, origin: [0.5, 0] });
    txt(this, W / 2, 612, t('ui.dailySeed', { seed }), { size: 18, color: CSS.yellow, align: 'center', origin: [0.5, 0] });

    // Skyline with the Duomo, because of course.
    const g = this.add.graphics();
    g.fillStyle(0x22242a).fillRect(0, 740, W, 60).fillRect(10, 690, 40, 60).fillRect(54, 710, 30, 40).fillRect(300, 670, 22, 80).fillRect(330, 700, 50, 50);
    g.fillStyle(0x2c2e35).fillRect(120, 690, 150, 60);
    for (const [x, top] of [[128, 660], [148, 650], [168, 642], [216, 642], [236, 650], [256, 660]]) g.fillRect(x, top, 6, 692 - top);
    g.fillRect(188, 626, 14, 66);
    g.fillStyle(C.yellow).fillRect(193, 620, 4, 6);
    g.fillStyle(0x3a3d45, 0.6).fillRect(0, 720, W, 10);

    // The cast, waiting for you on the sidewalk.
    const cast: [string, string, string, number, boolean][] = [
      ['aznaram', 'ride1', 'base', 52, false], ['player', 'walkA', 'base', 160, false],
      ['dog', 'walk1', 'white', 262, true], ['sciura', 'idle', 'base', 304, false], ['dog', 'sit', 'base', 350, false],
    ];
    for (const [id, frame, variant, x, flip] of cast) {
      const img = this.add.image(x, 770, texKey(id, frame, variant)).setOrigin(0.5, 1).setScale(spriteScale(id)).setFlipX(flip);
      if (id === 'aznaram') this.tweens.add({ targets: img, x: 70, yoyo: true, repeat: -1, duration: 900, ease: 'Sine.easeInOut' });
    }

    // News ticker
    g.fillStyle(C.yellow).fillRect(0, H - 44, W, 44);
    g.fillStyle(C.ink).fillRect(0, H - 47, W, 3);
    const ticker = txt(this, W, H - 22, t('ui.ticker'), {
      size: 20, color: CSS.bg, origin: [0, 0.5],
    });
    this.tweens.add({ targets: ticker, x: -ticker.width, duration: 22000, repeat: -1 });
  }
}
