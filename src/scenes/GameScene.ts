// Renders the World and feeds it input. All game rules live in src/sim/;
// this file draws sprites, plays sounds and handles the UI.
import Phaser from 'phaser';
import { getLevel, music, simContent } from '../content/registry';
import { t, sub } from '../i18n';
import { audio, type Sfx } from '../audio/audio';
import {
  COMPLAIN_COOLDOWN, COMPLAIN_RADIUS, DT, HOP_COOLDOWN, HOP_TIME, PLAYER_H, PLAYER_W, STARE_COOLDOWN,
  World, type Entity, type GameEvent,
} from '../sim/world';
import { LEASH_HELD, type SciuraBoss } from '../sim/bosses/sciura';
import { Controls, type Action } from '../ui/controls';
import { C, CSS, W, button, formatClock, hex, setupCamera, txt } from '../ui/kit';
import { hasSprite, spriteScale, texKey } from '../ui/sprites';

const HUD_H = 124;
const FIELD_TOP = HUD_H;
const FIELD_BOTTOM = 664;
const PLAYER_SY = FIELD_TOP + 390;
const TILE = 36;
const CROSSWALK_EVERY = 1400;

export interface GameData {
  levelId: string;
  seed: number;
}

export class GameScene extends Phaser.Scene {
  private world!: World;
  private data0!: GameData;
  private controls!: Controls;
  private acc = 0;
  private paused = false;
  private finished = false;
  /** Smoothed camera distance (follows world.cameraD). */
  private camD = 0;
  private nextBass = 0;

  private gField!: Phaser.GameObjects.Graphics;
  private gEnt!: Phaser.GameObjects.Graphics;
  private gTop!: Phaser.GameObjects.Graphics;
  private gHud!: Phaser.GameObjects.Graphics;
  private gCtrl!: Phaser.GameObjects.Graphics;
  private labels = new Map<number, Phaser.GameObjects.Text>();
  private images = new Map<number, Phaser.GameObjects.Image>();
  private playerImg!: Phaser.GameObjects.Image;
  private bossImgs: { boss: Phaser.GameObjects.Image; minions: Phaser.GameObjects.Image[] } | null = null;
  private bossUi!: { name: Phaser.GameObjects.Text; hint: Phaser.GameObjects.Text; bubble: Phaser.GameObjects.Text };
  private hud: Record<string, Phaser.GameObjects.Text> = {};
  private btnLabels: Partial<Record<Action, Phaser.GameObjects.Text>> = {};
  private umbrellaBadge!: Phaser.GameObjects.Text;
  private joyHint!: Phaser.GameObjects.Text;
  private officeLabel!: Phaser.GameObjects.Text;
  private toast!: {
    box: Phaser.GameObjects.Container; bg: Phaser.GameObjects.Rectangle; name: Phaser.GameObjects.Text;
    line: Phaser.GameObjects.Text; sub: Phaser.GameObjects.Text;
  };
  private toastQueue: { key: string; speaker?: string }[] = [];
  private toastUntil = 0;
  private pauseLayer?: Phaser.GameObjects.Container;

  constructor() {
    super('Game');
  }

  init(data: GameData): void {
    this.data0 = data;
    this.acc = 0;
    this.paused = false;
    this.finished = false;
    this.labels = new Map();
    this.images = new Map();
    this.bossImgs = null;
    this.toastQueue = [];
    this.toastUntil = 0;
    this.pauseLayer = undefined;
    this.nextBass = 0;
  }

  create(): void {
    setupCamera(this);
    // ?start=4400 in the URL jumps ahead in the level, handy for testing content.
    const startAt = Number(new URLSearchParams(window.location.search).get('start')) || undefined;
    this.world = new World(getLevel(this.data0.levelId), simContent, this.data0.seed, { startAt });
    this.camD = this.world.cameraD;

    this.gField = this.add.graphics().setDepth(0);
    this.gEnt = this.add.graphics().setDepth(1);
    this.gTop = this.add.graphics().setDepth(4);
    this.officeLabel = txt(this, W / 2, 0, t('ui.office'), { pixel: true, size: 14, color: CSS.bg, origin: [0.5, 0.5] }).setDepth(2);
    this.gHud = this.add.graphics().setDepth(10);
    this.gCtrl = this.add.graphics().setDepth(10);
    this.playerImg = this.add.image(0, 0, texKey('player', 'walkA')).setScale(spriteScale('player'));

    this.buildHud();
    this.buildBossUi();
    this.buildControls();
    this.buildToast();

    this.controls = new Controls(
      this,
      { x0: 0, x1: 205, y0: FIELD_TOP, y1: 844 },
      { x: 334, y: 6, w: 48, h: 48 },
      () => this.togglePause(),
    );
    this.events.once('shutdown', () => {
      this.controls.destroy();
      audio.stopMusic();
    });

    audio.startMusic(music.get(this.world.level.music ?? ''));
    this.handleEvents(this.world.events);
  }

  // ---------------------------------------------------------------- loop

