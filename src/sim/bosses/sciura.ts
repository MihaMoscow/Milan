/**
 * Boss: La Sciura con 3 cani.
 *
 * She stands at the top of the arena. Her three dogs swing around her on long
 * leashes that sweep the sidewalk like tripwires, and they leave poo behind.
 * Hop over a leash or get tripped.
 *
 * Weak moment: a STARE makes her stop to gossip. The leashes go slack, and a
 * COMPLAINT from close enough costs her patience. Three phases, each faster;
 * in the last one the leashes stretch and shrink into a web.
 *
 * Deterministic: only the host's seeded rng and fixed steps.
 */
import type { BossDef, BossPhase, Effects } from '../../content/types';
import type { Rng } from '../rng';
import type { EventType, Stats } from '../world';

export interface BossHost {
  readonly rng: Rng;
  readonly player: { x: number; d: number };
  readonly airborne: boolean;
  readonly walkMin: number;
  readonly walkMax: number;
  readonly stats: Stats;
  applyEffects(fx: Effects): void;
  emit(type: EventType, entity?: number): void;
  say(keys: string[] | undefined, speaker?: string): void;
  spawnHazard(id: string, x: number, d: number): void;
}

export type BossState = 'intro' | 'fight' | 'chat' | 'outro' | 'gone';

export interface Minion {
  x: number;
  d: number;
  facing: 1 | -1;
  variant: string;
  nextPoo: number;
  sitting: boolean;
}

const ARENA_BACK = 110;
const ARENA_FRONT = 240;
const BOSS_AHEAD = 290;

/** She holds the first part of each leash up off the ground; only the rest trips you. */
export const LEASH_HELD = 0.3;

