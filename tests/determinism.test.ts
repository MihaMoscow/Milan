import { describe, expect, it } from 'vitest';
import { Rng } from '../src/sim/rng';
import { World, type InputFrame } from '../src/sim/world';
import { getLevel, simContent } from '../src/content/registry';

const script = (tick: number): InputFrame => ({
  left: tick % 89 === 0,
  right: tick % 61 === 0,
  jump: tick % 47 === 0,
  rage: tick % 300 === 0,
});

function play(seed: number, ticks = 6000): World {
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
    expect(play(20261201).hash()).toBe(play(20261201).hash());
  });

  it('different seeds build different streets', () => {
    expect(play(1).hash()).not.toBe(play(2).hash());
  });

  it('a recorded run replays exactly from its input log', () => {
    const original = play(777);
    const replay = new World(getLevel('mon-nolo'), simContent, 777);
    for (const input of original.inputs) replay.step(input);
    expect(replay.hash()).toBe(original.hash());
  });
});