  update(_time: number, delta: number): void {
    if (!this.paused && !this.finished) {
      this.acc += Math.min(delta, 100) / 1000;
      let steps = 0;
      while (this.acc >= DT && steps < 5) {
        this.world.step(this.controls.poll());
        this.handleEvents(this.world.events);
        this.acc -= DT;
        steps++;
        if (this.world.ended) break;
      }
      if (this.world.ended) this.finish();
      this.telegraphBass();
    }
    this.camD += (this.world.cameraD - this.camD) * Math.min(1, delta / 120);
    this.gTop.clear();
    this.drawField();
    this.drawEntities();
    this.drawBoss();
    this.drawPlayer();
    this.drawHud();
    this.drawControls();
    this.updateToast();
  }

  private finish(): void {
    if (this.finished) return;
    this.finished = true;
    const w = this.world;
    audio.stopMusic();
    audio.play(w.ended === 'arrived' ? 'win' : 'lose');
    this.time.delayedCall(1100, () =>
      this.scene.start('GameOver', {
        levelId: this.data0.levelId, seed: this.data0.seed, reason: w.ended, stats: { ...w.stats },
        score: w.score, karmaStruck: w.karmaStruck, clock: w.clock, hadBoss: !!w.level.boss,
      }),
    );
  }

  /** The aznaram's speaker: bass thumps while one is lining up. */
  private telegraphBass(): void {
    if (!this.world.entities.some((e) => e.def.behaviour === 'charger' && e.state === 'telegraph')) return;
    if (this.time.now < this.nextBass) return;
    audio.play('bass');
    this.nextBass = this.time.now + 330;
  }

  // ---------------------------------------------------------------- events

  private handleEvents(events: GameEvent[]): void {
    for (const ev of events) {
      switch (ev.type) {
        case 'narrate':
          if (!ev.key) break;
          if (ev.speaker) {
            // Characters talking interrupt the radio: they react to what just happened.
            this.toastQueue = this.toastQueue.filter((q) => q.speaker);
            this.toastQueue.push({ key: ev.key, speaker: ev.speaker });
            if (this.toastQueue.length === 1) this.toastUntil = Math.min(this.toastUntil, this.time.now + 1200);
          } else {
            this.toastQueue.push({ key: ev.key });
            if (this.toastQueue.length > 2) this.toastQueue.shift();
          }
          break;
        case 'hit': {
          const e = this.entity(ev.entity);
          const sfx: Record<string, Sfx> = { mine: 'splat', charger: 'hit', splash: 'splash' };
          audio.play(sfx[e?.def.behaviour ?? ''] ?? 'hit');
          this.cameras.main.shake(140, 0.006);
          this.popup(e ? t(e.def.label) : '!', CSS.redLight);
          break;
        }
        case 'luck':
          audio.play('splat');
          audio.play('luck');
          this.popup(t('event.luck'), CSS.yellow);
          break;
        case 'nearMiss':
          audio.play('whoosh');
          this.popup(t('event.nearMiss'), CSS.orange);
          break;
        case 'blocked':
          audio.play('block');
          this.popup(t('event.blocked'), CSS.blueLight);
          break;
        case 'stolen':
          audio.play('steal');
          this.popup(t('event.stolen'), CSS.green);
          break;
        case 'caught':
          audio.play('caught');
          this.cameras.main.shake(140, 0.005);
          this.popup(t('event.caught'), CSS.red);
          break;
        case 'frozen':
        case 'bossChat':
          audio.play('stare');
          this.popup(t('event.frozen'), CSS.blueLight);
          break;
        case 'noTarget':
          audio.play('click');
          this.popup(t('event.noTarget'), CSS.muted);
          break;
        case 'complain':
          audio.play('complain');
          this.complainWave();
          break;
        case 'hop':
          audio.play('hop');
          break;
        case 'umbrella':
          audio.play('umbrella');
          break;
        case 'trip':
          audio.play('trip');
          this.cameras.main.shake(160, 0.007);
          this.popup(t('event.trip'), CSS.redLight);
          break;
        case 'bossStart': {
          const boss = this.world.boss;
          audio.play('bell');
          audio.startMusic(music.get(boss?.def.music ?? ''));
          break;
        }
        case 'bossHit':
          audio.play('bossHit');
          this.cameras.main.flash(120, 255, 255, 255);
          this.popup(t('event.bossHit'), CSS.yellow, this.world.boss?.x, this.sy(this.world.boss?.d ?? 0) + 30);
          break;
        case 'bossDown':
          audio.play('bossDown');
          this.popup(t('event.bossDown'), CSS.green);
          break;
        case 'bossGone':
          audio.startMusic(music.get(this.world.level.music ?? ''));
          break;
      }
    }
  }

  private entity(id?: number): Entity | undefined {
    return this.world.entities.find((x) => x.id === id);
  }

  private popup(s: string, color: string, x = this.world.player.x, y = this.sy(this.world.player.d) - 40): void {
    const o = txt(this, x, y, s, { pixel: true, size: 9, color, origin: [0.5, 0.5] }).setDepth(6).setStroke('#000000', 4);
    o.x = Phaser.Math.Clamp(o.x, o.width / 2 + 6, W - o.width / 2 - 6);
    this.tweens.add({ targets: o, y: o.y - 46, alpha: 0, duration: 1100, ease: 'Cubic.easeOut', onComplete: () => o.destroy() });
  }

