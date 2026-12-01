// Renders the World and feeds it input. All game rules live in src/sim/world.ts;
// this file only draws grey boxes (sprites come in M2) and handles UI.
import Phaser from 'phaser';
import { getLevel, hazards } from '../content/registry';
import { t, sub } from '../i18n';
import {
  COMPLAIN_COOLDOWN, COMPLAIN_RADIUS, DT, HOP_COOLDOWN, HOP_TIME, PLAYER_H, PLAYER_W, STARE_COOLDOWN,
  World, type Entity, type GameEvent,
} from '../sim/world';
import { Controls, type Action } from '../ui/controls';
import { C, CSS, W, button, formatClock, hex, setupCamera, txt } from '../ui/kit';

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

  private gField!: Phaser.GameObjects.Graphics;
  private gEnt!: Phaser.GameObjects.Graphics;
  private gHud!: Phaser.GameObjects.Graphics;
  private gCtrl!: Phaser.GameObjects.Graphics;
  private labels = new Map<number, Phaser.GameObjects.Text>();
  private hud: Record<string, Phaser.GameObjects.Text> = {};
  private btnLabels: Partial<Record<Action, Phaser.GameObjects.Text>> = {};
  private umbrellaBadge!: Phaser.GameObjects.Text;
  private joyHint!: Phaser.GameObjects.Text;
  private officeLabel!: Phaser.GameObjects.Text;
  private toast!: { box: Phaser.GameObjects.Container; line: Phaser.GameObjects.Text; sub: Phaser.GameObjects.Text };
  private toastBg!: Phaser.GameObjects.Rectangle;
  private toastQueue: string[] = [];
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
    this.toastQueue = [];
    this.toastUntil = 0;
    this.pauseLayer = undefined;
  }

  create(): void {
    setupCamera(this);
    this.world = new World(getLevel(this.data0.levelId), hazards, this.data0.seed);

    this.gField = this.add.graphics().setDepth(0);
    this.gEnt = this.add.graphics().setDepth(1);
    this.officeLabel = txt(this, W / 2, 0, t('ui.office'), { pixel: true, size: 14, color: CSS.bg, origin: [0.5, 0.5] }).setDepth(2);
    this.gHud = this.add.graphics().setDepth(10);
    this.gCtrl = this.add.graphics().setDepth(10);

    this.buildHud();
    this.buildControls();
    this.buildToast();

    this.controls = new Controls(
      this,
      { x0: 0, x1: 205, y0: FIELD_TOP, y1: 844 },
      { x: 334, y: 6, w: 48, h: 48 },
      () => this.togglePause(),
    );
    this.events.once('shutdown', () => this.controls.destroy());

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
    }
    this.drawField();
    this.drawEntities();
    this.drawHud();
    this.drawControls();
    this.updateToast();
  }

  private finish(): void {
    if (this.finished) return;
    this.finished = true;
    const w = this.world;
    this.time.delayedCall(900, () =>
      this.scene.start('GameOver', {
        levelId: this.data0.levelId, seed: this.data0.seed, reason: w.ended, stats: { ...w.stats },
        score: w.score, karmaStruck: w.karmaStruck, clock: w.clock,
      }),
    );
  }

  // ---------------------------------------------------------------- events

  private handleEvents(events: GameEvent[]): void {
    for (const ev of events) {
      switch (ev.type) {
        case 'narrate':
          if (ev.key) this.toastQueue.push(ev.key);
          break;
        case 'hit':
          this.cameras.main.shake(140, 0.006);
          this.popup(this.entityName(ev.entity), CSS.redLight);
          break;
        case 'luck':
          this.popup(t('event.luck'), CSS.yellow);
          break;
        case 'nearMiss':
          this.popup(t('event.nearMiss'), CSS.orange);
          break;
        case 'blocked':
          this.popup(t('event.blocked'), CSS.blueLight);
          break;
        case 'stolen':
          this.popup(t('event.stolen'), CSS.green);
          break;
        case 'caught':
          this.cameras.main.shake(140, 0.005);
          this.popup(t('event.caught'), CSS.red);
          break;
        case 'frozen':
          this.popup(t('event.frozen'), CSS.blueLight);
          break;
        case 'noTarget':
          this.popup(t('event.noTarget'), CSS.muted);
          break;
        case 'complain':
          this.complainWave();
          break;
        default:
          break;
      }
    }
  }

  private entityName(id?: number): string {
    const e = this.world.entities.find((x) => x.id === id);
    return e ? t(e.def.label) : '!';
  }

  private popup(s: string, color: string): void {
    const p = this.world.player;
    const o = txt(this, p.x, PLAYER_SY - 40, s, { pixel: true, size: 9, color, origin: [0.5, 0.5] })
      .setDepth(5).setStroke('#000000', 4);
    o.x = Phaser.Math.Clamp(o.x, o.width / 2 + 6, W - o.width / 2 - 6);
    this.tweens.add({ targets: o, y: o.y - 46, alpha: 0, duration: 1100, ease: 'Cubic.easeOut', onComplete: () => o.destroy() });
  }

  private complainWave(): void {
    const p = this.world.player;
    const ring = this.add.circle(p.x, PLAYER_SY, 10).setStrokeStyle(4, C.red).setDepth(4);
    this.tweens.add({ targets: ring, radius: COMPLAIN_RADIUS, alpha: 0, duration: 380, onComplete: () => ring.destroy() });
    const s = txt(this, p.x, PLAYER_SY - 60, t('shout.complain'), { pixel: true, size: 10, color: CSS.red, origin: [0.5, 0.5] })
      .setDepth(5).setStroke('#000000', 4);
    s.x = Phaser.Math.Clamp(s.x, s.width / 2 + 6, W - s.width / 2 - 6);
    this.tweens.add({ targets: s, scale: 1.25, alpha: 0, duration: 900, onComplete: () => s.destroy() });
  }

  // ---------------------------------------------------------------- field

  private sy(d: number): number {
    return PLAYER_SY - (d - this.world.player.d);
  }

  private drawField(): void {
    const g = this.gField;
    const lv = this.world.level;
    const pd = this.world.player.d;
    g.clear();
    for (const lane of lv.lanes) g.fillStyle(hex(lane.color)).fillRect(lane.from, FIELD_TOP, lane.to - lane.from, FIELD_BOTTOM - FIELD_TOP);

    const sidewalk = lv.lanes.find((l) => l.id === 'sidewalk');
    const road = lv.lanes.find((l) => l.id === 'road');
    const wall = lv.lanes.find((l) => l.id === 'wall');

    // Sidewalk tiles scroll with distance.
    if (sidewalk) {
      g.fillStyle(0x000000, 0.08);
      const first = Math.floor((pd - (FIELD_BOTTOM - PLAYER_SY)) / TILE) * TILE;
      for (let d = first; d < pd + (PLAYER_SY - FIELD_TOP) + TILE; d += TILE) {
        const y = this.sy(d);
        if (y > FIELD_TOP && y < FIELD_BOTTOM) g.fillRect(sidewalk.from, y, sidewalk.to - sidewalk.from, 2);
      }
      for (let x = sidewalk.from + TILE; x < sidewalk.to; x += TILE) g.fillRect(x, FIELD_TOP, 2, FIELD_BOTTOM - FIELD_TOP);
    }

    // Tram tracks + lane dashes on the road.
    if (road) {
      g.fillStyle(0x6b6e76);
      g.fillRect(road.from + 32, FIELD_TOP, 3, FIELD_BOTTOM - FIELD_TOP);
      g.fillRect(road.from + 58, FIELD_TOP, 3, FIELD_BOTTOM - FIELD_TOP);
    }

    // Shop doors and awnings on the wall, every 300 px.
    if (wall) {
      const first = Math.floor((pd - 300) / 300) * 300;
      for (let d = first; d < pd + 500; d += 300) {
        const y = this.sy(d);
        const awning = (Math.abs(d / 300) % 3) | 0;
        const colors = [0x2e7d5b, 0xb03a2e, 0x2f4a7a];
        for (let i = 0; i < wall.to; i += 16) {
          g.fillStyle(colors[awning]).fillRect(i, y - 62, 8, 10);
          g.fillStyle(C.cream).fillRect(i + 8, y - 62, 8, 10);
        }
        g.fillStyle(0x3a2a1e).fillRect(wall.to - 26, y - 52, 26, 48);
      }
    }

    // Crosswalks across the right-hand lanes.
    const crossFrom = lv.lanes.find((l) => l.id === 'parking')?.from ?? 200;
    const firstC = Math.floor((pd - 300) / CROSSWALK_EVERY) * CROSSWALK_EVERY + CROSSWALK_EVERY / 2;
    for (let d = firstC; d < pd + 500; d += CROSSWALK_EVERY) {
      const y = this.sy(d);
      g.fillStyle(0xe8e5dd, 0.9);
      for (let x = crossFrom; x < W; x += 20) g.fillRect(x, y - 28, 10, 56);
    }

    // The office.
    const oy = this.sy(lv.length);
    if (oy > FIELD_TOP - 80 && oy < FIELD_BOTTOM + 40) {
      g.fillStyle(C.yellow).fillRect(0, oy - 60, W, 60);
      g.fillStyle(C.ink).fillRect(0, oy, W, 4);
      this.officeLabel.setVisible(true).setY(oy - 30);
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
      const color = hex(e.def.color);
      let labelY = y - eh / 2 - 8;
      let showLabel = true;

      switch (e.def.behaviour) {
        case 'mine':
          if (e.hit) {
            g.fillStyle(color, 0.7).fillEllipse(e.x, y, ew + 10, eh / 2);
            showLabel = false;
          } else {
            g.fillStyle(color).fillRect(e.x - ew / 2, y - eh / 2 + eh * 0.5, ew, eh * 0.5);
            g.fillRect(e.x - ew * 0.3, y - eh / 2 + eh * 0.2, ew * 0.6, eh * 0.35);
            g.fillRect(e.x - 2, y - eh / 2, 4, eh * 0.25);
          }
          break;

        case 'charger':
          if (e.state === 'telegraph') {
            const top = FIELD_TOP;
            g.fillStyle(C.red, blink ? 0.32 : 0.16).fillRect(e.x - ew / 2 - 8, top, ew + 16, PLAYER_SY + 20 - top);
            g.lineStyle(2, C.red, 0.9).strokeRect(e.x - ew / 2 - 8, top, ew + 16, PLAYER_SY + 20 - top);
            labelY = top + 14;
          } else {
            this.drawAznaram(g, e, y);
            if (e.frozen > 0) g.lineStyle(3, 0x8ec5ff).strokeRect(e.x - ew / 2 - 4, y - eh / 2 - 4, ew + 8, eh + 8);
          }
          break;

        case 'splash': {
          const zw = e.def.params?.zoneW ?? 90;
          const zh = e.def.params?.zoneH ?? 60;
          g.fillStyle(color).fillRect(e.x - ew / 2, y - eh / 2, ew, eh);
          g.lineStyle(2, C.ink).strokeRect(e.x - ew / 2, y - eh / 2, ew, eh);
          if (e.state === 'telegraph') {
            g.fillStyle(0x6e96aa, blink ? 0.35 : 0.15).fillRect(e.x, y - zh / 2, zw, zh);
            g.lineStyle(2, 0xcfe6f0, 0.9).strokeRect(e.x, y - zh / 2, zw, zh);
            g.fillStyle(C.yellow).fillRect(e.x + zw / 2 - 10, y - 10, 20, 20);
            if (e.frozen > 0) g.lineStyle(3, 0x8ec5ff).strokeRect(e.x - 2, y - zh / 2 - 2, zw + 4, zh + 4);
          } else if (e.state === 'active') {
            g.fillStyle(0x6e96aa, 0.65).fillRoundedRect(e.x, y - zh / 2, zw, zh, 18);
          }
          labelY = y - zh / 2 - 8;
          break;
        }

        case 'stand': {
          const empty = e.state === 'done';
          g.fillStyle(empty ? 0x5a5d65 : color).fillRect(e.x - ew / 2, y - eh / 2, ew, eh);
          g.lineStyle(2, C.ink).strokeRect(e.x - ew / 2, y - eh / 2, ew, eh);
          if (!empty) {
            const tips = [0xe8473b, 0x2f4a7a, 0xf2c230];
            tips.forEach((c, i) => g.fillStyle(c).fillRect(e.x - ew / 2 + 3 + i * 6, y - eh / 2 - 8, 4, 10));
            if (w.stealable?.id === e.id) g.lineStyle(3, C.yellow, blink ? 1 : 0.4).strokeRect(e.x - ew / 2 - 5, y - eh / 2 - 12, ew + 10, eh + 17);
          }
          showLabel = !empty;
          break;
        }
      }

      let label = this.labels.get(e.id);
      if (showLabel) {
        const s = e.def.behaviour === 'charger' && e.state === 'telegraph' ? `${t(e.def.label)} ${t('ui.incoming')}` : t(e.def.label);
        if (!label) {
          label = txt(this, 0, 0, s, { pixel: true, size: 6, color: CSS.cream, origin: [0.5, 1] }).setDepth(2).setStroke('#000000', 3);
          this.labels.set(e.id, label);
        }
        label.setText(s).setPosition(Phaser.Math.Clamp(e.x, label.width / 2 + 4, W - label.width / 2 - 4), labelY).setVisible(true);
      } else if (label) {
        label.setVisible(false);
      }
    }
    for (const [id, label] of this.labels) {
      if (!seen.has(id)) {
        label.destroy();
        this.labels.delete(id);
      }
    }

    this.drawPlayer(g, blink);
  }

  /** Grey-box aznaram: cap, black tracksuit with white side stripes, gold chain, crossbody bag, white sneakers, scooter. */
  private drawAznaram(g: Phaser.GameObjects.Graphics, e: Entity, y: number): void {
    const { w: ew, h: eh } = e.def.size;
    const x0 = e.x - ew / 2, y0 = y - eh / 2;
    g.fillStyle(0x9aa0a8).fillRect(e.x - 2, y0 + 10, 4, eh - 12).fillRect(x0 - 2, y0 + 14, ew + 4, 3);
    g.fillStyle(0x111111).fillRect(x0 + 4, y0, ew - 8, 6).fillRect(x0 + 2, y0 + 5, ew - 4, 2);
    g.fillStyle(0xe9c29a).fillRect(x0 + 6, y0 + 7, ew - 12, 8);
    g.fillStyle(0x111111).fillRect(x0 + 3, y0 + 15, ew - 6, 16).fillRect(x0 + 7, y0 + 31, 6, 9).fillRect(x0 + ew - 13, y0 + 31, 6, 9);
    g.fillStyle(C.cream).fillRect(x0 + 3, y0 + 16, 2, 14).fillRect(x0 + ew - 5, y0 + 16, 2, 14);
    g.fillStyle(C.yellow).fillRect(x0 + 10, y0 + 15, ew - 20, 2);
    g.fillStyle(0x3c3c3c).fillRect(x0 + ew / 2, y0 + 21, 9, 6);
    g.fillStyle(0xffffff).fillRect(x0 + 5, y0 + 39, 8, 3).fillRect(x0 + ew - 13, y0 + 39, 8, 3);
    g.fillStyle(0x2a2a2a).fillRect(x0 + 2, y0 + eh - 3, ew - 4, 3);
    g.fillStyle(C.red).fillRect(x0 + ew - 2, y0 + 26, 6, 8);
  }

  private drawPlayer(g: Phaser.GameObjects.Graphics, blink: boolean): void {
    const w = this.world;
    const p = w.player;
    const lift = p.hop > 0 ? Math.sin(Math.PI * (1 - p.hop / HOP_TIME)) * 16 : 0;
    const x0 = p.x - PLAYER_W / 2;
    const y0 = PLAYER_SY - PLAYER_H / 2 - lift;

    g.fillStyle(0x000000, 0.25).fillEllipse(p.x, PLAYER_SY + PLAYER_H / 2, PLAYER_W + 8 - lift / 3, 8);
    if (p.stun > 0 && blink) return;

    g.fillStyle(0x4a3020).fillRect(x0 + 5, y0, 12, 4);
    g.fillStyle(0xf0c8a0).fillRect(x0 + 5, y0 + 4, 12, 7);
    g.fillStyle(0x2f4a7a).fillRect(x0 + 2, y0 + 11, 18, 12);
    g.fillStyle(0x6b4a2a).fillRect(x0 + 16, y0 + 17, 6, 6);
    g.fillStyle(0x333333).fillRect(x0 + 5, y0 + 23, 5, 6).fillRect(x0 + 12, y0 + 23, 5, 6);
    // Shoes get browner as they get dirtier; the foot that is down is drawn lower.
    const dirt = Phaser.Display.Color.Interpolate.ColorWithColor(
      Phaser.Display.Color.ValueToColor(0x8a5a2a), Phaser.Display.Color.ValueToColor(0xffffff), 100, w.shoes,
    );
    g.fillStyle(Phaser.Display.Color.GetColor(dirt.r, dirt.g, dirt.b));
    const left = w.foot === 'left';
    g.fillRect(x0 + 5, y0 + 28 + (left ? 2 : 0), 5, 2).fillRect(x0 + 12, y0 + 28 + (left ? 0 : 2), 5, 2);

    if (p.shield > 0) {
      g.fillStyle(0x4da3ff, 0.85).slice(p.x, y0 - 2, 22, Math.PI, 0, false).fillPath();
      g.lineStyle(2, C.ink).beginPath().arc(p.x, y0 - 2, 22, Math.PI, 0, false).strokePath();
    }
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

    // Pause button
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

    // Home → office progress
    const px0 = 62, px1 = 328;
    g.fillStyle(C.panel).fillRect(px0, 98, px1 - px0, 6);
    g.fillStyle(C.yellow).fillRect(px0, 98, (px1 - px0) * w.progress, 6);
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

    // Joystick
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
    const cd: Record<Action, number> = {
      stare: w.cooldowns.stare / STARE_COOLDOWN,
      complain: w.cooldowns.complain / COMPLAIN_COOLDOWN,
      hop: w.player.hopCd / HOP_COOLDOWN,
      umbrella: stealing || w.player.umbrellas > 0 ? 0 : 1,
    };
    const fills: Record<Action, number> = { stare: C.panel, complain: C.red, hop: C.orange, umbrella: stealing ? C.yellow : 0x2f4a7a };
    for (const b of c.buttons) {
      const pressed = this.time.now - c.flash[b.id] < 120;
      const r = pressed ? b.r - 3 : b.r;
      g.fillStyle(C.ink).fillCircle(b.x + 3, b.y + 3, b.r);
      g.fillStyle(fills[b.id], cd[b.id] > 0 ? 0.45 : 1).fillCircle(b.x, b.y, r);
      g.lineStyle(3, C.ink).strokeCircle(b.x, b.y, r);
      if (cd[b.id] > 0 && cd[b.id] < 1) {
        g.lineStyle(5, C.yellow).beginPath().arc(b.x, b.y, r - 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - cd[b.id]), false).strokePath();
      }
      this.drawIcon(g, b.id, b.x, b.y, stealing);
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
    this.toastBg = bg;
    const name = txt(this, 10, 7, t('radio.name'), { pixel: true, size: 6, color: CSS.yellow });
    const line = txt(this, 10, 20, '', { size: 18, wrap: 350 });
    const subT = txt(this, 10, 44, '', { size: 15, color: CSS.muted, wrap: 350 });
    const box = this.add.container(10, FIELD_BOTTOM - 80, [bg, name, line, subT]).setDepth(9).setVisible(false);
    this.toast = { box, line, sub: subT };
  }

  private updateToast(): void {
    const now = this.time.now;
    if (now < this.toastUntil) return;
    const key = this.toastQueue.shift();
    if (!key) {
      this.toast.box.setVisible(false);
      return;
    }
    this.toast.line.setText(t(key));
    const s = sub(key);
    this.toast.sub.setText(s ?? '').setY(this.toast.line.y + this.toast.line.height + 2);
    const h = (s ? this.toast.sub.y + this.toast.sub.height : this.toast.line.y + this.toast.line.height) + 8;
    this.toastBg.setSize(370, h);
    this.toast.box.setY(FIELD_BOTTOM - h - 8).setVisible(true);
    this.toastUntil = now + 3600;
  }

  // ---------------------------------------------------------------- pause

  private togglePause(): void {
    if (this.finished) return;
    this.paused = !this.paused;
    if (this.paused) {
      const shade = this.add.rectangle(0, 0, W, 844, 0x000000, 0.7).setOrigin(0).setInteractive();
      const title = txt(this, W / 2, 300, t('ui.paused'), { pixel: true, size: 20, color: CSS.yellow, origin: [0.5, 0.5] });
      const resume = button(this, 70, 360, 250, 56, t('ui.resume'), () => this.togglePause(), { fill: C.orange, color: CSS.bg, subtitle: sub('ui.resume') });
      const menu = button(this, 70, 436, 250, 52, t('ui.menu'), () => this.scene.start('Title'));
      this.pauseLayer = this.add.container(0, 0, [shade, title, resume, menu]).setDepth(50);
    } else {
      this.pauseLayer?.destroy();
      this.pauseLayer = undefined;
      this.acc = 0;
    }
  }
}
