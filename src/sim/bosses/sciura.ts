/**
 * Boss: La Sciura con 3 cani — the race to tram 9.
 *
 * She runs next to you towards the tram stop. When she's just ahead she cuts
 * into your lane (bumping into her = shoved). Her dogs make trouble ahead of
 * you: leash barriers across several lanes (jump them), poo trails and a dog
 * charging down a lane. A full rage meter makes her stumble and lose ground.
 * First to the stop gets the tram.
 *
 * Deterministic: only the host's seeded rng and fixed steps.
 */
import type { BossDef, BossPhase, Effects } from '../../content/types';
import type { Rng } from '../rng';
import type { EventType, Stats } from '../world';

export interface RaceHost {
  readonly rng: Rng;
  readonly player: { lane: number; x: number; d: number; speed: number };
  readonly baseSpeed: number;
  readonly laneCount: number;
  readonly stats: Stats;
  laneX(lane: number): number;
  applyEffects(fx: Effects): void;
  emit(type: EventType, entity?: number): void;
  say(keys: string[] | undefined, speaker?: string): void;
  spawnHazard(id: string, lane: number, d: number, span?: number): void;
  endRace(won: boolean): void;
}

export type RaceState = 'intro' | 'race' | 'won' | 'lost';

export class SciuraRace {
  state: RaceState = 'intro';
  readonly startD: number;
  readonly stopD: number;
  d: number;
  lane: number;
  x: number;
  /** Seconds left of a stumble (after a complaint). */
  stumble = 0;
  private stateT: number;
  private attackT = 1.2;
  private laneT = 1;
  private shoveCd = 0;

  constructor(
    readonly def: BossDef,
    private host: RaceHost,
    startD: number,
  ) {
    this.startD = startD;
    this.stopD = startD + this.p('raceLength', 2800);
    const pl = host.player;
    this.lane = pl.lane >= host.laneCount - 2 ? pl.lane - 1 : pl.lane + 1;
    this.lane = Math.min(this.lane, host.laneCount - 2);
    this.x = host.laneX(this.lane);
    this.d = startD + 40;
    this.stateT = this.p('introTime', 2);
    host.say(def.lines.intro, def.name);
  }

  private p(name: string, fallback: number): number {
    return this.def.params[name] ?? fallback;
  }

  /** 0 at the start line, 1 at the tram stop. */
  progressOf(d: number): number {
    return Math.max(0, Math.min(1, (d - this.startD) / (this.stopD - this.startD)));
  }

  get phase(): BossPhase {
    const prog = this.progressOf(this.host.player.d);
    let current = this.def.phases[0];
    for (const ph of this.def.phases) if (prog >= ph.from) current = ph;
    return current;
  }

  update(dt: number): void {
    const h = this.host;
    const pl = h.player;
    this.shoveCd = Math.max(0, this.shoveCd - dt);
    this.x += Math.sign(h.laneX(this.lane) - this.x) * Math.min(Math.abs(h.laneX(this.lane) - this.x), 380 * dt);

    if (this.state === 'intro') {
      this.d = pl.d + 40;
      this.stateT -= dt;
      if (this.stateT <= 0) this.state = 'race';
      return;
    }
    if (this.state !== 'race') return;

    // Her pace: a touch slower than you at full speed, with rubber-banding so it stays close.
    const gap = this.d - pl.d;
    let pace = this.p('pace', 0.91);
    if (gap < -300) pace += this.p('catchUp', 0.1);
    else if (gap > 300) pace -= this.p('slowDown', 0.04);
    if (this.stumble > 0) {
      this.stumble -= dt;
      pace = 0.25;
    }
    this.d += h.baseSpeed * pace * dt;

    this.steer(gap);
    this.checkShove();
    this.attack(dt);

    if (pl.d >= this.stopD) this.finish(true);
    else if (this.d >= this.stopD) this.finish(false);
  }

  /** A complaint makes her stumble if she's anywhere near. */
  onRage(): void {
    if (this.state !== 'race' || Math.abs(this.d - this.host.player.d) > 500) return;
    this.stumble = this.p('stumbleTime', 1.3);
    this.host.emit('stumble');
    this.host.say(this.def.lines.hurt, this.def.name);
  }

  private steer(gap: number): void {
    const h = this.host;
    this.laneT -= 1 / 60;
    if (this.laneT > 0) return;
    this.laneT = h.rng.range(0.9, 1.6);
    const maxLane = h.laneCount - 2; // she doesn't run on the tram tracks
    if (gap > 50 && gap < 320) {
      // Just ahead of you: cut into your lane.
      this.lane += Math.sign(Math.min(h.player.lane, maxLane) - this.lane);
    } else {
      this.lane = Math.max(0, Math.min(maxLane, this.lane + (h.rng.chance(0.5) ? 1 : -1)));
    }
  }

  private checkShove(): void {
    const pl = this.host.player;
    if (this.shoveCd > 0 || this.stumble > 0) return;
    if (Math.abs(this.x - pl.x) < 26 && Math.abs(this.d - pl.d) < 30) {
      this.shoveCd = 1.2;
      this.host.applyEffects({ nerves: this.p('shoveNerves', -8), stun: this.p('shoveStun', 0.5), rage: this.p('shoveRage', 15) });
      this.host.stats.shoves++;
      this.host.emit('shove');
      if (this.host.rng.chance(0.6)) this.host.say(this.def.lines.taunt, this.def.name);
    }
  }

  private attack(dt: number): void {
    const h = this.host;
    this.attackT -= dt;
    if (this.attackT > 0) return;
    const ph = this.phase;
    this.attackT = h.rng.range(ph.attackEvery[0], ph.attackEvery[1]);
    const kind = h.rng.pick(ph.attacks) ?? 'poo';
    const ahead = h.player.d + this.p('attackAhead', 540);
    const lanes = h.laneCount;
    const randLane = () => Math.floor(h.rng.range(0, lanes - 0.001));
    switch (kind) {
      case 'leash': {
        const span = Math.min(ph.leashSpan ?? 3, lanes);
        const from = Math.floor(h.rng.range(0, lanes - span + 0.999));
        h.spawnHazard('leash', from, ahead, span);
        break;
      }
      case 'poo':
        for (let i = 0; i < 3; i++) h.spawnHazard('poo', randLane(), ahead + i * 80);
        break;
      case 'dog':
        h.spawnHazard('runningDog', h.player.lane, ahead + 60);
        break;
    }
    if (h.rng.chance(0.35)) h.say(this.def.lines.attack, this.def.name);
  }

  private finish(won: boolean): void {
    this.state = won ? 'won' : 'lost';
    this.host.say(won ? this.def.lines.lose : this.def.lines.win, this.def.name);
    this.host.endRace(won);
  }
}
