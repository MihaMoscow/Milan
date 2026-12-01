import { describe, expect, it } from 'vitest';
import { World } from '../src/sim/world';
import { getLevel, simContent } from '../src/content/registry';

describe('traffic on Monday', () => {
  it('cars, riders, people on phones and aznaram keep turning up', () => {
    const w = new World(getLevel('mon-nolo'), simContent, 20261201);
    const seen = new Set<string>();
    for (let i = 0; i < 60 * 40; i++) {
      w.nerves = w.shoes = 100; // an invincible tourist, just watching the street go by
      w.penaltyMinutes = 0;
      w.step({});
      for (const e of w.entities) seen.add(e.def.id);
    }
    for (const id of ['movingCar', 'rider', 'walker', 'aznaram', 'car']) expect(seen).toContain(id);
  });

  it('the sidewalk is never fully walled off by traffic', () => {
    const w = new World(getLevel('mon-nolo'), simContent, 3);
    for (let i = 0; i < 60 * 40 && !w.ended; i++) {
      w.nerves = w.shoes = 100;
      w.penaltyMinutes = 0;
      w.step({});
      const solid = (lane: number, d: number) => w.entities.some((e) => (e.def.behaviour === 'mover' || e.def.behaviour === 'block') &&
        e.state !== 'deflected' && e.lane <= lane && lane < e.lane + e.span && Math.abs(e.d - d) < 30);
      for (const e of w.entities) if (e.def.id === 'walker') expect([0, 1, 2].every((l) => solid(l, e.d))).toBe(false);
    }
  });
});
