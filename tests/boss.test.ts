import { describe, expect, it } from 'vitest';
import { World, type InputFrame } from '../src/sim/world';
import { getLevel, simContent } from '../src/content/registry';
import { leashDistance } from '../src/sim/bosses/sciura';
import { testLevel } from './helpers';

const bossLevel = () =>
  testLevel([], { boss: { id: 'sciura', at: 300 }, length: 1200, startClock: 0, deadlineClock: 1000 });

/**
 * A competent human: hangs back and hops over incoming leashes, stares when the
 * stare is ready, runs up while she gossips and complains from close by.
 */
function smartInput(w: World): InputFrame {
  const b = w.boss;
  if (!b) return { mx: 0, my: 1 };
  const p = w.player;
  const h = b.hand;
  const leashNear = b.state === 'fight' && b.minions.some((m) => leashDistance(p.x, p.d, h.x, h.d, m.x, m.d) < 30);
  const close = Math.hypot(p.x - b.x, p.d - b.d) < 200;
  const chatting = b.state === 'chat';
  return {
    mx: chatting ? Math.sign(b.x - p.x) : 0,
    my: chatting ? 1 : p.d > b.arenaD ? -1 : 0,
    hop: leashNear,
    stare: b.state === 'fight' && w.cooldowns.stare <= 0,
    complain: chatting && close,
  };
}

describe('boss: la Sciura con 3 cani', () => {
  it('starts when you reach her and blocks the way', () => {
    const w = new World(bossLevel(), simContent, 1);
    while (!w.boss) w.step({ mx: 0, my: 1 });
    expect(w.boss.state).toBe('intro');
    for (let i = 0; i < 60 * 20; i++) w.step({ mx: 0, my: 1, hop: i % 30 === 0 });
    expect(w.boss).not.toBeNull();
    expect(w.player.d).toBeLessThanOrEqual(w.boss!.dMax);
    expect(w.ended).toBeNull();
  });

  it('stare, get close, complain: three times and she leaves', () => {
    const w = new World(bossLevel(), simContent, 2);
    for (let i = 0; i < 60 * 120 && !w.ended; i++) w.step(smartInput(w));
    expect(w.stats.boss).toBe(1);
    expect(w.boss).toBeNull();
    expect(w.ended).toBe('arrived');
  });

  it('complaining from too far away does nothing to her', () => {
    const w = new World(bossLevel(), simContent, 3);
    while (!w.boss || w.boss.state !== 'fight') w.step({ mx: 0, my: 0 });
    for (let i = 0; i < 120; i++) w.step({ mx: 0, my: -1, hop: i % 30 === 0 }); // back off to the arena edge
    w.step({ mx: 0, my: 0, stare: true });
    expect(w.boss!.state).toBe('chat');
    w.step({ mx: 0, my: 0, complain: true });
    expect(w.boss!.patience).toBe(100);
  });

  it('standing around during the fight gets you tripped by leashes', () => {
    const w = new World(bossLevel(), simContent, 4);
    while (!w.boss || w.boss.state !== 'fight') w.step({ mx: 0, my: 0 });
    for (let i = 0; i < 60 * 20; i++) w.step({ mx: 0, my: 0.3 });
    expect(w.stats.trips).toBeGreaterThan(0);
  });

  it('her dogs leave poo in the arena', () => {
    const w = new World(bossLevel(), simContent, 5);
    while (!w.boss || w.boss.state !== 'fight') w.step({ mx: 0, my: 0 });
    for (let i = 0; i < 60 * 8; i++) w.step({ mx: 0, my: 0, hop: i % 30 === 0 });
    expect(w.entities.filter((e) => e.def.id === 'poo').length).toBeGreaterThan(0);
  });
});

describe('narrator', () => {
  it('Radio Lamentela fills the quiet moments', () => {
    const w = new World(getLevel('mon-nolo'), simContent, 6);
    const keys: string[] = [];
    for (let i = 0; i < 60 * 40; i++) {
      w.step({ mx: 0, my: 0 });
      for (const e of w.events) if (e.type === 'narrate' && e.key) keys.push(e.key);
    }
    expect(keys.some((k) => k.startsWith('radio.idle'))).toBe(true);
  });
});
