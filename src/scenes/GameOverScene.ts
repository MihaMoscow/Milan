import Phaser from 'phaser';
import { t, sub } from '../i18n';
import type { EndReason, Stats } from '../sim/world';
import { C, CSS, W, button, formatClock, setupCamera, txt } from '../ui/kit';

interface EndData {
  levelId: string;
  seed: number;
  reason: EndReason;
  stats: Stats;
  score: number;
  coins: number;
  karmaStruck: boolean | null;
  clock: number;
  hadBoss?: boolean;
}

export class GameOverScene extends Phaser.Scene {
  constructor() {
    super('GameOver');
  }

  create(d: EndData): void {
    setupCamera(this);
    const won = d.reason === 'arrived';
    const g = this.add.graphics();

    txt(this, W / 2, 40, formatClock(d.clock), { size: 22, color: CSS.muted, origin: [0.5, 0] });
    txt(this, W / 2, 96, t(`end.${d.reason}.title`), {
      pixel: true, size: 20, color: won ? CSS.green : CSS.red, align: 'center', wrap: 360, origin: [0.5, 0.5],
    }).setShadow(4, 4, '#000', 0, false, true);
    const titleSub = sub(`end.${d.reason}.title`);
    if (titleSub) txt(this, W / 2, 128, titleSub, { size: 18, color: CSS.muted, origin: [0.5, 0.5] });

    // Reason card
    const reason = txt(this, 32, 160, t(`end.${d.reason}.text`), { size: 22, wrap: 322 }).setDepth(1);
    const textSub = sub(`end.${d.reason}.text`);
    let bottom = reason.y + reason.height;
    if (textSub) bottom = txt(this, 32, bottom + 2, textSub, { size: 16, color: CSS.muted, wrap: 322 }).setDepth(1).getBottomRight().y;
    const cardH = bottom - 150 + 10;
    g.fillStyle(C.ink).fillRect(24, 154, 346, cardH);
    g.fillStyle(C.panel).fillRect(20, 150, 346, cardH);
    g.lineStyle(3, C.ink).strokeRect(20, 150, 346, cardH);

    // Stats
    const s = d.stats;
    const rows: [string, string][] = [
      ['end.stats.coins', `${d.coins} €`],
      ['end.stats.poo', `${s.poo}`],
      ['end.stats.leftFoot', `${s.leftFoot}`],
      ['end.stats.crashes', `${s.crashes}`],
      ['end.stats.nearMisses', `${s.nearMisses}`],
      ['end.stats.splashes', `${s.splashes}`],
      ['end.stats.umbrellas', `${s.umbrellas}`],
      ['end.stats.rages', `${s.rages}`],
      ...(d.hadBoss ? ([['end.stats.race', s.race ? t('ui.yes') : t('ui.no')]] as [string, string][]) : []),
      ['end.stats.score', `${d.score}`],
    ];
    rows.forEach(([key, val], i) => {
      const y = Math.max(250, 150 + cardH + 16) + i * 25;
      const indent = key === 'end.stats.leftFoot' ? 16 : 0;
      txt(this, 28 + indent, y, (indent ? '↳ ' : '') + t(key), { size: 21, color: indent ? CSS.muted : CSS.cream });
      txt(this, 362, y, val, { size: 22, color: key === 'end.stats.score' ? CSS.yellow : CSS.cream, origin: [1, 0] });
      g.fillStyle(0x3a3d45).fillRect(28, y + 24, 334, 1);
    });

    // Karma: the umbrella you stole may be stolen from you.
    let afterY = Math.max(250, 150 + cardH + 16) + rows.length * 25;
    // The rent maths.
    const rent = txt(this, 28, afterY + 4, t('end.rent', { coins: d.coins, left: `${Math.max(0, 1400 - d.coins)} €` }), { size: 18, color: CSS.yellow, wrap: 334 });
    afterY = rent.y + rent.height + 4;
    if (d.karmaStruck !== null) {
      const key = d.karmaStruck ? 'end.karma.lost' : 'end.karma.safe';
      const top = afterY + 4;
      const k1 = txt(this, 30, top + 6, t(key), { size: 19, color: CSS.bg, wrap: 330 }).setDepth(1);
      const ks = sub(key);
      let kb = k1.y + k1.height;
      if (ks) kb = txt(this, 30, kb + 2, ks, { size: 15, color: '#3a3326', wrap: 330 }).setDepth(1).getBottomRight().y;
      g.fillStyle(C.yellow).fillRect(20, top, 350, kb - top + 8);
      g.lineStyle(3, C.ink).strokeRect(20, top, 350, kb - top + 8);
      afterY = kb + 8;
    }

    const by = Math.max(610, afterY + 16);
    button(this, 30, by, 330, 58, t('ui.retry'), () => this.scene.start('Game', { levelId: d.levelId, seed: d.seed }), {
      fill: C.orange, color: CSS.bg, size: 12, subtitle: sub('ui.retry'),
    });
    button(this, 30, by + 74, 330, 52, t('ui.menu'), () => this.scene.start('Title'));
    txt(this, W / 2, by + 144, t('ui.dailySeed', { seed: d.seed }), { size: 17, color: CSS.muted, origin: [0.5, 0] });
  }
}