  private complainWave(): void {
    const p = this.world.player;
    const y = this.sy(p.d);
    const ring = this.add.circle(p.x, y, 10).setStrokeStyle(4, C.red).setDepth(5);
    this.tweens.add({ targets: ring, radius: COMPLAIN_RADIUS, alpha: 0, duration: 380, onComplete: () => ring.destroy() });
    const s = txt(this, p.x, y - 60, t('shout.complain'), { pixel: true, size: 10, color: CSS.red, origin: [0.5, 0.5] })
      .setDepth(6).setStroke('#000000', 4);
    s.x = Phaser.Math.Clamp(s.x, s.width / 2 + 6, W - s.width / 2 - 6);
    this.tweens.add({ targets: s, scale: 1.25, alpha: 0, duration: 900, onComplete: () => s.destroy() });
  }

  // ---------------------------------------------------------------- field

  /** Screen y of a distance. */
  private sy(d: number): number {
    return PLAYER_SY - (d - this.camD);
  }

  private drawField(): void {
    const g = this.gField;
    const lv = this.world.level;
    const cd = this.camD;
    const top = cd + (PLAYER_SY - FIELD_TOP);
    const bottom = cd - (FIELD_BOTTOM - PLAYER_SY);
    g.clear();
    for (const lane of lv.lanes) g.fillStyle(hex(lane.color)).fillRect(lane.from, FIELD_TOP, lane.to - lane.from, FIELD_BOTTOM - FIELD_TOP);

    const sidewalk = lv.lanes.find((l) => l.id === 'sidewalk');
    const road = lv.lanes.find((l) => l.id === 'road');
    const wall = lv.lanes.find((l) => l.id === 'wall');
    const parking = lv.lanes.find((l) => l.id === 'parking');

    if (sidewalk) {
      g.fillStyle(0x000000, 0.08);
      for (let d = Math.floor(bottom / TILE) * TILE; d < top + TILE; d += TILE) {
        const y = this.sy(d);
        if (y > FIELD_TOP && y < FIELD_BOTTOM) g.fillRect(sidewalk.from, y, sidewalk.to - sidewalk.from, 2);
      }
      for (let x = sidewalk.from + TILE; x < sidewalk.to; x += TILE) g.fillRect(x, FIELD_TOP, 2, FIELD_BOTTOM - FIELD_TOP);
      // Manhole covers and cracks, placed deterministically along the walk.
      for (let k = Math.floor(bottom / 520); k * 520 < top + 40; k++) {
        const d = k * 520 + 130;
        const x = sidewalk.from + 24 + ((k * 7919) % (sidewalk.to - sidewalk.from - 48));
        const y = this.sy(d);
        g.fillStyle(0x6b6e76).fillCircle(x, y, 11);
        g.lineStyle(2, 0x4a4c52).strokeCircle(x, y, 11).lineBetween(x - 7, y, x + 7, y).lineBetween(x, y - 7, x, y + 7);
        g.lineStyle(1, 0x000000, 0.25).lineBetween(x + 30, y + 40, x + 44, y + 52).lineBetween(x + 44, y + 52, x + 40, y + 66);
      }
    }

    if (road) {
      g.fillStyle(0x6b6e76);
      g.fillRect(road.from + 32, FIELD_TOP, 3, FIELD_BOTTOM - FIELD_TOP);
      g.fillRect(road.from + 58, FIELD_TOP, 3, FIELD_BOTTOM - FIELD_TOP);
      g.fillStyle(0x2a2c31);
      for (let d = Math.floor(bottom / 24) * 24; d < top + 24; d += 24) g.fillRect(road.from + 28, this.sy(d), 37, 3);
    }

    if (parking) {
      g.fillStyle(0xd9d6ce, 0.5);
      for (let d = Math.floor(bottom / 110) * 110; d < top + 110; d += 110) g.fillRect(parking.from + 4, this.sy(d), parking.to - parking.from - 8, 2);
    }

    if (wall) {
      for (let d = Math.floor((bottom - 300) / 300) * 300; d < top + 300; d += 300) {
        const y = this.sy(d);
        const awning = Math.abs(Math.round(d / 300)) % 3;
        const colors = [0x2e7d5b, 0xb03a2e, 0x2f4a7a];
        for (let i = 0; i < wall.to; i += 16) {
          g.fillStyle(colors[awning]).fillRect(i, y - 62, 8, 10);
          g.fillStyle(C.cream).fillRect(i + 8, y - 62, 8, 10);
        }
        g.fillStyle(0x3a2a1e).fillRect(wall.to - 26, y - 52, 26, 48);
        g.fillStyle(0x8fb3c9, 0.6).fillRect(6, y - 46, 18, 24);
        g.lineStyle(2, 0x3a2a1e).strokeRect(6, y - 46, 18, 24);
      }
    }

    const crossFrom = parking?.from ?? 200;
    for (let d = Math.floor((bottom - CROSSWALK_EVERY) / CROSSWALK_EVERY) * CROSSWALK_EVERY + CROSSWALK_EVERY / 2; d < top + 60; d += CROSSWALK_EVERY) {
      const y = this.sy(d);
      g.fillStyle(0xe8e5dd, 0.9);
      for (let x = crossFrom; x < W; x += 20) g.fillRect(x, y - 28, 10, 56);
    }

    const oy = this.sy(lv.length);
    if (oy > FIELD_TOP - 80 && oy < FIELD_BOTTOM + 40) {
      g.fillStyle(C.yellow).fillRect(0, oy - 60, W, 60);
      g.fillStyle(C.ink).fillRect(0, oy, W, 4);
      for (let x = 20; x < W; x += 60) g.fillStyle(0x8fb3c9).fillRect(x, oy - 50, 30, 20);
      this.officeLabel.setVisible(true).setY(oy - 16);
    } else {
      this.officeLabel.setVisible(false);
    }
  }

