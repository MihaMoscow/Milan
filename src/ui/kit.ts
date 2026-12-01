// Shared look & feel: palette, fonts, camera setup and menu buttons.
import Phaser from 'phaser';
import { audio } from '../audio/audio';

export const W = 390;
export const H = 844;
/** Internal render scale — the canvas is 2x the logical size so text stays crisp on phones. */
export const RES = 2;

export const C = {
  bg: 0x15161a,
  panel: 0x2a2c33,
  panelDark: 0x1e1f24,
  ink: 0x000000,
  cream: 0xf3efe6,
  muted: 0xb9b4a8,
  orange: 0xf26b1d,
  yellow: 0xf2c230,
  red: 0xe8473b,
  blue: 0x4da3ff,
  brown: 0xc08a4a,
};
export const CSS = {
  cream: '#F3EFE6', muted: '#B9B4A8', orange: '#F26B1D', yellow: '#F2C230', red: '#E8473B',
  redLight: '#FF8A7A', blueLight: '#8EC5FF', brownLight: '#E8C08A', bg: '#15161A', green: '#7BD389',
};
export const FONT_PIXEL = '"Press Start 2P", monospace';
export const FONT_BODY = 'VT323, monospace';

export const hex = (s: string): number => parseInt(s.replace('#', ''), 16);

/** Every scene works in 390x844 logical units; the camera zooms the 2x canvas. */
export function setupCamera(scene: Phaser.Scene): void {
  const cam = scene.cameras.main;
  cam.setZoom(RES);
  cam.centerOn(W / 2, H / 2);
  cam.setBackgroundColor(C.bg);
}

export function txt(
  scene: Phaser.Scene, x: number, y: number, s: string,
  opts: { size?: number; color?: string; pixel?: boolean; align?: 'left' | 'center' | 'right'; wrap?: number; origin?: [number, number] } = {},
): Phaser.GameObjects.Text {
  const t = scene.add.text(x, y, s, {
    fontFamily: opts.pixel ? FONT_PIXEL : FONT_BODY,
    fontSize: `${opts.size ?? 20}px`,
    color: opts.color ?? CSS.cream,
    align: opts.align ?? 'left',
    wordWrap: opts.wrap ? { width: opts.wrap } : undefined,
    lineSpacing: opts.pixel ? 6 : 0,
    resolution: RES * Math.min(2, window.devicePixelRatio || 1),
  });
  t.setOrigin(...(opts.origin ?? [0, 0]));
  return t;
}

/** Chunky arcade button with a hard shadow. Optional subtitle line under the label. */
export function button(
  scene: Phaser.Scene, x: number, y: number, w: number, h: number,
  label: string, onClick: () => void,
  opts: { fill?: number; color?: string; size?: number; subtitle?: string | null; disabled?: boolean } = {},
): Phaser.GameObjects.Container {
  const fill = opts.disabled ? C.panelDark : opts.fill ?? C.panel;
  const shadow = scene.add.rectangle(5, 5, w, h, C.ink).setOrigin(0);
  const body = scene.add.rectangle(0, 0, w, h, fill).setOrigin(0).setStrokeStyle(3, C.ink);
  const hasSub = !!opts.subtitle;
  const label1 = txt(scene, w / 2, hasSub ? h / 2 - 8 : h / 2, label, {
    pixel: true, size: opts.size ?? 11, color: opts.disabled ? CSS.muted : opts.color ?? CSS.cream, origin: [0.5, 0.5],
  });
  const parts: Phaser.GameObjects.GameObject[] = [shadow, body, label1];
  if (hasSub) {
    parts.push(txt(scene, w / 2, h / 2 + 12, opts.subtitle!, { size: 17, color: opts.color ?? CSS.cream, origin: [0.5, 0.5] }).setAlpha(0.85));
  }
  const c = scene.add.container(x, y, parts);
  if (!opts.disabled) {
    body.setInteractive({ useHandCursor: true });
    body.on('pointerdown', () => c.setPosition(x + 3, y + 3));
    body.on('pointerout', () => c.setPosition(x, y));
    body.on('pointerup', () => {
      c.setPosition(x, y);
      audio.play('click');
      onClick();
    });
  }
  return c;
}

export function formatClock(minutes: number): string {
  const m = Math.max(0, Math.floor(minutes));
  return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
