import { describe, expect, it } from 'vitest';
import { RAGE_MAX } from '../src/sim/world';
import { rowD, run, runTo, testWorld } from './helpers';

// The player starts in lane 1 (the sidewalk). Lanes: 0 shops, 1 sidewalk, 2 parking, 3 road with tram tracks.

describe('lane runner rules', () => {
  it('runs forward by itself', () => {
    const w = run(testWorld(['....']), 2);
    expect(w.player.d).toBeGreaterThan(250);
  });

  it('coins in your lane are collected', () => {
    const w = run(testWorld(['.o..', '.o..', '.o..']), 4);
    expect(w.coins).toBe(3);
  });

  it('a parked car in your lane: crash', () => {
    const w = run(testWorld(['.C..']), 4);
    expect(w.stats.crashes).toBe(1);
    expect(w.nerves).toBe(85);
  });

  it('...switch lane and you pass it', () => {
    const w = testWorld(['.C..']);
    w.step({ right: true });
    run(w, 4);
    expect(w.player.lane).toBe(2);
    expect(w.stats.crashes).toBe(0);
  });

  it('you cannot jump over a car', () => {
    const w = testWorld(['.C..']);
    runTo(w, rowD(0, 1), 40);
    w.step({ jump: true });
    run(w, 3);
    expect(w.stats.crashes).toBe(1);
  });

  it('jumping clears poo; not jumping does not', () => {
    const dirty = run(testWorld(['.P..']), 4);
    expect(dirty.stats.poo).toBe(1);
    const clean = testWorld(['.P..']);
    runTo(clean, rowD(0, 1), 40);
    clean.step({ jump: true });
    run(clean, 3);
    expect(clean.stats.poo).toBe(0);
    expect(clean.shoes).toBe(100);
  });

  it('a car parked across two lanes blocks both', () => {
    const w = testWorld(['X...']);
    w.step({ left: true }); // lane 0, still covered
    run(w, 4);
    expect(w.stats.crashes).toBe(1);
  });

  it('running through an umbrella stand steals an umbrella, which then blocks the mop bucket', () => {
    const w = testWorld(['B...', '....', '....', '....', '....', 'U...'], { hazards: { umbrellaStand: { params: { noticeChance: 0 } } } });
    w.step({ left: true });
    run(w, 6);
    expect(w.stats.umbrellas).toBe(1);
    expect(w.karma).toBe(1);
    expect(w.stats.splashes).toBe(0);
    expect(w.player.umbrellas).toBe(0);
  });

  it('the bucket gets you along the shopfronts; the sidewalk is safe', () => {
    const wet = testWorld(['B...']);
    wet.step({ left: true });
    run(wet, 4);
    expect(wet.stats.splashes).toBe(1);
    const dry = run(testWorld(['B...']), 4);
    expect(dry.stats.splashes).toBe(0);
  });

  it('the tram flattens you on the tracks and ignores you elsewhere', () => {
    const onTracks = testWorld(['...T']);
    for (let i = 0; i < 3; i++) onTracks.step({ right: true }), onTracks.step({});
    run(onTracks, 6);
    expect(onTracks.player.lane).toBe(3);
    expect(onTracks.stats.hits).toBe(1);
    const safe = run(testWorld(['...T']), 6);
    expect(safe.stats.hits).toBe(0);
  });

  it('getting hurt fills the rage meter; a full meter clears the cars ahead', () => {
    const w = testWorld(['.C..', '....', '....', '....', '....', '.P..']);
    run(w, 2.6);
    expect(w.rage).toBeGreaterThan(0);
    w.rage = RAGE_MAX;
    runTo(w, rowD(0, 6), 200);
    w.step({ rage: true });
    expect(w.rage).toBe(0);
    run(w, 3);
    expect(w.stats.crashes).toBe(0);
  });

  it('the tram does not care about your complaints', () => {
    const w = testWorld(['...T']);
    run(w, 1);
    w.rage = RAGE_MAX;
    w.step({ rage: true });
    expect(w.events.some((e) => e.type === 'tramIgnores')).toBe(true);
  });

  it('oncoming cars on the road: crash if you stay there', () => {
    const w = testWorld(['...V']);
    for (let i = 0; i < 2; i++) w.step({ right: true }), w.step({});
    run(w, 4);
    expect(w.player.lane).toBe(3);
    expect(w.stats.crashes).toBe(1);
    const safe = run(testWorld(['...V']), 4);
    expect(safe.stats.crashes).toBe(0);
  });

  it('a slow car ahead in your lane: you catch up and hit its back', () => {
    const w = testWorld(['...L']);
    for (let i = 0; i < 2; i++) w.step({ right: true }), w.step({});
    run(w, 8);
    expect(w.stats.crashes).toBe(1);
  });

  it('someone on their phone: bump into them', () => {
    const w = run(testWorld(['.W..']), 6);
    expect(w.stats.hits).toBe(1);
  });

  it('the complaint also scares moving cars off the road', () => {
    const w = testWorld(['...V']);
    for (let i = 0; i < 2; i++) w.step({ right: true }), w.step({});
    run(w, 0.5);
    w.rage = RAGE_MAX;
    w.step({ rage: true });
    run(w, 4);
    expect(w.stats.crashes).toBe(0);
  });

  it('crashing costs time; a clean run arrives', () => {
    const clean = run(testWorld(['....'], { level: { length: 2000 } }), 30);
    expect(clean.ended).toBe('arrived');
    const crashy = testWorld(['.C..', '.C..', '.C..', '.C..'], { level: { length: 2000 } });
    run(crashy, 30);
    expect(crashy.penaltyMinutes).toBeGreaterThan(0);
  });

  it('dawdling is impossible, but getting stunned all day makes you late', () => {
    const w = testWorld(['....'], { level: { length: 100000 } });
    run(w, 200);
    expect(w.ended).toBe('late');
  });
});
