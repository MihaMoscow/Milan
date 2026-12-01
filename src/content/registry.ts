// Auto-discovers every JSON file under content/. Contributors just drop a file
// in the right folder — no code changes needed to register it.
import type { HazardDef, LevelDef, Lang, Strings } from './types';

const hazardFiles = import.meta.glob<HazardDef>('../../content/hazards/*.json', { eager: true, import: 'default' });
const levelFiles = import.meta.glob<LevelDef>('../../content/levels/*.json', { eager: true, import: 'default' });
const stringFiles = import.meta.glob<Strings>('../../content/i18n/*.json', { eager: true, import: 'default' });

export const hazards: Map<string, HazardDef> = new Map(Object.values(hazardFiles).map((h) => [h.id, h]));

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
