import { describe, expect, it } from 'vitest';
import { levels, simContent, strings } from '../src/content/registry';
import { World } from '../src/sim/world';

describe('content', () => {
  it('has Italian and English with identical keys', () => {
    expect(Object.keys(strings).sort()).toEqual(expect.arrayContaining(['en', 'it']));
    const it_ = Object.keys(strings.it).sort();
    for (const lang of Object.keys(strings)) expect(Object.keys(strings[lang]).sort()).toEqual(it_);
  });

  it('every level builds a world with every seed we try', () => {
    expect(levels.length).toBeGreaterThan(0);
    for (const lv of levels) for (const seed of [1, 2, 3, 20261201]) expect(() => new World(lv, simContent, seed)).not.toThrow();
  });
});
