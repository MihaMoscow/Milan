// Turns the text pixel-art in content/sprites/*.json into Phaser textures,
// one per frame and palette variant.
import Phaser from 'phaser';
import { palette, sprites } from '../content/registry';

export const texKey = (sprite: string, frame: string, variant = 'base') => `${sprite}:${frame}:${variant}`;

export function spriteScale(id: string): number {
  return sprites.get(id)?.scale ?? 2;
}

export function hasSprite(id: string | undefined): id is string {
  return !!id && sprites.has(id);
}

export function buildSpriteTextures(scene: Phaser.Scene): void {
  for (const sp of sprites.values()) {
    const base = { ...palette, ...(sp.palette ?? {}) };
    const variants: Record<string, Record<string, string>> = { base: {}, ...(sp.variants ?? {}) };
    for (const [variant, swap] of Object.entries(variants)) {
      const pal = { ...base, ...swap };
      for (const [frame, rows] of Object.entries(sp.frames)) {
        const key = texKey(sp.id, frame, variant);
        if (scene.textures.exists(key)) continue;
        const w = rows[0].length, h = rows.length;
        const tex = scene.textures.createCanvas(key, w, h);
        if (!tex) continue;
        const ctx = tex.getContext();
        rows.forEach((row, y) => {
          for (let x = 0; x < row.length; x++) {
            const color = pal[row[x]];
            if (row[x] === '.' || !color) continue;
            ctx.fillStyle = color;
            ctx.fillRect(x, y, 1, 1);
          }
        });
        tex.refresh();
        tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
      }
    }
  }
}