  private drawEntities(): void {
    const g = this.gEnt;
    const w = this.world;
    g.clear();
    const seen = new Set<number>();
    const blink = Math.floor(this.time.now / 120) % 2 === 0;

    for (const e of w.entities) {
      const y = this.sy(e.d);
      if (y < FIELD_TOP - 80 || y > FIELD_BOTTOM + 60) continue;
      seen.add(e.id);
      const { w: ew, h: eh } = e.def.size;
      let labelY = y - eh / 2 - 8;
      let showLabel = e.def.behaviour !== 'mine';
      let frame: string | null = null;

      switch (e.def.behaviour) {
        case 'mine':
          frame = e.hit ? 'squashed' : 'idle';
          if (!e.hit) g.lineStyle(1, 0x6b5b3a, 0.8).lineBetween(e.x - 4, y - eh / 2 - 3, e.x - 2, y - eh / 2 - 9).lineBetween(e.x + 3, y - eh / 2 - 3, e.x + 5, y - eh / 2 - 9);
          break;
        case 'charger':
          if (e.state === 'telegraph') {
            g.fillStyle(C.red, blink ? 0.32 : 0.16).fillRect(e.x - ew / 2 - 8, FIELD_TOP, ew + 16, PLAYER_SY + 20 - FIELD_TOP);
            g.lineStyle(2, C.red, 0.9).strokeRect(e.x - ew / 2 - 8, FIELD_TOP, ew + 16, PLAYER_SY + 20 - FIELD_TOP);
            labelY = FIELD_TOP + 14;
          } else {
            frame = Math.floor(this.time.now / 90) % 2 ? 'ride1' : 'ride2';
            if (e.frozen > 0) g.lineStyle(3, 0x8ec5ff).strokeRect(e.x - ew / 2 - 4, y - eh / 2 - 4, ew + 8, eh + 8);
          }
          break;
        case 'splash': {
          const zw = e.def.params?.zoneW ?? 90;
          const zh = e.def.params?.zoneH ?? 60;
          frame = 'idle';
          if (e.state === 'telegraph') {
            g.fillStyle(0x6e96aa, blink ? 0.35 : 0.15).fillRect(e.x, y - zh / 2, zw, zh);
            g.lineStyle(2, 0xcfe6f0, 0.9).strokeRect(e.x, y - zh / 2, zw, zh);
            g.fillStyle(C.yellow).fillRect(e.x + zw / 2 - 10, y - 10, 20, 20);
            g.fillStyle(C.ink).fillRect(e.x + zw / 2 - 2, y - 7, 4, 9).fillRect(e.x + zw / 2 - 2, y + 4, 4, 3);
            if (e.frozen > 0) g.lineStyle(3, 0x8ec5ff).strokeRect(e.x - 2, y - zh / 2 - 2, zw + 4, zh + 4);
          } else if (e.state === 'active') {
            g.fillStyle(0x6e96aa, 0.7).fillRoundedRect(e.x, y - zh / 2, zw, zh, 18);
            g.fillStyle(0xcfe6f0, 0.8);
            for (let i = 0; i < 6; i++) g.fillCircle(e.x + 12 + ((i * 37) % (zw - 20)), y - zh / 3 + ((i * 23) % (zh * 0.6)), 3);
          }
          labelY = y - zh / 2 - 8;
          break;
        }
        case 'stand': {
          const empty = e.state === 'done';
          frame = empty ? 'empty' : 'full';
          if (!empty && w.stealable?.id === e.id) g.lineStyle(3, C.yellow, blink ? 1 : 0.4).strokeRect(e.x - ew / 2 - 5, y - eh / 2 - 6, ew + 10, eh + 12);
          showLabel = !empty;
          break;
        }
      }

      this.drawEntitySprite(e, frame, y, g);

      let label = this.labels.get(e.id);
      if (showLabel) {
        const s = e.def.behaviour === 'charger' && e.state === 'telegraph' ? `${t(e.def.label)} ${t('ui.incoming')}` : t(e.def.label);
        if (!label) {
          label = txt(this, 0, 0, s, { pixel: true, size: 6, color: CSS.cream, origin: [0.5, 1] }).setDepth(3).setStroke('#000000', 3);
          this.labels.set(e.id, label);
        }
        label.setText(s).setPosition(Phaser.Math.Clamp(e.x, label.width / 2 + 4, W - label.width / 2 - 4), labelY).setVisible(true);
      } else if (label) {
        label.setVisible(false);
      }
    }

    for (const [id, label] of this.labels) if (!seen.has(id)) { label.destroy(); this.labels.delete(id); }
    for (const [id, img] of this.images) if (!seen.has(id)) { img.destroy(); this.images.delete(id); }
  }

