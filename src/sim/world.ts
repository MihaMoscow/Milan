/**
 * The deterministic game simulation: a lane runner.
 *
 * No Phaser, no DOM, no Math.random, no clock: it advances in fixed steps from
 * (level, content, seed, inputs) only. Renderers read its state; they never change it.
 *
 * Coordinates: lanes 0..N-1 from the shopfronts (left) to the road with tram tracks (right);
 *              x = pixels across the screen (0..390);
 *              d = distance run from home in pixels (grows towards the office).
 */
import type { ChunkDef, Effects, HazardDef, LevelDef, SimContent } from '../content/types';
import { Rng } from './rng';
import { SciuraRace, type RaceHost } from './bosses/sciura';

export const DT = 1 / 60;
export const PLAYER_W = 22;
export const PLAYER_H = 30;
/** Ground hazards only touch your feet. */
export const FEET_H = 8;
export const STEP_LENGTH = 26;
/** A narrow street: buildings take the edges of the screen on both sides. */
export const STREET_X0 = 45;
export const STREET_W = 300;
export const JUMP_TIME = 0.6;
export const LANE_SWITCH_TIME = 0.13;
export const RAGE_MAX = 100;
export const BLAST_RANGE = 340;
const ACTIVATE_AHEAD = 900;
const DESPAWN_BEHIND = 300;
const START_OFFSET = 380;

export interface InputFrame {
  left?: boolean;
  right?: boolean;
  jump?: boolean;
  /** Unleash the complaint (only works with a full rage meter). */
  rage?: boolean;
}

export type EntityState = 'idle' | 'telegraph' | 'active' | 'deflected' | 'done';

export interface Entity {
  id: number;
  def: HazardDef;
  /** Leftmost lane it covers. */
  lane: number;
  span: number;
  x: number;
  d: number;
  state: EntityState;
  t: number;
  vx: number;
  vd: number;
  hit: boolean;
  passed: boolean;
}

export type EventType =
  | 'narrate' | 'hit' | 'crash' | 'nearMiss' | 'luck' | 'blocked' | 'stolen' | 'caught' | 'coin'
  | 'jump' | 'lane' | 'umbrella' | 'rageReady' | 'blast' | 'tramIgnores'
  | 'bossStart' | 'shove' | 'stumble' | 'raceWon' | 'raceLost';

export interface GameEvent {
  type: EventType;
  key?: string;
  entity?: number;
  /** i18n key of who is talking (narrator if absent). */
  speaker?: string;
}

export type EndReason = 'arrived' | 'late' | 'shoes' | 'nerves';

export interface Stats {
  poo: number;
  leftFoot: number;
  nearMisses: number;
  crashes: number;
  hits: number;
  splashes: number;
  umbrellas: number;
  rages: number;
  coins: number;
  shoves: number;
  race: number;
}

