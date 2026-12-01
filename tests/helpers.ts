import type { ChunkDef, HazardDef, LevelDef, SimContent } from '../src/content/types';
import { simContent } from '../src/content/registry';
import { World, type InputFrame } from '../src/sim/world';

const EMPTY: ChunkDef = { id: 'empty', difficulty: 1, rows: ['.....'], authors: ['test'] };

/** A level whose street is exactly `rows` (first row = farthest) and then nothing. */
export function testWorld(
  rows: string[],
  opts: { level?: Partial<LevelDef>; hazards?: Record<string, Partial<HazardDef>>; seed?: number } = {},
): World {
  const chunk: ChunkDef = { id: 'test', difficulty: 0, rows, authors: ['test'] };
  const hazards = new Map(simContent.hazards);
  for (const [id, patch] of Object.entries(opts.hazards ?? {})) {
    const base = hazards.get(id)!;
    hazards.set(id, { ...base, ...patch, params: { ...base.params, ...patch.params } });
  }
  const content: SimContent = {
    ...simContent,
    hazards,
    chunks: new Map([...simContent.chunks, ['test', chunk], ['empty', EMPTY]]),
  };
  const level: LevelDef = {
    id: 'test', order: 99, day: 'level.mon-nolo.day', zone: 'level.mon-nolo.zone',
    length: 4000, startClock: 510, deadlineClock: 540, secondsPerMinute: 3.5,
    speed: { start: 170, max: 170, accel: 0 },
    lanes: [{ id: 'shops', color: '#000000' }, { id: 'sidewalk', color: '#000000' }, { id: 'parking', color: '#000000' }, { id: 'bike', color: '#000000' }, { id: 'tram', color: '#000000' }],
    chunks: { start: ['test'], pool: ['empty'], rowSpacing: 70, gapRows: [0, 0] },
    authors: ['test'],
    ...opts.level,
  };
  return new World(level, content, opts.seed ?? 1);
}

/** Distance of row `r` (0 = first/farthest) in a testWorld chunk of `n` rows. */
export const rowD = (r: number, n: number) => 380 + (n - 1 - r) * 70;

export function run(w: World, seconds: number, input: (w: World) => InputFrame = () => ({})): World {
  for (let i = 0; i < seconds * 60 && !w.ended; i++) w.step(input(w));
  return w;
}

/** Runs until the player is `before` px short of distance d. */
export function runTo(w: World, d: number, before = 0): World {
  while (w.player.d < d - before && !w.ended) w.step({});
  return w;
}
