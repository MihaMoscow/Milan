import { describe, expect, it } from 'vitest';
import { RAGE_MAX, World, type InputFrame } from '../src/sim/world';
import { getLevel, simContent } from '../src/content/registry';
import { run, testWorld } from './helpers';

const raceLevel = (seed = 1) =>
  testWorld(['.....'], { level: { boss: { id: 'sciura', at: 600 }, length: 5000, deadlineClock: 600, speed: { start: 200, max: 260, accel: 2 } }, seed });

/** A competent human: dodges what's in its lane, keeps away from her, complains when it can. */
function smart(w: World): InputFrame {
  const p = w.player;
  const r = w.race;
  const danger = (lane: number, from: number, to: number) =>
    w.entities.some((e) => e.state !== 'done' && !e.hit && e.lane <= lane && lane < e.lane + e.span && e.d - p.d > from && e.d - p.d < to &&
      (e.def.behaviour === 'block' || e.def.behaviour === 'mine' || e.def.behaviour === 'charger'));
  const sciuraIn = (lane: number) => !!r && r.lane === lane && r.d - p.d > -10 && r.d - p.d < 160;
  const jumpable = w.entities.some((e) => e.state !== 'done' && !e.hit && e.lane <= p.lane && p.lane < e.lane + e.span &&
    e.def.damageType === 'ground' && e.d - p.d > 15 && e.d - p.d < 45);
  if (jumpable) return { jump: true };
  if (w.rage >= RAGE_MAX && r && Math.abs(r.d - p.d) < 400) return { rage: true };
  if (sciuraIn(p.lane) || danger(p.lane, 40, 220)) {
    const safe = (l: number) => l >= 0 && l <= 3 && !sciuraIn(l) && !danger(l, -20, 220);
    if (safe(p.lane - 1)) return { left: true };
    if (safe(p.lane + 1)) return { right: true };
  }
  return {};
}

describe('boss: race the Sciura to the tram', () => {
  it('starts at the boss point with her running next to you', () => {
    const w = raceLevel();
    while (!w.race) w.step({});
    expect(w.race.state).toBe('intro');
    expect(Math.abs(w.race.lane - w.player.lane)).toBe(1);
  });

  it('a competent player wins, boards the tram and rides to the office', () => {
    let wins = 0;
    for (const seed of [1, 2, 3, 4, 5]) {
      const w = raceLevel(seed);
      run(w, 90, smart);
      if (w.stats.race === 1) {
        wins++;
        expect(w.ended).toBe('arrived');
      }
    }
    expect(wins).toBeGreaterThanOrEqual(4);
  });

  it('a player who eats every obstacle loses the race and the minutes', () => {
    const w = raceLevel(2);
    let lost = false;
    for (let i = 0; i < 60 * 60 && !w.ended; i++) {
      // Always step into whatever the dogs throw at you.
      const target = w.entities.find((e) => e.state !== 'done' && !e.hit && e.d > w.player.d + 60 && e.d < w.player.d + 300);
      w.step(target ? (target.lane > w.player.lane ? { right: true } : target.lane < w.player.lane ? { left: true } : {}) : {});
      if (w.events.some((e) => e.type === 'raceLost')) lost = true;
    }
    expect(lost).toBe(true);
    expect(w.penaltyMinutes).toBeGreaterThanOrEqual(2);
  });

  it('a complaint makes her stumble', () => {
    const w = raceLevel();
    while (!w.race || w.race.state !== 'race') w.step({});
    w.rage = RAGE_MAX;
    w.step({ rage: true });
    expect(w.race.stumble).toBeGreaterThan(0);
    expect(w.events.some((e) => e.type === 'stumble')).toBe(true);
  });

  it('the real Monday level has the race in it', () => {
    const w = new World(getLevel('mon-nolo'), simContent, 7);
    expect(w.raceStopD).toBeGreaterThan(getLevel('mon-nolo').boss!.at);
  });
});