  private drawEntitySprite(e: Entity, frame: string | null, y: number, g: Phaser.GameObjects.Graphics): void {
    let img = this.images.get(e.id);
    if (!frame) {
      img?.setVisible(false);
      return;
    }
    if (!hasSprite(e.def.sprite)) {
      const { w: ew, h: eh } = e.def.size;
      g.fillStyle(hex(e.def.color)).fillRect(e.x - ew / 2, y - eh / 2, ew, eh);
      return;
    }
    const key = texKey(e.def.sprite, frame);
    if (!img) {
      img = this.add.image(e.x, y, key).setScale(spriteScale(e.def.sprite));
      this.images.set(e.id, img);
    }
    img.setTexture(key).setPosition(Math.round(e.x), Math.round(y)).setVisible(true).setDepth(1.5 + y / 10000);
    img.setAngle(e.state === 'deflected' ? (e.vx > 0 ? 35 : -35) : 0);
  }

  private drawPlayer(): void {
    const w = this.world;
    const p = w.player;
    const g = this.gTop;
    const lift = p.hop > 0 ? Math.sin(Math.PI * (1 - p.hop / HOP_TIME)) * 16 : 0;
    const y = this.sy(p.d);
    const frame = p.hop > 0 ? 'hop' : w.foot === 'left' ? 'walkA' : 'walkB';
    const variant = w.shoes > 66 ? 'base' : w.shoes > 33 ? 'dirty' : 'filthy';

    this.gEnt.fillStyle(0x000000, 0.25).fillEllipse(p.x, y + PLAYER_H / 2, PLAYER_W + 8 - lift / 3, 8);
    this.playerImg
      .setTexture(texKey('player', frame, variant))
      .setPosition(Math.round(p.x), Math.round(y - lift))
      .setDepth(1.5 + y / 10000 + 0.001)
      .setVisible(!(p.stun > 0 && Math.floor(this.time.now / 120) % 2 === 0));

    if (p.shield > 0) {
      const uy = y - lift - PLAYER_H / 2 - 2;
      g.fillStyle(0x4da3ff, 0.9).slice(p.x, uy, 22, Math.PI, 0, false).fillPath();
      g.lineStyle(2, C.ink).beginPath().arc(p.x, uy, 22, Math.PI, 0, false).strokePath();
      g.lineBetween(p.x, uy, p.x, uy + 16);
    }
  }

  // ---------------------------------------------------------------- boss

  private buildBossUi(): void {
    this.bossUi = {
      name: txt(this, 14, FIELD_TOP + 8, '', { pixel: true, size: 7, color: CSS.cream }).setDepth(8).setStroke('#000000', 3),
      hint: txt(this, W / 2, FIELD_TOP + 39, t('boss.hint'), { size: 15, color: CSS.cream, align: 'center', wrap: 360, origin: [0.5, 0] })
        .setDepth(8).setStroke('#000000', 4),
      bubble: txt(this, 0, 0, '...', { pixel: true, size: 10, color: CSS.bg, origin: [0.5, 0.5] }).setDepth(8),
    };
    Object.values(this.bossUi).forEach((o) => o.setVisible(false));
  }

