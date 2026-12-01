// Touch + keyboard input → one InputFrame per simulation step.
// Left thumb: floating joystick (appears where you touch). Flick up = hop.
// Right thumb: four action buttons.
import Phaser from 'phaser';
import type { InputFrame } from '../sim/world';

export type Action = 'hop' | 'stare' | 'complain' | 'umbrella';

export interface ButtonSpec {
  id: Action;
  x: number;
  y: number;
  r: number;
}

const JOY_RADIUS = 48;
const DEADZONE = 0.15;
const FLICK_PX = 42;
const FLICK_MS = 140;

const clamp1 = (v: number) => Math.max(-1, Math.min(1, v));
const dead = (v: number) => (Math.abs(v) < DEADZONE ? 0 : v);

export class Controls {
  mx = 0;
  my = 0;
  joy: { id: number; ox: number; oy: number; x: number; y: number } | null = null;
  /** Time each button was last pressed, for the press animation. */
  readonly flash: Record<Action, number> = { hop: -1e9, stare: -1e9, complain: -1e9, umbrella: -1e9 };
  readonly buttons: ButtonSpec[] = [
    { id: 'stare', x: 252, y: 712, r: 30 },
    { id: 'complain', x: 340, y: 712, r: 30 },
    { id: 'umbrella', x: 252, y: 792, r: 30 },
    { id: 'hop', x: 340, y: 792, r: 30 },
  ];

  private queued = new Set<Action>();
  private samples: { t: number; y: number }[] = [];
  private keys: Record<string, Phaser.Input.Keyboard.Key> = {};

  constructor(
    private scene: Phaser.Scene,
    private joyZone: { x0: number; x1: number; y0: number; y1: number },
    private pauseZone: { x: number; y: number; w: number; h: number },
    private onPause: () => void,
  ) {
    scene.input.addPointer(3);
    scene.input.on('pointerdown', this.down, this);
    scene.input.on('pointermove', this.move, this);
    scene.input.on('pointerup', this.up, this);
    scene.input.on('pointerupoutside', this.up, this);
    if (scene.input.keyboard) {
      this.keys = scene.input.keyboard.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,SPACE,Q,E,R,P,ESC') as Record<string, Phaser.Input.Keyboard.Key>;
    }
  }

  private press(a: Action): void {
    this.queued.add(a);
    this.flash[a] = this.scene.time.now;
  }

  private down(p: Phaser.Input.Pointer): void {
    const x = p.worldX, y = p.worldY;
    const z = this.pauseZone;
    if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) {
      this.onPause();
      return;
    }
    for (const b of this.buttons) {
      if (Math.hypot(x - b.x, y - b.y) <= b.r + 10) {
        this.press(b.id);
        return;
      }
    }
    const j = this.joyZone;
    if (!this.joy && x >= j.x0 && x <= j.x1 && y >= j.y0 && y <= j.y1) {
      this.joy = { id: p.id, ox: x, oy: y, x, y };
      this.samples = [{ t: this.scene.time.now, y }];
    }
  }

  private move(p: Phaser.Input.Pointer): void {
    if (!this.joy || p.id !== this.joy.id) return;
    this.joy.x = p.worldX;
    this.joy.y = p.worldY;
    this.mx = dead(clamp1((this.joy.x - this.joy.ox) / JOY_RADIUS));
    this.my = dead(clamp1(-(this.joy.y - this.joy.oy) / JOY_RADIUS));
    const now = this.scene.time.now;
    this.samples.push({ t: now, y: p.worldY });
    this.samples = this.samples.filter((s) => now - s.t <= FLICK_MS);
    if (this.samples[0].y - p.worldY > FLICK_PX) {
      this.press('hop');
      this.samples = [];
    }
  }

  private up(p: Phaser.Input.Pointer): void {
    if (this.joy && p.id === this.joy.id) {
      this.joy = null;
      this.mx = 0;
      this.my = 0;
    }
  }

  /** Builds the input for the next simulation step and clears one-shot actions. */
  poll(): InputFrame {
    const k = this.keys;
    const held = (...names: string[]) => names.some((n) => k[n]?.isDown);
    const just = (n: string) => !!k[n] && Phaser.Input.Keyboard.JustDown(k[n]);
    let mx = this.mx, my = this.my;
    if (held('LEFT', 'A')) mx = -1;
    if (held('RIGHT', 'D')) mx = 1;
    if (held('UP', 'W')) my = 1;
    if (held('DOWN', 'S')) my = -1;
    if (just('SPACE')) this.press('hop');
    if (just('Q')) this.press('stare');
    if (just('E')) this.press('complain');
    if (just('R')) this.press('umbrella');
    if (just('P') || just('ESC')) this.onPause();
    const frame: InputFrame = {
      mx, my,
      hop: this.queued.has('hop'),
      stare: this.queued.has('stare'),
      complain: this.queued.has('complain'),
      umbrella: this.queued.has('umbrella'),
    };
    this.queued.clear();
    return frame;
  }

  destroy(): void {
    this.scene.input.off('pointerdown', this.down, this);
    this.scene.input.off('pointermove', this.move, this);
    this.scene.input.off('pointerup', this.up, this);
    this.scene.input.off('pointerupoutside', this.up, this);
  }
}
