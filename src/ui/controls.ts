// Touch + keyboard input → one InputFrame per simulation step.
// Swipe anywhere: left/right = change lane, up = jump. One button: the rage complaint.
import Phaser from 'phaser';
import type { InputFrame } from '../sim/world';

export type Action = 'left' | 'right' | 'jump' | 'rage';

const SWIPE_PX = 26;

export class Controls {
  /** Time each action was last triggered, for UI feedback. */
  readonly flash: Record<Action, number> = { left: -1e9, right: -1e9, jump: -1e9, rage: -1e9 };
  readonly rageButton = { x: 330, y: 794, r: 36 };

  private queued = new Set<Action>();
  private swipe: { id: number; x: number; y: number; used: boolean } | null = null;
  private keys: Record<string, Phaser.Input.Keyboard.Key> = {};

  constructor(
    private scene: Phaser.Scene,
    private pauseZone: { x: number; y: number; w: number; h: number },
    private onPause: () => void,
  ) {
    scene.input.addPointer(2);
    scene.input.on('pointerdown', this.down, this);
    scene.input.on('pointermove', this.move, this);
    scene.input.on('pointerup', this.up, this);
    scene.input.on('pointerupoutside', this.up, this);
    if (scene.input.keyboard) {
      this.keys = scene.input.keyboard.addKeys('A,D,W,UP,LEFT,RIGHT,SPACE,E,ENTER,P,ESC') as Record<string, Phaser.Input.Keyboard.Key>;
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
    const b = this.rageButton;
    if (Math.hypot(x - b.x, y - b.y) <= b.r + 10) {
      this.press('rage');
      return;
    }
    this.swipe = { id: p.id, x, y, used: false };
  }

  private move(p: Phaser.Input.Pointer): void {
    const s = this.swipe;
    if (!s || s.used || p.id !== s.id) return;
    const dx = p.worldX - s.x, dy = p.worldY - s.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_PX) return;
    if (Math.abs(dx) > Math.abs(dy)) this.press(dx < 0 ? 'left' : 'right');
    else if (dy < 0) this.press('jump');
    // One action per swipe; a new touch starts the next one. Long drags chain lane changes.
    s.used = Math.abs(dy) >= Math.abs(dx);
    s.x = p.worldX;
    s.y = p.worldY;
  }

  private up(p: Phaser.Input.Pointer): void {
    if (this.swipe && p.id === this.swipe.id) this.swipe = null;
  }

  /** Builds the input for the next simulation step and clears one-shot actions. */
  poll(): InputFrame {
    const k = this.keys;
    const just = (...names: string[]) => names.some((n) => !!k[n] && Phaser.Input.Keyboard.JustDown(k[n]));
    if (just('LEFT', 'A')) this.press('left');
    if (just('RIGHT', 'D')) this.press('right');
    if (just('UP', 'W', 'SPACE')) this.press('jump');
    if (just('E', 'ENTER')) this.press('rage');
    if (just('P', 'ESC')) this.onPause();
    const frame: InputFrame = {
      left: this.queued.has('left'),
      right: this.queued.has('right'),
      jump: this.queued.has('jump'),
      rage: this.queued.has('rage'),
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