  private drawBoss(): void {
    const b = this.world.boss;
    const g = this.gEnt;
    const ui = this.bossUi;
    if (!b) {
      if (this.bossImgs) {
        this.bossImgs.boss.destroy();
        this.bossImgs.minions.forEach((m) => m.destroy());
        this.bossImgs = null;
      }
      Object.values(ui).forEach((o) => o.setVisible(false));
      return;
    }
    const spr = b.def.sprites;
    if (!this.bossImgs) {
      this.bossImgs = {
        boss: this.add.image(0, 0, texKey(spr.boss, 'idle')).setScale(spriteScale(spr.boss)),
        minions: b.minions.map(() => this.add.image(0, 0, texKey(spr.minion ?? spr.boss, 'sit')).setScale(spriteScale(spr.minion ?? spr.boss))),
      };
    }

    // Leashes: the part she holds up is safe (faint), the rest trips you.
    const h = b.hand;
    const hy = this.sy(h.d);
    b.minions.forEach((m) => {
      const my = this.sy(m.d);
      if (b.leashesSlack) {
        g.lineStyle(2, 0x9e998e, 0.7);
        const cx = (h.x + m.x) / 2, cy = (hy + my) / 2 + 26;
        const curve = new Phaser.Curves.QuadraticBezier(new Phaser.Math.Vector2(h.x, hy), new Phaser.Math.Vector2(cx, cy), new Phaser.Math.Vector2(m.x, my));
        curve.draw(g, 16);
      } else {
        const hx2 = h.x + (m.x - h.x) * LEASH_HELD, hy2 = hy + (my - hy) * LEASH_HELD;
        g.lineStyle(2, 0x7a3b5c, 0.35).lineBetween(h.x, hy, hx2, hy2);
        g.lineStyle(3, 0xe8473b, 0.95).lineBetween(hx2, hy2, m.x, my);
      }
    });

    // Sprites
    const by = this.sy(b.d);
    const angry = b.patience < b.def.patience * 0.67 || b.state === 'outro';
    this.bossImgs.boss
      .setTexture(texKey(spr.boss, b.state === 'chat' ? 'chat' : 'idle', angry ? 'angry' : 'base'))
      .setPosition(Math.round(b.x), Math.round(by)).setDepth(1.5 + by / 10000);
    b.minions.forEach((m, i) => {
      const my = this.sy(m.d);
      const frame = m.sitting ? 'sit' : Math.floor(this.time.now / 110) % 2 ? 'walk1' : 'walk2';
      this.bossImgs!.minions[i]
        .setTexture(texKey(spr.minion ?? spr.boss, frame, m.variant))
        .setPosition(Math.round(m.x), Math.round(my)).setFlipX(m.facing < 0).setDepth(1.5 + my / 10000);
    });

    // Chat: speech bubble + the range you need to be in to complain.
    if (b.state === 'chat') {
      const range = b.def.params.complainRange ?? 230;
      g.lineStyle(2, C.yellow, 0.5).strokeCircle(b.x, by, range);
      g.fillStyle(C.cream).fillRoundedRect(b.x + 14, by - 54, 40, 22, 6);
      g.lineStyle(2, C.ink).strokeRoundedRect(b.x + 14, by - 54, 40, 22, 6);
      ui.bubble.setPosition(b.x + 34, by - 44).setVisible(true);
    } else {
      ui.bubble.setVisible(false);
    }

    // Patience bar
    const top = this.gTop;
    ui.name.setText(`${t(b.def.name)} · ${t('boss.patience')}`).setVisible(true);
    top.fillStyle(C.bg, 0.85).fillRect(10, FIELD_TOP + 20, W - 20, 16);
    top.lineStyle(2, C.ink).strokeRect(10, FIELD_TOP + 20, W - 20, 16);
    top.fillStyle(C.orange).fillRect(12, FIELD_TOP + 22, (W - 24) * (b.patience / b.def.patience), 12);
    for (const ph of b.def.phases) if (ph.until > 0) top.fillStyle(C.ink).fillRect(12 + (W - 24) * (ph.until / b.def.patience), FIELD_TOP + 20, 2, 16);
    ui.hint.setVisible(b.patience === b.def.patience && b.state !== 'outro');
  }

  // ---------------------------------------------------------------- HUD

  private buildHud(): void {
    const lv = this.world.level;
    this.hud.day = txt(this, 18, 14, `${t(lv.day)} · ${t(lv.zone)}`, { pixel: true, size: 8, color: CSS.bg });
    this.hud.clock = txt(this, 150, 6, '08:30', { size: 32, color: CSS.yellow });
    this.hud.deadline = txt(this, 214, 14, `/ ${formatClock(lv.deadlineClock)}`, { size: 18, color: CSS.muted });
    this.hud.score = txt(this, 326, 16, '0', { size: 22, origin: [1, 0] });
    const labels: [string, string, number][] = [
      ['time', CSS.blueLight, 12], ['shoes', CSS.brownLight, 136], ['nerves', CSS.redLight, 260],
    ];
    for (const [k, color, x] of labels) {
      this.hud[`${k}Label`] = txt(this, x, 56, t(`ui.hud.${k}`), { pixel: true, size: 7, color });
      this.hud[`${k}Val`] = txt(this, x + 118, 52, '100%', { size: 15, color: CSS.muted, origin: [1, 0] });
    }
    this.hud.home = txt(this, 12, 96, t('ui.hud.home'), { pixel: true, size: 6, color: CSS.muted });
    this.hud.office = txt(this, 378, 96, t('ui.hud.office'), { pixel: true, size: 6, color: CSS.muted, origin: [1, 0] });
    Object.values(this.hud).forEach((o) => o.setDepth(11));
  }

