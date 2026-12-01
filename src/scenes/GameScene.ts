// Renders the World and feeds it input. All game rules live in src/sim/;
// this file draws the street, plays sounds and handles the UI.
import Phaser from 'phaser';
import { getLevel, music, simContent } from '../content/registry';
import { t, sub } from '../i18n';
import { audio, type Sfx } from '../audio/audio';
import { DT, JUMP_TIME, PLAYER_H, PLAYER_W, RAGE_MAX, STREET_W, STREET_X0, World, type Entity, type GameEvent } from '../sim/world';
import { Controls } from '../ui/controls';
import { C, CSS, W, button, formatClock, hex, setupCamera, txt } from '../ui/kit';
import { hasSprite, spriteScale, texKey } from '../ui/sprites';

const HUD_H = 124;
const FIELD_TOP = HUD_H;
const FIELD_BOTTOM = 744;
const PLAYER_SY = FIELD_BOTTOM - 140;
const TILE = 37;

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
  private nextWarn = 0;

  private gField!: Phaser.GameObjects.Graphics;
  private gEnt!: Phaser.GameObjects.Graphics;
  private gTop!: Phaser.GameObjects.Graphics;
  private gHud!: Phaser.GameObjects.Graphics;
  private gCtrl!: Phaser.GameObjects.Graphics;
  private labels = new Map<number, Phaser.GameObjects.Text>();
  private images = new Map<string, Phaser.GameObjects.Image>();
  private usedImages = new Set<string>();
  private signs = new Map<string, Phaser.GameObjects.Text>();
  private usedSigns = new Set<string>();
  private playerImg!: Phaser.GameObjects.Image;
  private hud: Record<string, Phaser.GameObjects.Text> = {};
  private ui: Record<string, Phaser.GameObjects.Text> = {};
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
    this.signs = new Map();
    this.toastQueue = [];
    this.toastUntil = 0;
    this.pauseLayer = undefined;
    this.nextWarn = 0;
  }

  create(): void {
    setupCamera(this);
    // ?start=4400 in the URL jumps ahead in the level, handy for testing content.
    const startAt = Number(new URLSearchParams(window.location.search).get('start')) || undefined;
    this.world = new World(getLevel(this.data0.levelId), simContent, this.data0.seed, { startAt });

    this.gField = this.add.graphics().setDepth(0);
    this.gEnt = this.add.graphics().setDepth(1);
    this.gTop = this.add.graphics().setDepth(4);
    this.gHud = this.add.graphics().setDepth(10);
    this.gCtrl = this.add.graphics().setDepth(10);
    this.playerImg = this.add.image(0, 0, texKey('player', 'walkA')).setScale(spriteScale('player'));

    this.buildHud();
    this.buildUi();
    this.buildToast();

    this.controls = new Controls(this, { x: 334, y: 6, w: 48, h: 48 }, () => this.togglePause());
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
      this.warningSounds();
    }
    this.usedImages.clear();
    this.gTop.clear();
    this.gEnt.clear();
    this.drawField();
    this.drawEntities();
    this.drawRace();
    this.drawPlayer();
    for (const [key, img] of this.images) if (!this.usedImages.has(key)) img.setVisible(false);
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
        score: w.score, coins: w.coins, karmaStruck: w.karmaStruck, clock: w.clock, hadBoss: !!w.level.boss,
      }),
    );
  }

  /** Audio warnings: bass while an aznaram lines up, the bell while a tram is coming. */
  private warningSounds(): void {
    if (this.time.now < this.nextWarn) return;
    const lining = this.world.entities.filter((e) => e.def.behaviour === 'charger' && e.state === 'telegraph');
    if (!lining.length) return;
    const tram = lining.some((e) => e.def.params?.unblastable);
    audio.play(tram ? 'bell' : 'bass');
    this.nextWarn = this.time.now + (tram ? 600 : 330);
  }

  // ---------------------------------------------------------------- events

  private handleEvents(events: GameEvent[]): void {
    for (const ev of events) {
      switch (ev.type) {
        case 'narrate':
          if (!ev.key) break;
          if (ev.speaker) {
            this.toastQueue = this.toastQueue.filter((q) => q.speaker);
            this.toastQueue.push({ key: ev.key, speaker: ev.speaker });
            if (this.toastQueue.length === 1) this.toastUntil = Math.min(this.toastUntil, this.time.now + 1000);
          } else {
            this.toastQueue.push({ key: ev.key });
            if (this.toastQueue.length > 2) this.toastQueue.shift();
          }
          break;
        case 'coin':
          audio.play('coin');
          break;
        case 'lane':
          audio.play('lane');
          break;
        case 'jump':
          audio.play('hop');
          break;
        case 'hit': {
          const e = this.entity(ev.entity);
          const sfx: Record<string, Sfx> = { mine: 'splat', charger: 'hit', splash: 'splash' };
          audio.play(sfx[e?.def.behaviour ?? ''] ?? 'hit');
          this.cameras.main.shake(140, 0.006);
          this.popup(e ? t(e.def.label) : '!', CSS.redLight);
          break;
        }
        case 'crash':
          audio.play('hit');
          this.cameras.main.shake(180, 0.009);
          this.popup(t('event.crash'), CSS.red);
          break;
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
        case 'umbrella':
          audio.play('umbrella');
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
        case 'rageReady':
          audio.play('luck');
          this.popup(t('event.rageReady'), CSS.red);
          break;
        case 'blast':
          audio.play('complain');
          audio.play('bossHit');
          this.blastFx();
          break;
        case 'tramIgnores':
          this.popup(t('event.tramIgnores'), CSS.yellow, W / 2, PLAYER_SY - 100);
          break;
        case 'bossStart': {
          audio.play('bell');
          audio.startMusic(music.get(this.world.race?.def.music ?? ''));
          break;
        }
        case 'shove':
          audio.play('caught');
          this.cameras.main.shake(150, 0.007);
          this.popup(t('event.shove'), CSS.redLight);
          break;
        case 'stumble': {
          const r = this.world.race;
          audio.play('trip');
          if (r) this.popup(t('event.stumble'), CSS.yellow, r.x, this.sy(r.d) - 40);
          break;
        }
        case 'raceWon':
          audio.play('bossDown');
          audio.play('bell');
          break;
        case 'raceLost':
          audio.play('lose');
          audio.startMusic(music.get(this.world.level.music ?? ''));
          break;
      }
    }
  }

  private entity(id?: number): Entity | undefined {
    return this.world.entities.find((x) => x.id === id);
  }

  private popup(s: string, color: string, x = this.world.player.x, y = this.sy(this.world.player.d) - 44): void {
    const o = txt(this, x, y, s, { pixel: true, size: 9, color, origin: [0.5, 0.5] }).setDepth(6).setStroke('#000000', 4);
    o.x = Phaser.Math.Clamp(o.x, o.width / 2 + 6, W - o.width / 2 - 6);
    this.tweens.add({ targets: o, y: o.y - 46, alpha: 0, duration: 1100, ease: 'Cubic.easeOut', onComplete: () => o.destroy() });
  }

  private blastFx(): void {
    const p = this.world.player;
    const y = this.sy(p.d);
    this.cameras.main.flash(160, 255, 240, 220);
    this.cameras.main.shake(220, 0.01);
    const ring = this.add.circle(p.x, y, 10).setStrokeStyle(6, C.red).setDepth(5);
    this.tweens.add({ targets: ring, radius: 340, alpha: 0, duration: 500, onComplete: () => ring.destroy() });
    const s = txt(this, W / 2, y - 120, t('event.blast'), { pixel: true, size: 16, color: CSS.red, origin: [0.5, 0.5] })
      .setDepth(6).setStroke('#000000', 6);
    this.tweens.add({ targets: s, scale: 1.4, alpha: 0, duration: 1200, ease: 'Cubic.easeOut', onComplete: () => s.destroy() });
  }

  // ---------------------------------------------------------------- helpers

  private sy(d: number): number {
    return PLAYER_SY - (d - this.world.cameraD);
  }

  /** A pooled image, shown this frame. */
  private img(key: string, texture: string, scale: number): Phaser.GameObjects.Image {
    let im = this.images.get(key);
    if (!im) {
      im = this.add.image(0, 0, texture).setScale(scale);
      this.images.set(key, im);
    }
    this.usedImages.add(key);
    return im.setTexture(texture).setScale(scale).setVisible(true).setAngle(0).setFlipX(false).setAlpha(1);
  }

  // ---------------------------------------------------------------- street

  private drawField(): void {
    const g = this.gField;
    const w = this.world;
    const lv = w.level;
    const lw = w.laneW;
    const top = w.cameraD + (PLAYER_SY - FIELD_TOP);
    const bottom = w.cameraD - (FIELD_BOTTOM - PLAYER_SY);
    const H = FIELD_BOTTOM - FIELD_TOP;
    const streetR = STREET_X0 + STREET_W;
    const laneL = (i: number) => STREET_X0 + i * lw;
    const idx = (id: string) => lv.lanes.findIndex((l) => l.id === id);
    const each = (step: number, offset: number, fn: (d: number, y: number, k: number) => void) => {
      for (let d = Math.floor((bottom - offset - step) / step) * step + offset; d < top + step; d += step) fn(d, this.sy(d), Math.round((d - offset) / step));
    };
    g.clear();

    lv.lanes.forEach((lane, i) => g.fillStyle(hex(lane.color)).fillRect(laneL(i), FIELD_TOP, lw, H));

    // Sidewalk tiles.
    const shops = idx('shops'), side = idx('sidewalk'), park = idx('parking'), road = idx('road');
    const walkFrom = laneL(Math.max(0, Math.min(shops, side)));
    const walkTo = park >= 0 ? laneL(park) : laneL(side + 1);
    g.fillStyle(0x000000, 0.08);
    each(TILE, 0, (_d, y) => g.fillRect(walkFrom, y, walkTo - walkFrom, 2));
    for (let x = walkFrom + TILE; x < walkTo; x += TILE) g.fillRect(x, FIELD_TOP, 2, H);
    if (park >= 0) {
      g.fillStyle(0xd9d6ce).fillRect(laneL(park) - 2, FIELD_TOP, 4, H);
      g.fillStyle(0xd9d6ce, 0.5);
      each(110, 0, (_d, y) => g.fillRect(laneL(park) + 6, y, lw - 12, 2));
    }
    if (road >= 0) {
      const rx = laneL(road) + lw / 2;
      g.fillStyle(0xe8e5dd, 0.55);
      each(90, 0, (_d, y) => g.fillRect(laneL(road) + 3, y, 3, 40));
      g.fillStyle(0x2a2c31);
      each(24, 0, (_d, y) => g.fillRect(rx - 20, y, 40, 4));
      g.fillStyle(0x8a8d93).fillRect(rx - 15, FIELD_TOP, 3, H).fillRect(rx + 12, FIELD_TOP, 3, H);
    }

    // Manhole covers and drain grates.
    each(520, 130, (_d, y, k) => {
      const x = laneL(side) + 14 + (Math.abs(k * 7919) % (lw - 28));
      g.fillStyle(0x6b6e76).fillCircle(x, y, 10);
      g.lineStyle(2, 0x4a4c52).strokeCircle(x, y, 10).lineBetween(x - 6, y, x + 6, y).lineBetween(x, y - 6, x, y + 6);
    });

    // Buildings on both sides: the street is narrow.
    const facade = [0xb89d78, 0xc9a982, 0xa8876a, 0xd2b48c];
    const awnings = [0x2e7d5b, 0xb03a2e, 0x2f4a7a, 0x7a3b5c, 0xf26b1d];
    const signs = lv.shops ?? [];
    each(240, 0, (_d, y, k) => {
      const kk = Math.abs(k);
      // left: shopfronts with signs
      g.fillStyle(facade[kk % facade.length]).fillRect(0, y - 240, STREET_X0, 240);
      g.fillStyle(0x000000, 0.25).fillRect(STREET_X0 - 3, y - 240, 3, 240);
      g.fillStyle(0x3a2a1e).fillRect(STREET_X0 - 14, y - 70, 14, 46);
      g.fillStyle(0x8fb3c9, 0.75).fillRect(STREET_X0 - 16, y - 150, 16, 60);
      g.lineStyle(2, 0x3a2a1e).strokeRect(STREET_X0 - 16, y - 150, 16, 60);
      for (let i = 0; i < 4; i++) g.fillStyle(i % 2 ? C.cream : awnings[kk % awnings.length]).fillRect(STREET_X0 - 22, y - 160 + i * 16, 22, 8);
      if (signs.length) this.sign(`s${k}`, signs[kk % signs.length], 14, y - 120);
      // right: the opposite sidewalk and buildings
      g.fillStyle(0x8f8c85).fillRect(streetR, y - 240, 14, 240);
      g.fillStyle(0xd9d6ce).fillRect(streetR, y - 240, 2, 240);
      g.fillStyle(facade[(kk + 2) % facade.length]).fillRect(streetR + 14, y - 240, W - streetR - 14, 240);
      g.fillStyle(0x8fb3c9, 0.7).fillRect(streetR + 20, y - 200, 12, 18).fillRect(streetR + 20, y - 120, 12, 18);
      g.fillStyle(0x2a2c31).fillRect(streetR + 4, y - 40, 6, 6);
    });

    // Zebra crossings placed by chunks.
    for (const cd of w.crosswalks) {
      const y = this.sy(cd);
      if (y < FIELD_TOP - 40 || y > FIELD_BOTTOM + 40) continue;
      g.fillStyle(0xe8e5dd, 0.92);
      for (let x = STREET_X0 + 4; x < streetR; x += 18) g.fillRect(x, y - 26, 10, 52);
    }

    // Tram stop at the end of the race.
    const stop = w.raceStopD;
    if (stop !== null) {
      const y = this.sy(stop);
      if (y > FIELD_TOP - 60 && y < FIELD_BOTTOM + 30) {
        g.fillStyle(C.yellow).fillRect(STREET_X0, y - 6, STREET_W, 6);
        g.fillStyle(C.ink).fillRect(STREET_X0, y, STREET_W, 2);
        this.label('stop', `${t('ui.stop')} · ${t('ui.raceLabel')}`, W / 2, y - 14, CSS.yellow);
      } else this.hideLabel('stop');
    }

    // The office.
    const oy = this.sy(lv.length);
    if (oy > FIELD_TOP - 80 && oy < FIELD_BOTTOM + 40) {
      g.fillStyle(C.yellow).fillRect(0, oy - 70, W, 70);
      g.fillStyle(C.ink).fillRect(0, oy, W, 4);
      for (let x = 20; x < W; x += 60) g.fillStyle(0x8fb3c9).fillRect(x, oy - 60, 30, 22);
      this.label('office', t('ui.office'), W / 2, oy - 22, CSS.bg, 14);
    } else this.hideLabel('office');

    for (const [key, sgn] of this.signs) if (!this.usedSigns.has(key)) { sgn.destroy(); this.signs.delete(key); }
    this.usedSigns.clear();
  }

  /** A vertical shop sign on the left-hand buildings. */
  private sign(key: string, text: string, x: number, y: number): void {
    let sg = this.signs.get(key);
    if (!sg) {
      sg = txt(this, x, y, text, { pixel: true, size: 7, color: CSS.cream, origin: [0.5, 0.5] }).setAngle(-90).setDepth(0.5).setStroke('#3a2a1e', 3);
      this.signs.set(key, sg);
    }
    this.usedSigns.add(key);
    sg.setPosition(x, y);
  }

  private label(key: string, s: string, x: number, y: number, color = CSS.cream, size = 7): void {
    const id = -Math.abs([...key].reduce((a, c) => a * 31 + c.charCodeAt(0), 7));
    let l = this.labels.get(id);
    if (!l) {
      l = txt(this, x, y, s, { pixel: true, size, color, origin: [0.5, 1] }).setDepth(3).setStroke('#000000', 3);
      this.labels.set(id, l);
    }
    l.setText(s).setPosition(Phaser.Math.Clamp(x, l.width / 2 + 4, W - l.width / 2 - 4), y).setVisible(true);
  }

  private hideLabel(key: string): void {
    const id = -Math.abs([...key].reduce((a, c) => a * 31 + c.charCodeAt(0), 7));
    this.labels.get(id)?.setVisible(false);
  }

  // ---------------------------------------------------------------- entities

  private drawEntities(): void {
    const g = this.gEnt;
    const w = this.world;
    const lw = w.laneW;
    const now = this.time.now;
    const blink = Math.floor(now / 120) % 2 === 0;
    const seen = new Set<number>();

    for (const e of w.entities) {
      const y = this.sy(e.d);
      if (y < FIELD_TOP - 160 || y > FIELD_BOTTOM + 80) continue;
      const def = e.def;
      const prm = def.params ?? {};
      let labelText: string | null = def.showLabel && e.state !== 'deflected' ? t(def.label) : null;
      let labelY = y - def.size.h / 2 - 6;
      let frame: string | null = def.anim ? def.anim[Math.floor(now / 110 + e.id) % def.anim.length] : 'idle';

      switch (def.behaviour) {
        case 'coin':
          if (e.state === 'done') frame = null;
          break;
        case 'mine':
          if (def.id === 'leash') {
            frame = null;
            if (!e.hit) this.drawLeash(e, y);
          } else if (e.hit) {
            frame = hasSprite(def.sprite) && def.sprite === 'poo' ? 'squashed' : null;
          } else {
            g.lineStyle(1, 0x6b5b3a, 0.8).lineBetween(e.x - 4, y - 11, e.x - 2, y - 17).lineBetween(e.x + 3, y - 11, e.x + 5, y - 17);
          }
          break;
        case 'block':
          if (prm.hazardLights && e.state !== 'deflected' && blink) {
            g.fillStyle(0xff9f1c);
            g.fillRect(e.x - 16, y - 26, 6, 5).fillRect(e.x + 10, y - 26, 6, 5).fillRect(e.x - 16, y + 21, 6, 5).fillRect(e.x + 10, y + 21, 6, 5);
          }
          break;
        case 'charger':
          if (e.state === 'telegraph') {
            const tram = !!prm.unblastable;
            const x0 = STREET_X0 + e.lane * lw;
            g.fillStyle(tram ? C.yellow : C.red, blink ? 0.34 : 0.14).fillRect(x0 + 2, FIELD_TOP, lw * e.span - 4, PLAYER_SY + 30 - FIELD_TOP);
            g.lineStyle(2, tram ? C.yellow : C.red, 0.9).strokeRect(x0 + 2, FIELD_TOP, lw * e.span - 4, PLAYER_SY + 30 - FIELD_TOP);
            labelText = `${t(def.label)} ${t('ui.incoming')}`;
            labelY = FIELD_TOP + 16;
            frame = null;
          }
          break;
        case 'splash': {
          const zl = prm.zoneLanes ?? 1;
          const zh = prm.zoneH ?? 80;
          const x0 = STREET_X0 + e.lane * lw;
          if (e.state === 'telegraph') {
            g.fillStyle(0x6e96aa, blink ? 0.38 : 0.16).fillRect(x0 + 2, y - zh / 2, zl * lw - 4, zh);
            g.lineStyle(2, 0xcfe6f0, 0.9).strokeRect(x0 + 2, y - zh / 2, zl * lw - 4, zh);
            g.fillStyle(C.yellow).fillRect(x0 + (zl * lw) / 2 - 10, y - 10, 20, 20);
            g.fillStyle(C.ink).fillRect(x0 + (zl * lw) / 2 - 2, y - 7, 4, 9).fillRect(x0 + (zl * lw) / 2 - 2, y + 4, 4, 3);
          } else if (e.state === 'active') {
            g.fillStyle(0x6e96aa, 0.7).fillRoundedRect(x0 + 2, y - zh / 2, zl * lw - 4, zh, 16);
          }
          break;
        }
        case 'stand':
          frame = e.state === 'done' ? 'empty' : 'full';
          break;
      }

      if (frame) this.drawSprite(e, frame, y, g);

      if (labelText) {
        seen.add(e.id);
        let l = this.labels.get(e.id);
        if (!l) {
          l = txt(this, 0, 0, labelText, { pixel: true, size: 6, origin: [0.5, 1] }).setDepth(3).setStroke('#000000', 3);
          this.labels.set(e.id, l);
        }
        l.setText(labelText).setPosition(Phaser.Math.Clamp(e.x, l.width / 2 + 4, W - l.width / 2 - 4), labelY).setVisible(true);
      }
    }
    for (const [id, l] of this.labels) if (id > 0 && !seen.has(id)) { l.destroy(); this.labels.delete(id); }
  }

  private drawSprite(e: Entity, frame: string, y: number, g: Phaser.GameObjects.Graphics): void {
    const def = e.def;
    if (!hasSprite(def.sprite)) {
      g.fillStyle(hex(def.color)).fillRect(e.x - def.size.w / 2, y - def.size.h / 2, def.size.w, def.size.h);
      return;
    }
    const variant = def.variants ? def.variants[e.id % def.variants.length] : 'base';
    const im = this.img(`e${e.id}`, texKey(def.sprite, frame, variant), spriteScale(def.sprite));
    im.setPosition(Math.round(e.x), Math.round(y)).setDepth(1.5 + y / 10000);
    let angle = def.params?.rotate ?? 0;
    if (e.state === 'deflected' && def.behaviour === 'charger') angle += e.vx > 0 ? 35 : -35;
    im.setAngle(angle);
    if (def.sprite === 'dog') im.setFlipX(true).setAngle(90);
  }

  /** The Sciura's leash stretched across lanes, a dog at each end. */
  private drawLeash(e: Entity, y: number): void {
    const g = this.gEnt;
    const lw = this.world.laneW;
    const x0 = STREET_X0 + e.lane * lw + 10;
    const x1 = STREET_X0 + (e.lane + e.span) * lw - 10;
    g.lineStyle(4, 0x000000, 0.35).lineBetween(x0, y + 3, x1, y + 3);
    g.lineStyle(3, C.red).lineBetween(x0, y, x1, y);
    this.img(`l${e.id}a`, texKey('dog', 'walk1', 'white'), spriteScale('dog')).setPosition(x0, y - 4).setDepth(1.6).setFlipX(true);
    this.img(`l${e.id}b`, texKey('dog', 'walk2', 'black'), spriteScale('dog')).setPosition(x1, y - 4).setDepth(1.6);
  }

  // ---------------------------------------------------------------- player

  private drawPlayer(): void {
    const w = this.world;
    const p = w.player;
    const lift = p.jump > 0 ? Math.sin(Math.PI * (1 - p.jump / JUMP_TIME)) * 22 : 0;
    const y = this.sy(p.d);
    if (w.riding > 0 || (w.ended === 'arrived' && w.stats.race)) {
      this.playerImg.setVisible(false);
      this.drawRide();
      return;
    }
    const frame = p.jump > 0 ? 'hop' : w.foot === 'left' ? 'walkA' : 'walkB';
    const variant = w.shoes > 66 ? 'base' : w.shoes > 33 ? 'dirty' : 'filthy';
    this.gEnt.fillStyle(0x000000, 0.25).fillEllipse(p.x, y + PLAYER_H / 2, PLAYER_W + 8 - lift / 3, 8);
    this.playerImg
      .setTexture(texKey('player', frame, variant))
      .setPosition(Math.round(p.x), Math.round(y - lift))
      .setScale(spriteScale('player') * (1 + lift / 200))
      .setDepth(1.5 + y / 10000 + 0.001)
      .setVisible(!(p.stun > 0 && Math.floor(this.time.now / 100) % 2 === 0));
    if (p.umbrellas > 0) {
      const g = this.gTop;
      g.fillStyle(0x4da3ff).slice(p.x + 12, y - lift - 12, 7, Math.PI, 0, false).fillPath();
      g.lineStyle(1, C.ink).lineBetween(p.x + 12, y - lift - 12, p.x + 12, y - lift - 2);
    }
  }

  /** Won the race: you're on the tram, which leaves for the office. */
  private drawRide(): void {
    const w = this.world;
    const tx = w.laneX(w.laneCount - 1);
    const im = this.img('ride', texKey('tram', 'idle'), spriteScale('tram'));
    im.setPosition(tx, PLAYER_SY - 40).setDepth(2).setAngle(180);
  }

  // ---------------------------------------------------------------- the race

  private drawRace(): void {
    const r = this.world.race;
    const ui = this.ui;
    if (!r || this.world.riding > 0) {
      ui.raceName.setVisible(false);
      ui.raceHint.setVisible(false);
      ui.raceYou.setVisible(false);
      ui.raceHer.setVisible(false);
      return;
    }
    const g = this.gEnt;
    const spr = r.def.sprites;
    const y = this.sy(r.d);
    const running = r.state === 'race' && r.stumble <= 0;
    const frame = running ? (Math.floor(this.time.now / 120) % 2 ? 'run1' : 'run2') : 'idle';
    const angry = r.stumble > 0 || r.progressOf(this.world.player.d) > 0.5;

    // Dogs trot around her on their leashes.
    const hand = { x: r.x + 12, y: y - 4 };
    const variants = spr.minionVariants ?? ['base', 'base', 'base'];
    variants.forEach((v, i) => {
      const ang = this.time.now / 300 + i * 2.1;
      const dx = Math.sin(ang) * 26 + (i - 1) * 18;
      const dy = -30 - i * 12 + Math.cos(ang) * 8;
      const dogX = r.x + dx, dogY = y + dy;
      g.lineStyle(2, C.red, 0.9).lineBetween(hand.x, hand.y, dogX, dogY);
      this.img(`dog${i}`, texKey(spr.minion ?? 'dog', Math.floor(this.time.now / 110 + i) % 2 ? 'walk1' : 'walk2', v), spriteScale(spr.minion ?? 'dog'))
        .setPosition(Math.round(dogX), Math.round(dogY)).setDepth(1.5 + dogY / 10000).setFlipX(Math.cos(ang) < 0);
    });
    g.fillStyle(0x000000, 0.25).fillEllipse(r.x, y + 22, 30, 8);
    this.img('sciura', texKey(spr.boss, frame, angry ? 'angry' : 'base'), spriteScale(spr.boss))
      .setPosition(Math.round(r.x), Math.round(y)).setDepth(1.5 + y / 10000).setAngle(r.stumble > 0 ? Math.sin(this.time.now / 60) * 12 : 0);

    // Race bar: you vs her vs the tram stop.
    const top = this.gTop;
    const bx0 = 14, bx1 = W - 50, by = FIELD_TOP + 26;
    top.fillStyle(C.bg, 0.85).fillRect(bx0 - 4, by - 18, bx1 - bx0 + 44, 34);
    top.fillStyle(C.panel).fillRect(bx0, by, bx1 - bx0, 8);
    top.fillStyle(C.yellow).fillRect(bx1, by - 6, 4, 20);
    const yx = bx0 + (bx1 - bx0) * r.progressOf(this.world.player.d);
    const hx = bx0 + (bx1 - bx0) * r.progressOf(r.d);
    top.fillStyle(C.orange).fillRect(hx - 3, by - 4, 6, 16);
    top.fillStyle(C.cream).fillRect(yx - 3, by - 4, 6, 16);
    ui.raceName.setText(`${t(r.def.name)} → ${t('ui.raceLabel')}`).setVisible(true);
    ui.raceYou.setPosition(yx, by + 12).setVisible(true);
    ui.raceHer.setPosition(hx, by - 6).setVisible(true);
    ui.raceHint.setVisible(r.progressOf(this.world.player.d) < 0.18);
  }

  // ---------------------------------------------------------------- HUD

  private buildHud(): void {
    const lv = this.world.level;
    this.hud.day = txt(this, 18, 14, `${t(lv.day)} · ${t(lv.zone)}`, { pixel: true, size: 8, color: CSS.bg });
    this.hud.clock = txt(this, 150, 6, '08:30', { size: 32, color: CSS.yellow });
    this.hud.deadline = txt(this, 214, 14, `/ ${formatClock(lv.deadlineClock)}`, { size: 18, color: CSS.muted });
    this.hud.coins = txt(this, 326, 16, '0 €', { size: 22, color: CSS.yellow, origin: [1, 0] });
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
    this.hud.coins.setText(`${w.coins} €`);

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

  // ---------------------------------------------------------------- controls panel

  private buildUi(): void {
    this.ui.swipe = txt(this, 20, 772, t('ui.swipe'), { pixel: true, size: 8, color: CSS.muted }).setDepth(11);
    this.ui.umbrellas = txt(this, 44, 806, '× 0', { pixel: true, size: 8, color: CSS.blueLight }).setDepth(11);
    this.ui.rageLabel = txt(this, 284, 778, t('ui.btn.rage'), { pixel: true, size: 7, color: CSS.cream, origin: [1, 0] }).setDepth(11);
    this.ui.ragePct = txt(this, 284, 794, '0%', { size: 18, color: CSS.muted, origin: [1, 0] }).setDepth(11);
    this.ui.raceName = txt(this, 14, FIELD_TOP + 4, '', { pixel: true, size: 6 }).setDepth(8).setStroke('#000000', 3);
    this.ui.raceYou = txt(this, 0, 0, t('ui.you'), { pixel: true, size: 6, color: CSS.cream, origin: [0.5, 0] }).setDepth(8).setStroke('#000000', 3);
    this.ui.raceHer = txt(this, 0, 0, 'S', { pixel: true, size: 6, color: CSS.orange, origin: [0.5, 1] }).setDepth(8).setStroke('#000000', 3);
    this.ui.raceHint = txt(this, W / 2, FIELD_TOP + 52, t('boss.hint'), { size: 16, align: 'center', wrap: 360, origin: [0.5, 0] })
      .setDepth(8).setStroke('#000000', 4);
    for (const k of ['raceName', 'raceYou', 'raceHer', 'raceHint']) this.ui[k].setVisible(false);
  }

  private drawControls(): void {
    const g = this.gCtrl;
    const w = this.world;
    const b = this.controls.rageButton;
    g.clear();
    g.fillStyle(C.bg).fillRect(0, FIELD_BOTTOM, W, 844 - FIELD_BOTTOM);
    g.fillStyle(C.ink).fillRect(0, FIELD_BOTTOM, W, 3);

    // Umbrella stock.
    g.fillStyle(0x4da3ff).slice(30, 813, 10, Math.PI, 0, false).fillPath();
    g.lineStyle(2, C.cream).lineBetween(30, 813, 30, 824);
    this.ui.umbrellas.setText(`× ${w.player.umbrellas}`);

    // Rage button: the ring fills; full = pulsing and ready.
    const full = w.rage >= RAGE_MAX;
    const pulse = full && Math.floor(this.time.now / 200) % 2 === 0;
    const pressed = this.time.now - this.controls.flash.rage < 120;
    const r = pressed ? b.r - 3 : b.r;
    g.fillStyle(C.ink).fillCircle(b.x + 3, b.y + 3, b.r);
    g.fillStyle(full ? C.red : 0x5a2a26).fillCircle(b.x, b.y, r);
    g.lineStyle(6, C.panel).strokeCircle(b.x, b.y, r - 4);
    if (w.rage > 0) g.lineStyle(6, full ? C.yellow : C.orange).beginPath().arc(b.x, b.y, r - 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (w.rage / RAGE_MAX), false).strokePath();
    g.lineStyle(3, pulse ? C.yellow : C.ink).strokeCircle(b.x, b.y, r);
    g.fillStyle(full ? C.cream : C.muted).fillTriangle(b.x - 12, b.y, b.x + 6, b.y - 12, b.x + 6, b.y + 12).fillRect(b.x - 16, b.y - 5, 6, 10);
    g.lineStyle(3, full ? C.cream : C.muted).beginPath().arc(b.x + 8, b.y, 10, -0.8, 0.8, false).strokePath();
    this.ui.ragePct.setText(`${Math.floor(w.rage)}%`).setColor(full ? CSS.red : CSS.muted);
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
    // Sit at the top of the street, out of the way of what's coming at you... and below the race bar.
    tt.box.setY(FIELD_BOTTOM - h - 8).setVisible(true);
    this.toastUntil = now + (this.toastQueue.length > 1 ? 2200 : 3400);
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
      const id = this.world.race ? this.world.race.def.music : this.world.level.music;
      audio.startMusic(music.get(id ?? ''));
    }
  }
}
