import { describe, expect, it } from 'vitest';
import { World } from '../src/sim/world';
import { simContent } from '../src/content/registry';
import { START_X, testLevel, withHazard } from './helpers';

const idle = { mx: 0, my: 0 };

function walk(w: World, ticks: number, input = idle) {
  for (let i = 0; i < ticks && !w.ended; i++) w.step(input);
}

describe('rules', () => {
  it('stepping in poo dirties your shoes (or brings luck with the left foot)', () => {
    const w = new World(testLevel([{ at: 150, hazard: 'poo', x: START_X }]), simContent, 1);
    walk(w, 200);
    expect(w.stats.poo).toBe(1);
    expect(w.shoes).toBe(75);
  });

  it('hopping clears poo', () => {
    const w = new World(testLevel([{ at: 150, hazard: 'poo', x: START_X }]), simContent, 1);
    while (w.player.d < 150 - 26) w.step(idle);
    w.step({ ...idle, hop: true });
    walk(w, 40);
    expect(w.stats.poo).toBe(0);
    expect(w.shoes).toBe(100);
  });

  it('you can steal an umbrella and karma remembers', () => {
    const hz = withHazard('umbrellaStand', { params: { noticeChance: 0 } });
    const w = new World(testLevel([{ at: 40, hazard: 'umbrellaStand', x: START_X }]), { ...simContent, hazards: hz }, 3);
    walk(w, 20);
    expect(w.stealable).toBeDefined();
    w.step({ ...idle, umbrella: true });
    expect(w.player.umbrellas).toBe(1);
    expect(w.karma).toBe(1);
    expect(w.stats.umbrellas).toBe(1);
    expect(w.stealable).toBeUndefined();
  });

  it('getting caught stealing costs nerves and no umbrella', () => {
    const hz = withHazard('umbrellaStand', { params: { noticeChance: 1 } });
    const w = new World(testLevel([{ at: 40, hazard: 'umbrellaStand', x: START_X }]), { ...simContent, hazards: hz }, 3);
    walk(w, 20);
    w.step({ ...idle, umbrella: true });
    expect(w.player.umbrellas).toBe(0);
    expect(w.nerves).toBe(85);
    expect(w.events.some((e) => e.type === 'caught')).toBe(true);
  });

  it('an open umbrella blocks the mop bucket', () => {
    const hz = withHazard('umbrellaStand', { params: { noticeChance: 0 } });
    const lvl = testLevel([
      { at: 40, hazard: 'umbrellaStand', x: START_X },
      { at: 400, hazard: 'bucket', x: 56 },
    ]);
    const w = new World(lvl, { ...simContent, hazards: hz }, 5);
    walk(w, 20);
    w.step({ ...idle, umbrella: true }); // steal
    while (w.player.d < 400 - 150) w.step({ mx: -1, my: 0 }); // hug the wall, into the splash zone
    w.step({ mx: -1, my: 0, umbrella: true }); // open it
    walk(w, 200, { mx: -1, my: 0 });
    expect(w.stats.splashes).toBe(0);
    expect(w.shoes).toBe(100);
  });

  it('the bucket gets you if you walk along the wall unprotected', () => {
    const w = new World(testLevel([{ at: 300, hazard: 'bucket', x: 56 }]), simContent, 5);
    walk(w, 60 * 10, { mx: -1, my: 0 });
    expect(w.stats.splashes).toBe(1);
  });

  it('...but stepping away from the wall dodges it', () => {
    const w = new World(testLevel([{ at: 300, hazard: 'bucket', x: 56 }]), simContent, 5);
    walk(w, 60 * 10, { mx: 1, my: 0 });
    expect(w.stats.splashes).toBe(0);
  });

  it('a stare freezes the incoming aznaram', () => {
    const w = new World(testLevel([{ at: 600, hazard: 'aznaram', lane: 'sidewalk' }]), simContent, 9);
    while (!w.entities.some((e) => e.state === 'telegraph')) w.step(idle);
    w.step({ ...idle, stare: true });
    expect(w.events.some((e) => e.type === 'frozen')).toBe(true);
    expect(w.entities.find((e) => e.def.id === 'aznaram')!.frozen).toBeGreaterThan(0);
  });

  it('standing still in the aznaram lane gets you run over; complaining deflects him', () => {
    const run = (complain: boolean) => {
      const w = new World(testLevel([{ at: 600, hazard: 'aznaram', lane: 'sidewalk' }]), simContent, 9);
      for (let i = 0; i < 600; i++) {
        const e = w.entities.find((x) => x.def.id === 'aznaram');
        const close = !!e && e.state === 'active' && e.d - w.player.d < 90;
        w.step({ mx: 0, my: -1, complain: complain && close });
      }
      return w;
    };
    expect(run(false).stats.hits).toBe(1);
    expect(run(true).stats.hits).toBe(0);
  });

  it('dawdling makes you late; walking makes you arrive', () => {
    const slow = new World(testLevel([]), simContent, 1);
    walk(slow, 60 * 200, { mx: 0, my: -1 });
    expect(slow.ended).toBe('late');
    const fast = new World(testLevel([]), simContent, 1);
    walk(fast, 60 * 200, { mx: 0, my: 1 });
    expect(fast.ended).toBe('arrived');
  });
});