  private drawHud(): void {
    const g = this.gHud;
    const w = this.world;
    g.clear();
    g.fillStyle(C.bg).fillRect(0, 0, W, HUD_H);
    g.fillStyle(C.ink).fillRect(0, HUD_H - 3, W, 3);

    const day = this.hud.day;
    g.fillStyle(C.orange).fillRect(10, 8, day.width + 16, 24);
    g.lineStyle(2, C.ink).strokeRect(10, 8, day.width + 16, 24);

    this.hud.clock.setText(formatClock(w.clock)).setColor(w.timeLeft < 0.2 ? CSS.red : CSS.yellow);
    this.hud.deadline.setX(this.hud.clock.x + this.hud.clock.width + 6);
    this.hud.score.setText(`${w.score}`);

    g.fillStyle(C.panel).fillRect(336, 8, 44, 44);
    g.lineStyle(3, C.ink).strokeRect(336, 8, 44, 44);
    g.fillStyle(C.cream).fillRect(350, 20, 5, 20).fillRect(361, 20, 5, 20);

    const meters: [string, number, number, number][] = [
      ['time', w.timeLeft, C.blue, 12], ['shoes', w.shoes / 100, C.brown, 136], ['nerves', w.nerves / 100, C.red, 260],
    ];
    for (const [k, v, color, x] of meters) {
      g.fillStyle(C.panel).fillRect(x, 70, 118, 12);
      g.lineStyle(2, C.ink).strokeRect(x, 70, 118, 12);
      const low = v < 0.25 && Math.floor(this.time.now / 250) % 2 === 0;
      g.fillStyle(low ? 0xffffff : color).fillRect(x + 1, 71, Math.max(0, 116 * v), 10);
      this.hud[`${k}Val`].setText(`${Math.round(v * 100)}%`);
    }

    const px0 = 62, px1 = 328;
    g.fillStyle(C.panel).fillRect(px0, 98, px1 - px0, 6);
    g.fillStyle(C.yellow).fillRect(px0, 98, (px1 - px0) * w.progress, 6);
    const lb = w.level.boss;
    if (lb) g.fillStyle(C.red).fillRect(px0 + (px1 - px0) * (lb.at / w.level.length) - 2, 94, 4, 14);
    g.fillStyle(C.cream).fillRect(px0 + (px1 - px0) * w.progress - 3, 93, 6, 16);
  }

  // ---------------------------------------------------------------- controls

  private buildControls(): void {
    const keys: Record<Action, string> = { stare: 'ui.btn.stare', complain: 'ui.btn.complain', umbrella: 'ui.btn.umbrella', hop: 'ui.btn.hop' };
    const pos: Record<Action, [number, number]> = { stare: [252, 712], complain: [340, 712], umbrella: [252, 792], hop: [340, 792] };
    for (const a of Object.keys(keys) as Action[]) {
      this.btnLabels[a] = txt(this, pos[a][0], pos[a][1] + 38, t(keys[a]), { pixel: true, size: 6, origin: [0.5, 0] }).setDepth(11);
    }
    this.umbrellaBadge = txt(this, 276, 682, '0', { pixel: true, size: 8, color: CSS.bg, origin: [0.5, 0.5] }).setDepth(12);
    this.joyHint = txt(this, 100, 800, t('ui.drag'), { pixel: true, size: 7, color: CSS.muted, origin: [0.5, 0.5] }).setDepth(11);
  }

