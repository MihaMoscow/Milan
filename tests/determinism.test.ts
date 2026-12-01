import { describe, expect, it } from 'vitest';
import { Rng } from '../src/sim/rng';
import { World, type InputFrame } from '../src/sim/world';
import { getLevel, simContent } from '../src/content/registry';

const script = (tick: number): InputFrame => ({
  mx: Math.sin(tick / 37),
  my: Math.cos(tick / 91) * 0.6,
  hop: tick % 97 === 0,
  stare: tick % 211 === 0,
  complain: tick % 433 === 0,
  umbrella: tick % 53 === 0,
});

function run(seed: number, ticks = 4000): World {
  const w = new World(getLevel('mon-nolo'), simContent, seed);
  for (let i = 0; i < ticks && !w.ended; i++) w.step(script(i));
  return w;
}

describe('determinism', () => {
  it('rng repeats for the same seed', () => {
    const a = new Rng(42), b = new Rng(42);
    for (let i = 0; i < 100; i++) expect(a.next()).toBe(b.next());
  });

  it('same seed + same inputs = identical run', () => {
    expect(run(20261201).hash()).toBe(run(20261201).hash());
  });

  it('different seeds produce different streets', () => {
    expect(run(1).hash()).not.toBe(run(2).hash());
  });

  it('a recorded run replays exactly from its input log', () => {
    const original = run(777);
    const replay = new World(getLevel('mon-nolo'), simContent, 777);
    for (const input of original.inputs) replay.step(input);
    expect(replay.hash()).toBe(original.hash());
  });
});
