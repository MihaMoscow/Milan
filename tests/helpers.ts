import type { HazardDef, LevelDef } from '../src/content/types';
import { hazards } from '../src/content/registry';

export function testLevel(spawns: LevelDef['spawns'], extra: Partial<LevelDef> = {}): LevelDef {
  return {
    id: 'test', order: 99, day: 'level.mon-nolo.day', zone: 'level.mon-nolo.zone',
    length: 3000, startClock: 510, deadlineClock: 540, secondsPerMinute: 3,
    speeds: { base: 70, hurry: 120, slow: 22, strafe: 190 },
    lanes: [
      { id: 'wall', from: 0, to: 56, color: '#000000', walkable: false },
      { id: 'sidewalk', from: 56, to: 196, color: '#000000', walkable: true },
    ],
    spawns, random: [], authors: ['test'],
    ...extra,
  };
}

export function withHazard(id: string, patch: Partial<HazardDef>): Map<string, HazardDef> {
  const m = new Map(hazards);
  const base = m.get(id)!;
  m.set(id, { ...base, ...patch, params: { ...base.params, ...patch.params } });
  return m;
}

/** Sidewalk centre — where the player starts in testLevel. */
export const START_X = 126;