  private drawControls(): void {
    const g = this.gCtrl;
    const w = this.world;
    const c = this.controls;
    g.clear();
    g.fillStyle(C.bg).fillRect(0, FIELD_BOTTOM, W, 844 - FIELD_BOTTOM);
    g.fillStyle(C.ink).fillRect(0, FIELD_BOTTOM, W, 3);

    g.lineStyle(2, 0x5a5d65).strokeRoundedRect(14, FIELD_BOTTOM + 14, 180, 150, 16);
    if (c.joy) {
      g.fillStyle(0xffffff, 0.08).fillCircle(c.joy.ox, c.joy.oy, 48);
      g.lineStyle(2, C.yellow, 0.5).strokeCircle(c.joy.ox, c.joy.oy, 48);
      const kx = c.joy.ox + c.mx * 48, ky = c.joy.oy - c.my * 48;
      g.fillStyle(C.panel).fillCircle(kx, ky, 24);
      g.lineStyle(3, C.ink).strokeCircle(kx, ky, 24);
      this.joyHint.setVisible(false);
    } else {
      g.fillStyle(C.panel).fillCircle(104, 750, 26);
      g.lineStyle(3, C.ink).strokeCircle(104, 750, 26);
      this.joyHint.setVisible(true);
    }

    const stealing = !!w.stealable;
    const b: SciuraBoss | null = w.boss;
    const cd: Record<Action, number> = {
      stare: w.cooldowns.stare / STARE_COOLDOWN,
      complain: w.cooldowns.complain / COMPLAIN_COOLDOWN,
      hop: w.player.hopCd / HOP_COOLDOWN,
      umbrella: stealing || w.player.umbrellas > 0 ? 0 : 1,
    };
    const fills: Record<Action, number> = { stare: C.panel, complain: C.red, hop: C.orange, umbrella: stealing ? C.yellow : 0x2f4a7a };
    // During the boss, pulse the button the player should press next.
    const pulse = Math.floor(this.time.now / 250) % 2 === 0;
    const suggest: Action | null = b ? (b.state === 'fight' && cd.stare === 0 ? 'stare' : b.state === 'chat' ? 'complain' : null) : null;
    for (const btn of c.buttons) {
      const pressed = this.time.now - c.flash[btn.id] < 120;
      const r = pressed ? btn.r - 3 : btn.r;
      g.fillStyle(C.ink).fillCircle(btn.x + 3, btn.y + 3, btn.r);
      g.fillStyle(fills[btn.id], cd[btn.id] > 0 ? 0.45 : 1).fillCircle(btn.x, btn.y, r);
      g.lineStyle(3, suggest === btn.id && pulse ? C.yellow : C.ink).strokeCircle(btn.x, btn.y, r);
      if (cd[btn.id] > 0 && cd[btn.id] < 1) {
        g.lineStyle(5, C.yellow).beginPath().arc(btn.x, btn.y, r - 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - cd[btn.id]), false).strokePath();
      }
      this.drawIcon(g, btn.id, btn.x, btn.y, stealing);
    }
    this.btnLabels.umbrella!.setText(stealing ? t('ui.btn.steal') : t('ui.btn.umbrella')).setColor(stealing ? CSS.yellow : CSS.cream);
    g.fillStyle(C.cream).fillCircle(276, 682, 10);
    g.lineStyle(2, C.ink).strokeCircle(276, 682, 10);
    this.umbrellaBadge.setText(`${w.player.umbrellas}`);
  }

  private drawIcon(g: Phaser.GameObjects.Graphics, a: Action, x: number, y: number, stealing: boolean): void {
    g.lineStyle(3, C.cream);
    switch (a) {
      case 'stare':
        g.strokeEllipse(x, y, 30, 16);
        g.fillStyle(C.cream).fillCircle(x, y, 4);
        g.lineBetween(x - 12, y - 12, x - 5, y - 8).lineBetween(x + 12, y - 12, x + 5, y - 8);
        break;
      case 'complain':
        g.fillStyle(C.cream).fillTriangle(x - 10, y, x + 6, y - 11, x + 6, y + 11).fillRect(x - 14, y - 4, 6, 8);
        g.beginPath().arc(x + 8, y, 9, -0.8, 0.8, false).strokePath();
        break;
      case 'umbrella':
        g.lineStyle(3, stealing ? C.bg : C.cream);
        g.beginPath().arc(x, y + 2, 13, Math.PI, 0, false).closePath().strokePath();
        g.lineBetween(x, y + 2, x, y + 13);
        break;
      case 'hop':
        g.fillStyle(C.bg).fillTriangle(x, y - 13, x - 11, y + 2, x + 11, y + 2).fillRect(x - 4, y + 2, 8, 9);
        break;
    }
  }

  // ---------------------------------------------------------------- narrator toast

  private buildToast(): void {
    const bg = this.add.rectangle(0, 0, 370, 70, C.bg).setOrigin(0).setStrokeStyle(3, C.yellow);
    const name = txt(this, 10, 7, t('radio.name'), { pixel: true, size: 6, color: CSS.yellow });
    const line = txt(this, 10, 20, '', { size: 18, wrap: 350 });
    const subT = txt(this, 10, 44, '', { size: 15, color: CSS.muted, wrap: 350 });
    const box = this.add.container(10, FIELD_BOTTOM - 80, [bg, name, line, subT]).setDepth(9).setVisible(false);
    this.toast = { box, bg, name, line, sub: subT };
  }

  private updateToast(): void {
    const now = this.time.now;
    if (now < this.toastUntil) return;
    const next = this.toastQueue.shift();
    if (!next) {
      this.toast.box.setVisible(false);
      return;
    }
    const tt = this.toast;
    const isBoss = !!next.speaker;
    tt.name.setText(isBoss ? t(next.speaker!) : t('radio.name')).setColor(isBoss ? CSS.orange : CSS.yellow);
    tt.bg.setStrokeStyle(3, isBoss ? C.orange : C.yellow);
    tt.line.setText(isBoss ? `"${t(next.key)}"` : t(next.key));
    const s = sub(next.key);
    tt.sub.setText(s ?? '').setY(tt.line.y + tt.line.height + 2);
    const h = (s ? tt.sub.y + tt.sub.height : tt.line.y + tt.line.height) + 8;
    tt.bg.setSize(370, h);
    tt.box.setY(FIELD_BOTTOM - h - 8).setVisible(true);
    this.toastUntil = now + (this.toastQueue.length > 2 ? 2200 : 3600);
  }

  // ---------------------------------------------------------------- pause

  private togglePause(): void {
    if (this.finished) return;
    this.paused = !this.paused;
    if (this.paused) {
      audio.stopMusic();
      const shade = this.add.rectangle(0, 0, W, 844, 0x000000, 0.7).setOrigin(0).setInteractive();
      const title = txt(this, W / 2, 300, t('ui.paused'), { pixel: true, size: 20, color: CSS.yellow, origin: [0.5, 0.5] });
      const resume = button(this, 70, 360, 250, 56, t('ui.resume'), () => this.togglePause(), { fill: C.orange, color: CSS.bg, subtitle: sub('ui.resume') });
      const menu = button(this, 70, 436, 250, 52, t('ui.menu'), () => this.scene.start('Title'));
      this.pauseLayer = this.add.container(0, 0, [shade, title, resume, menu]).setDepth(50);
    } else {
      this.pauseLayer?.destroy();
      this.pauseLayer = undefined;
      this.acc = 0;
      const id = this.world.boss ? this.world.boss.def.music : this.world.level.music;
      audio.startMusic(music.get(id ?? ''));
    }
  }
}
