// Auto-discovers every JSON file under content/. Contributors just drop a file
// in the right folder — no code changes needed to register it.
import paletteFile from '../../content/palette.json';
import legendFile from '../../content/chunk-legend.json';
import type { BossDef, ChunkDef, HazardDef, LegendCell, LevelDef, Lang, MusicDef, SimContent, SpriteDef, Strings } from './types';

const hazardFiles = import.meta.glob<HazardDef>('../../content/hazards/*.json', { eager: true, import: 'default' });
const levelFiles = import.meta.glob<LevelDef>('../../content/levels/*.json', { eager: true, import: 'default' });
const spriteFiles = import.meta.glob<SpriteDef>('../../content/sprites/*.json', { eager: true, import: 'default' });
const musicFiles = import.meta.glob<MusicDef>('../../content/music/*.json', { eager: true, import: 'default' });
const chunkFiles = import.meta.glob<ChunkDef>('../../content/chunks/*.json', { eager: true, import: 'default' });
const bossFiles = import.meta.glob<BossDef>('../../content/bosses/*.json', { eager: true, import: 'default' });
const stringFiles = import.meta.glob<Strings>('../../content/i18n/*.json', { eager: true, import: 'default' });

export const hazards: Map<string, HazardDef> = new Map(Object.values(hazardFiles).map((h) => [h.id, h]));

export const bosses: Map<string, BossDef> = new Map(Object.values(bossFiles).map((b) => [b.id, b]));
export const sprites: Map<string, SpriteDef> = new Map(Object.values(spriteFiles).map((s) => [s.id, s]));
export const music: Map<string, MusicDef> = new Map(Object.values(musicFiles).map((m) => [m.id, m]));
export const palette: Record<string, string> = paletteFile.colors;
export const chunks: Map<string, ChunkDef> = new Map(Object.values(chunkFiles).map((c) => [c.id, c]));
export const legend: Record<string, LegendCell> = legendFile.cells;
export const simContent: SimContent = { hazards, bosses, chunks, legend, pathLanes: legendFile.pathLanes };

export const levels: LevelDef[] = Object.values(levelFiles).sort((a, b) => a.order - b.order);

export const strings: Record<string, Strings> = Object.fromEntries(
  Object.entries(stringFiles).map(([path, s]) => [path.split('/').pop()!.replace('.json', ''), s]),
);

export const languages = Object.keys(strings) as Lang[];

export function getLevel(id: string): LevelDef {
  const lv = levels.find((l) => l.id === id);
  if (!lv) throw new Error(`Unknown level "${id}"`);
  return lv;
}