/** Distance from a point to the ground-level part of a leash (hand → dog). */
export function leashDistance(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  const t = Math.max(LEASH_HELD, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

export class SciuraBoss {
  state: BossState = 'intro';
  patience: number;
  /** Fight clock: only advances while she is actively fighting. */
  t = 0;
  stateT: number;
  x: number;
  d: number;
  readonly minions: Minion[];
  private tripCd = 0;

  constructor(
    readonly def: BossDef,
    private host: BossHost,
    readonly arenaD: number,
  ) {
    this.patience = def.patience;
    this.x = (host.walkMin + host.walkMax) / 2;
    this.d = arenaD + BOSS_AHEAD;
    this.stateT = this.p('introTime', 2.5);
    const variants = def.sprites.minionVariants ?? ['base', 'base', 'base'];
    this.minions = variants.map((variant, i) => ({
      x: this.x + (i - 1) * 40, d: this.d - 40 - (i % 2) * 14, facing: i === 0 ? -1 : 1,
      variant, nextPoo: 0, sitting: true,
    }));
    host.say(def.lines.intro, def.name);
  }

  private p(name: string, fallback: number): number {
    return this.def.params[name] ?? fallback;
  }

  get engaged(): boolean {
    return this.state !== 'gone';
  }
  get dMin(): number {
    return this.arenaD - ARENA_BACK;
  }
  get dMax(): number {
    return this.arenaD + ARENA_FRONT;
  }
  /** Where the leashes start (her hand). */
  get hand(): { x: number; d: number } {
    return { x: this.x + 12, d: this.d - 6 };
  }
  get phase(): BossPhase {
    return this.def.phases.find((ph) => this.patience > ph.until) ?? this.def.phases[this.def.phases.length - 1];
  }
  get phaseIndex(): number {
    return this.def.phases.indexOf(this.phase);
  }
  get leashesSlack(): boolean {
    return this.state !== 'fight';
  }

  update(dt: number): void {
    this.tripCd = Math.max(0, this.tripCd - dt);
    switch (this.state) {
      case 'intro':
        this.stateT -= dt;
        if (this.stateT <= 0) this.startFight();
        break;
      case 'fight':
        this.t += dt;
        this.moveMinions();
        this.dropPoo();
        this.checkTrips();
        break;
      case 'chat':
        this.stateT -= dt;
        if (this.stateT <= 0) {
          this.state = 'fight';
          this.minions.forEach((m) => (m.sitting = false));
        }
        break;
      case 'outro':
        this.stateT -= dt;
        this.d += 90 * dt;
        for (const m of this.minions) {
          m.d += 110 * dt;
          m.x += (this.x - m.x) * Math.min(1, 2 * dt);
          m.sitting = false;
        }
        if (this.stateT <= 0) {
          this.state = 'gone';
          this.host.emit('bossGone');
        }
        break;
      case 'gone':
        break;
    }
  }

  /** Returns true if the stare made her stop to chat (and should cost a cooldown). */
  onStare(): boolean {
    if (this.state !== 'fight') return false;
    this.state = 'chat';
    this.stateT = this.p('chatTime', 3);
    this.minions.forEach((m) => (m.sitting = true));
    this.host.say(this.def.lines.chat, this.def.name);
    this.host.emit('bossChat');
    return true;
  }

  onComplain(): void {
    if (this.state !== 'chat') return;
    const pl = this.host.player;
    if (Math.hypot(pl.x - this.x, pl.d - this.d) > this.p('complainRange', 230)) return;
    this.patience = Math.max(0, this.patience - this.p('damage', 34));
    if (this.patience <= 0) {
      this.state = 'outro';
      this.stateT = this.p('outroTime', 2);
      this.host.stats.boss = 1;
      this.host.say(this.def.lines.defeat, this.def.name);
      this.host.emit('bossDown');
    } else {
      this.state = 'fight';
      this.minions.forEach((m) => (m.sitting = false));
      this.host.say(this.def.lines.hurt, this.def.name);
      this.host.emit('bossHit');
    }
  }

  private startFight(): void {
    this.state = 'fight';
    for (const m of this.minions) {
      m.sitting = false;
      m.nextPoo = this.host.rng.range(1.5, 3);
    }
  }

  private moveMinions(): void {
    const ph = this.phase;
    const leash = this.p('leash', 250);
    const h = this.hand;
    this.minions.forEach((m, i) => {
      const phi = (i * Math.PI * 2) / 3;
      const omega = ph.speed * (ph.web ? 1 + 0.35 * i : 1);
      const theta = ph.amp * Math.sin(omega * this.t + phi);
      const len = leash * (ph.web ? 0.7 + 0.3 * Math.sin(0.9 * this.t + i * 1.7) : 1);
      const nx = Math.max(this.host.walkMin + 10, Math.min(this.host.walkMax - 10, h.x + len * Math.sin(theta)));
      const nd = h.d - len * Math.cos(theta);
      if (Math.abs(nx - m.x) > 0.01) m.facing = nx > m.x ? 1 : -1;
      m.x = nx;
      m.d = nd;
    });
  }

  private dropPoo(): void {
    const every = this.phase.pooEvery ?? [3, 4.5];
    for (const m of this.minions) {
      if (this.t < m.nextPoo) continue;
      m.nextPoo = this.t + this.host.rng.range(every[0], every[1]);
      if (m.d > this.dMin && m.d < this.dMax) this.host.spawnHazard('poo', m.x, m.d);
    }
  }

  private checkTrips(): void {
    if (this.tripCd > 0 || this.host.airborne) return;
    const pl = this.host.player;
    const h = this.hand;
    const hitDist = this.p('leashHit', 9);
    for (const m of this.minions) {
      const onLeash = leashDistance(pl.x, pl.d, h.x, h.d, m.x, m.d) < hitDist;
      const onDog = Math.abs(m.x - pl.x) < 18 && Math.abs(m.d - pl.d) < 14;
      if (!onLeash && !onDog) continue;
      this.tripCd = this.p('tripCooldown', 1.2);
      this.host.applyEffects({ nerves: this.p('tripNerves', -8), stun: this.p('tripStun', 0.6) });
      pl.d = Math.max(this.dMin, pl.d - 24);
      this.host.stats.trips++;
      this.host.emit('trip');
      if (this.host.rng.chance(0.5)) this.host.say(this.def.lines.taunt, this.def.name);
      return;
    }
  }
}