interface QueuedSpawn {
  at: number;
  def: HazardDef;
  lane: number;
  span: number;
  order: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export class World implements RaceHost {
  readonly rng: Rng;
  readonly hazards: Map<string, HazardDef>;
  readonly laneCount: number;
  readonly laneW: number;
  tick = 0;
  /** Real seconds simulated. */
  time = 0;
  penaltyMinutes = 0;
  player = { lane: 1, x: 0, d: 0, speed: 0, jump: 0, stun: 0, umbrellas: 0 };
  shoes = 100;
  nerves = 100;
  rage = 0;
  coins = 0;
  bonus = 0;
  karma = 0;
  entities: Entity[] = [];
  /** Events produced by the last step only. */
  events: GameEvent[] = [];
  stats: Stats = { poo: 0, leftFoot: 0, nearMisses: 0, crashes: 0, hits: 0, splashes: 0, umbrellas: 0, rages: 0, coins: 0, shoves: 0, race: 0 };
  ended: EndReason | null = null;
  /** After the run: did karma catch up with you (your umbrella got stolen)? */
  karmaStruck: boolean | null = null;
  /** The boss race, while it's on. */
  race: SciuraRace | null = null;
  /** Seconds left of the tram ride after winning the race. */
  riding = 0;
  /** Distances of zebra crossings (decoration placed by chunks). */
  readonly crosswalks: number[] = [];
  /** Every input frame, for replays / ghosts / multiplayer. */
  readonly inputs: InputFrame[] = [];

  private raceDone = false;
  private readonly queue: QueuedSpawn[] = [];
  private qi = 0;
  private nextId = 1;
  private nextIdle = Infinity;
  private trafficNext: number[] = [];

  constructor(
    readonly level: LevelDef,
    readonly content: SimContent,
    readonly seed: number,
    /** Dev/testing only: start the run at this distance (skips earlier spawns). */
    opts: { startAt?: number } = {},
  ) {
    this.hazards = content.hazards;
    this.rng = new Rng(seed);
    this.laneCount = level.lanes.length;
    this.laneW = STREET_W / this.laneCount;
    if (level.boss && !content.bosses.has(level.boss.id)) throw new Error(`Level ${level.id}: unknown boss "${level.boss.id}"`);
    this.player.x = this.laneX(1);
    this.player.speed = level.speed.start;
    this.buildStreet();
    if (opts.startAt) {
      this.player.d = opts.startAt;
      while (this.qi < this.queue.length && this.queue[this.qi].at < opts.startAt + 200) this.qi++;
    }
    this.narrate(level.narration?.start);
    this.scheduleIdle(6);
    this.trafficNext = (level.traffic ?? []).map((tr) => 2 + this.rng.range(tr.every[0], tr.every[1]));
  }

  // ---------- geometry & derived state ----------

  laneX(lane: number): number {
    return STREET_X0 + this.laneW * (lane + 0.5);
  }
  /** Centre x of an entity covering `span` lanes from `lane`. */
  spanX(lane: number, span: number): number {
    return (this.laneX(lane) + this.laneX(lane + span - 1)) / 2;
  }
  get baseSpeed(): number {
    const s = this.level.speed;
    return Math.min(s.max, s.start + s.accel * this.time);
  }
  get clock(): number {
    return this.level.startClock + this.time / this.level.secondsPerMinute + this.penaltyMinutes;
  }
  /** 1 = all the time in the world, 0 = late. */
  get timeLeft(): number {
    const { startClock, deadlineClock } = this.level;
    return clamp((deadlineClock - this.clock) / (deadlineClock - startClock), 0, 1);
  }
  get progress(): number {
    return clamp(this.player.d / this.level.length, 0, 1);
  }
  get score(): number {
    return Math.floor(this.player.d / 10) + this.coins * 10 + this.bonus;
  }
  get airborne(): boolean {
    return this.player.jump > 0;
  }
  get cameraD(): number {
    return this.player.d;
  }
  /** Which foot is down right now. Poo + left foot = luck. */
  get foot(): 'left' | 'right' {
    return Math.floor(this.player.d / STEP_LENGTH) % 2 === 1 ? 'left' : 'right';
  }
  /** Where the boss race ends (the tram stop), if this level has one. */
  get raceStopD(): number | null {
    const lb = this.level.boss;
    return lb ? lb.at + (this.content.bosses.get(lb.id)!.params.raceLength ?? 2800) : null;
  }

  // ---------- main step ----------

  step(input: InputFrame): void {
    if (this.ended) return;
    this.inputs.push({ ...input });
    this.events = [];
    this.tick++;
    this.time += DT;

    if (this.riding > 0) {
      this.riding -= DT;
      this.player.d += 520 * DT;
      if (this.riding <= 0) this.player.d = this.level.length;
      this.checkEnd();
      return;
    }

    this.updateTimers();
    this.handleActions(input);
    this.movePlayer();
    this.updateRace();
    this.updateIdle();
    this.updateTraffic();
    this.activateSpawns();
    for (const e of this.entities) this.updateEntity(e);
    this.entities = this.entities.filter((e) => e.d > this.player.d - DESPAWN_BEHIND && e.d < this.player.d + 2000 && e.x > -150 && e.x < 540);
    this.checkEnd();
  }

  // ---------- street building ----------

  private buildStreet(): void {
    const lv = this.level;
    const { rowSpacing: rs, gapRows } = lv.chunks;
    const all = [...this.content.chunks.values()];
    const pool = lv.chunks.pool === 'all' ? all.filter((c) => c.difficulty > 0) : lv.chunks.pool.map((id) => this.chunk(id));
    const lb = lv.boss;
    const skipFrom = lb ? lb.at - 150 : Infinity;
    const skipTo = this.raceStopD !== null ? this.raceStopD + 250 : -Infinity;
    const ref = lb ? lb.at : lv.length;
    const end = lv.length - 250;
    let order = 0;
    let d = START_OFFSET;

    const place = (c: ChunkDef) => {
      const n = c.rows.length;
      c.rows.forEach((raw, r) => {
        const rowD = d + (n - 1 - r) * rs;
        const cross = raw.startsWith('=');
        const row = cross ? raw.slice(1) : raw;
        if (cross) this.crosswalks.push(rowD);
        for (let lane = 0; lane < row.length && lane < this.laneCount; lane++) {
          const cell = this.content.legend[row[lane]];
          if (!cell) continue;
          const def = this.hazards.get(cell.hazard);
          if (!def) throw new Error(`Chunk ${c.id}: unknown hazard "${cell.hazard}"`);
          this.queue.push({ at: rowD, def, lane, span: cell.span ?? 1, order: order++ });
        }
      });
      d += n * rs;
      // Empty rows between chunks get fillers: parked cars everywhere, coins on the tram tracks.
      const gaps = Math.round(this.rng.range(gapRows[0], gapRows[1]));
      for (let g = 0; g < gaps; g++) {
        const gd = d + g * rs + rs / 2;
        let solidPlaced = false;
        for (const f of lv.chunks.fillers ?? []) {
          if (f.lane >= this.laneCount || !this.rng.chance(f.chance) || (f.solid && solidPlaced)) continue;
          const def = this.hazards.get(f.hazard);
          if (!def) throw new Error(`Level ${lv.id}: unknown filler hazard "${f.hazard}"`);
          if (f.solid) solidPlaced = true;
          this.queue.push({ at: gd, def, lane: f.lane, span: 1, order: order++ });
        }
      }
      d += gaps * rs;
    };

    for (const id of lv.chunks.start ?? []) place(this.chunk(id));
    while (d < end) {
      const cap = Math.min(3, 1 + Math.floor((3 * d) / ref));
      const candidates = pool.filter((c) => c.difficulty <= cap);
      const c = this.pickWeighted(candidates.length ? candidates : pool);
      const len = c.rows.length * rs;
      if (d + len > skipFrom && d < skipTo) {
        d = skipTo;
        continue;
      }
      if (d + len > end) break;
      place(c);
    }
    this.queue.sort((a, b) => a.at - b.at || a.order - b.order);
  }

  private chunk(id: string): ChunkDef {
    const c = this.content.chunks.get(id);
    if (!c) throw new Error(`Level ${this.level.id}: unknown chunk "${id}"`);
    return c;
  }

  private pickWeighted(items: ChunkDef[]): ChunkDef {
    const total = items.reduce((s, c) => s + (c.weight ?? 1), 0);
    let r = this.rng.range(0, total);
    for (const c of items) {
      r -= c.weight ?? 1;
      if (r <= 0) return c;
    }
    return items[items.length - 1];
  }

  private activateSpawns(): void {
    while (this.qi < this.queue.length && this.queue[this.qi].at <= this.player.d + ACTIVATE_AHEAD) {
      const q = this.queue[this.qi++];
      this.addEntity(q.def, q.lane, q.at, q.span);
    }
  }

  private addEntity(def: HazardDef, lane: number, d: number, span = 1): Entity {
    const e: Entity = {
      id: this.nextId++, def, lane, span, x: this.spanX(lane, span), d,
      state: 'idle', t: 0, vx: 0, vd: 0, hit: false, passed: false,
    };
    this.entities.push(e);
    return e;
  }

  /** Adds a hazard mid-run (the Sciura's dogs and leashes). */
  spawnHazard(id: string, lane: number, d: number, span = 1): void {
    const def = this.hazards.get(id);
    if (def) this.addEntity(def, clamp(lane, 0, this.laneCount - span), d, span);
  }

  // ---------- player ----------

  private updateTimers(): void {
    const p = this.player;
    if (this.level.ragePerSecond) this.applyEffects({ rage: this.level.ragePerSecond * DT });
    p.jump = Math.max(0, p.jump - DT);
    p.stun = Math.max(0, p.stun - DT);
  }

  private handleActions(input: InputFrame): void {
    const p = this.player;
    if (input.left && p.lane > 0) {
      p.lane--;
      this.emit('lane');
    }
    if (input.right && p.lane < this.laneCount - 1) {
      p.lane++;
      this.emit('lane');
    }
    if (input.jump && p.jump <= 0 && p.stun <= 0) {
      p.jump = JUMP_TIME;
      this.emit('jump');
    }
    if (input.rage && this.rage >= RAGE_MAX) this.blast();
  }

  private movePlayer(): void {
    const p = this.player;
    const target = this.baseSpeed;
    p.speed = p.stun > 0 ? 0 : Math.min(target, p.speed + target * 1.5 * DT);
    const tx = this.laneX(p.lane);
    const step = (this.laneW / LANE_SWITCH_TIME) * DT;
    p.x = Math.abs(tx - p.x) <= step ? tx : p.x + Math.sign(tx - p.x) * step;
    p.d += p.speed * DT;
  }

  /** "MA VA' A LAVORARE!": clears the street ahead. The tram does not care. */
  private blast(): void {
    const p = this.player;
    this.rage = 0;
    this.stats.rages++;
    this.emit('blast');
    let tramIgnored = false;
    for (const e of this.entities) {
      if (e.state === 'done' || e.state === 'deflected') continue;
      if (e.d < p.d - 30 || e.d > p.d + BLAST_RANGE) {
        if (!(e.def.behaviour === 'charger' && e.state === 'telegraph')) continue;
      }
      if (e.def.params?.unblastable) {
        tramIgnored = true;
        continue;
      }
      switch (e.def.behaviour) {
        case 'block':
          e.state = 'deflected';
          e.vd = 560;
          break;
        case 'mover':
          e.state = 'deflected';
          e.vx = (e.x >= p.x ? 1 : -1) * 300;
          e.vd = (e.def.params?.speed ?? 0) + 200;
          break;
        case 'charger':
          e.state = 'deflected';
          e.vx = (e.x >= p.x ? 1 : -1) * 420;
          e.vd = -80;
          break;
        case 'mine':
        case 'splash':
          e.state = 'done';
          e.hit = true;
          break;
        default:
          break;
      }
    }
    if (tramIgnored) this.emit('tramIgnores');
    this.race?.onRage();
  }

  // ---------- entities ----------

  /** Is a solid thing (car, table, person) in `lane` near distance d? */
  private occupied(lane: number, d: number, range: number): boolean {
    return this.entities.some((e) => e.state !== 'done' && e.state !== 'deflected' && e.lane <= lane && lane < e.lane + e.span &&
      Math.abs(e.d - d) < range && (e.def.behaviour === 'block' || e.def.behaviour === 'mover' || e.def.behaviour === 'charger'));
  }

  /** Oncoming cars, riders, people on phones and aznaram keep turning up on their own timers. */
  private updateTraffic(): void {
    const traffic = this.level.traffic;
    if (!traffic || this.race || this.player.d < 500) return;
    const endD = this.level.length - 400;
    const stop = this.raceStopD;
    traffic.forEach((tr, i) => {
      if (this.time < this.trafficNext[i]) return;
      this.trafficNext[i] = this.time + this.rng.range(tr.every[0], tr.every[1]);
      const def = this.hazards.get(tr.hazard);
      if (!def) return;
      const lane = tr.lanes[Math.floor(this.rng.range(0, tr.lanes.length - 0.001))];
      if (def.behaviour === 'charger') {
        if (this.entities.some((e) => e.def.behaviour === 'charger' && (e.state === 'telegraph' || e.state === 'active'))) return;
        const d = this.player.d + (def.params?.triggerAhead ?? 600) + 1;
        if (d < endD && !(stop !== null && d > this.level.boss!.at - 300 && d < stop)) this.addEntity(def, lane, d);
        return;
      }
      const d = this.player.d + (tr.ahead ?? 700);
      if (d > endD || (stop !== null && d > this.level.boss!.at - 300 && d < stop + 300)) return;
      if (this.occupied(lane, d, 140)) return;
      if (this.entities.some((e) => e.def.behaviour === 'charger' && e.lane === lane && (e.state === 'telegraph' || e.state === 'active'))) return;
      // Never wall off the sidewalk: leave at least one path lane free around it.
      const path = this.content.pathLanes;
      if (path.includes(lane) && path.filter((l) => l !== lane && this.occupied(l, d, 170)).length >= path.length - 1) return;
      this.addEntity(def, lane, d);
    });
  }

  private overlaps(e: Entity, w?: number, h = e.def.size.h, cx = e.x, cd = e.d): boolean {
    const p = this.player;
    const ew = w ?? (e.span > 1 ? e.span * this.laneW - 12 : e.def.size.w);
    const ph = e.def.damageType === 'ground' ? FEET_H : PLAYER_H;
    return Math.abs(cx - p.x) < (ew + PLAYER_W) / 2 - 4 && Math.abs(cd - p.d) < (h + ph) / 2;
  }

  private updateEntity(e: Entity): void {
    if (e.state === 'done') return;
    const p = this.player;
    const prm = e.def.params ?? {};

    switch (e.def.behaviour) {
      case 'coin':
        if (this.overlaps(e, e.def.size.w + 8, e.def.size.h + 10)) {
          e.state = 'done';
          this.coins++;
          this.stats.coins++;
          this.emit('coin', e.id);
        }
        break;

      case 'mine':
        if (!e.hit && !this.airborne && this.overlaps(e)) {
          e.hit = true;
          this.applyEffects(e.def.effects);
          if (prm.luck) {
            this.stats.poo++;
            if (this.foot === 'left') {
              this.stats.leftFoot++;
              this.bonus += 200;
              this.nerves = clamp(this.nerves + 5, 0, 100);
              this.emit('luck', e.id);
            } else {
              this.emit('hit', e.id);
            }
          } else {
            this.stats.hits++;
            this.emit('hit', e.id);
          }
          if (this.rng.chance(0.5)) this.narrate(e.def.lines?.onHit);
        }
        break;

      case 'block':
        if (e.state === 'deflected') {
          e.d += e.vd * DT;
        } else if (!e.hit && this.overlaps(e)) {
          e.hit = true;
          this.stats.crashes++;
          this.applyEffects(e.def.effects);
          this.emit('crash', e.id);
          if (this.rng.chance(0.4)) this.narrate(e.def.lines?.onHit);
        }
        break;

      case 'mover':
        if (e.state === 'deflected') {
          e.x += e.vx * DT;
          e.d += e.vd * DT;
        } else {
          e.d += (prm.speed ?? 0) * DT;
          if (!e.hit && this.overlaps(e)) {
            e.hit = true;
            if (prm.car) this.stats.crashes++;
            else this.stats.hits++;
            this.applyEffects(e.def.effects);
            this.emit(prm.car ? 'crash' : 'hit', e.id);
            if (this.rng.chance(0.5)) this.narrate(e.def.lines?.onHit);
          }
        }
        break;

      case 'charger': {
        const ahead = prm.triggerAhead ?? 600;
        if (e.state === 'idle' && e.d - p.d <= ahead) {
          e.state = 'telegraph';
          e.t = prm.telegraph ?? 1.1;
          this.narrate(e.def.lines?.onSpawn);
        }
        if (e.state === 'telegraph') {
          e.d = p.d + ahead;
          e.t -= DT;
          if (e.t <= 0) {
            e.state = 'active';
            e.vd = -(prm.speed ?? 260);
          }
        } else if (e.state === 'active') {
          e.d += e.vd * DT;
          const dodged = e.def.damageType === 'ground' && this.airborne;
          if (!e.hit && !dodged && this.overlaps(e)) {
            e.hit = true;
            this.stats.hits++;
            this.applyEffects(e.def.effects);
            this.emit('hit', e.id);
          }
          if (!e.passed && e.d < p.d) {
            e.passed = true;
            if (!e.hit && Math.abs(e.x - p.x) < this.laneW * 1.3) {
              this.stats.nearMisses++;
              this.bonus += 50;
              this.applyEffects({ rage: 10 });
              this.emit('nearMiss', e.id);
            }
          }
        } else if (e.state === 'deflected') {
          e.x += e.vx * DT;
          e.d += e.vd * DT;
        }
        break;
      }

      case 'splash': {
        const zoneLanes = prm.zoneLanes ?? 1;
        const zoneH = prm.zoneH ?? 80;
        const telegraph = prm.telegraph ?? 0.8;
        const ahead = e.d - p.d;
        if (e.state === 'idle' && ahead <= p.speed * telegraph + zoneH * 0.3 && ahead > -zoneH / 2) {
          e.state = 'telegraph';
          e.t = telegraph;
          if (this.rng.chance(0.6)) this.narrate(e.def.lines?.onSpawn);
        } else if (e.state === 'telegraph') {
          e.t -= DT;
          if (e.t <= 0) {
            e.state = 'active';
            e.t = prm.duration ?? 0.6;
          }
        } else if (e.state === 'active') {
          e.t -= DT;
          const zw = zoneLanes * this.laneW;
          if (!e.hit && this.overlaps(e, zw - 8, zoneH, this.spanX(e.lane, zoneLanes), e.d)) {
            e.hit = true;
            if (e.def.damageType === 'water' && p.umbrellas > 0) {
              p.umbrellas--;
              this.bonus += 100;
              this.emit('umbrella', e.id);
              this.emit('blocked', e.id);
            } else {
              this.stats.splashes++;
              this.applyEffects(e.def.effects);
              this.emit('hit', e.id);
            }
          }
          if (e.t <= 0) e.state = 'done';
        }
        break;
      }

      case 'stand':
        if (e.state === 'idle' && this.overlaps(e)) {
          e.state = 'done';
          if (this.rng.chance(prm.noticeChance ?? 0.3)) {
            this.applyEffects(e.def.effects);
            this.emit('caught', e.id);
            this.narrate(e.def.lines?.onCaught);
          } else {
            p.umbrellas++;
            this.karma++;
            this.stats.umbrellas++;
            this.emit('stolen', e.id);
            this.narrate(e.def.lines?.onSteal);
          }
        }
        break;
    }
  }

  applyEffects(fx: Effects): void {
    this.shoes = clamp(this.shoes + (fx.shoes ?? 0), 0, 100);
    this.nerves = clamp(this.nerves + (fx.nerves ?? 0), 0, 100);
    this.penaltyMinutes += fx.time ?? 0;
    this.player.stun = Math.max(this.player.stun, fx.stun ?? 0);
    if (fx.rage) {
      const before = this.rage;
      this.rage = Math.min(RAGE_MAX, this.rage + fx.rage);
      if (before < RAGE_MAX && this.rage >= RAGE_MAX) this.emit('rageReady');
    }
  }

  // ---------- boss race ----------

  private updateRace(): void {
    const lb = this.level.boss;
    if (!this.race && !this.raceDone && lb && this.player.d >= lb.at) {
      this.narrate(this.level.narration?.bossStart);
      this.race = new SciuraRace(this.content.bosses.get(lb.id)!, this, this.player.d);
      this.emit('bossStart');
    }
    this.race?.update(DT);
  }

  /** Called by the race when someone reaches the tram stop. */
  endRace(won: boolean): void {
    const race = this.race!;
    this.raceDone = true;
    if (won) {
      this.stats.race = 1;
      this.bonus += 500;
      this.riding = race.def.params.rideTime ?? 2.6;
      this.narrate(this.level.narration?.bossWon);
      this.emit('raceWon');
    } else {
      this.penaltyMinutes += race.def.params.lostPenalty ?? 4;
      this.narrate(this.level.narration?.bossLost);
      this.emit('raceLost');
      this.race = null;
    }
  }

  // ---------- narration ----------

  private scheduleIdle(extra = 0): void {
    const n = this.level.narration;
    if (!n?.idle?.length) return;
    const [lo, hi] = n.idleEvery ?? [12, 20];
    this.nextIdle = this.time + extra + this.rng.range(lo, hi);
  }

  private updateIdle(): void {
    if (this.time < this.nextIdle || this.race) return;
    this.narrate(this.level.narration?.idle);
    this.scheduleIdle();
  }

  say(keys: string[] | undefined, speaker?: string): void {
    const key = keys && this.rng.pick(keys);
    if (key) this.events.push({ type: 'narrate', key, speaker });
  }

  private narrate(keys?: string[]): void {
    this.say(keys);
  }

  emit(type: EventType, entity?: number): void {
    this.events.push({ type, entity });
  }

  // ---------- end ----------

  private checkEnd(): void {
    let reason: EndReason | null = null;
    if (this.player.d >= this.level.length) reason = 'arrived';
    else if (this.clock >= this.level.deadlineClock) reason = 'late';
    else if (this.shoes <= 0) reason = 'shoes';
    else if (this.nerves <= 0) reason = 'nerves';
    if (!reason) return;
    this.ended = reason;
    if (reason === 'arrived') this.bonus += 1000 + Math.round((this.level.deadlineClock - this.clock) * 100);
    this.karmaStruck = this.karma > 0 ? this.rng.chance(Math.min(0.9, 0.35 * this.karma)) : null;
  }

  /** Compact fingerprint of the state — equal hashes mean identical runs. */
  hash(): string {
    const p = this.player;
    const r = (n: number) => n.toFixed(3);
    return [
      this.tick, p.lane, r(p.x), r(p.d), r(this.shoes), r(this.nerves), r(this.rage), this.coins, this.bonus, this.karma,
      p.umbrellas, this.entities.length, this.ended ?? '-', this.rng.state, Object.values(this.stats).join('.'),
      this.race ? `${this.race.state}:${r(this.race.d)}:${this.race.lane}` : this.raceDone ? 'done' : 'none',
    ].join('|');
  }
}
