/**
 * The deterministic game simulation. No Phaser, no DOM, no Math.random, no clock:
 * it advances in fixed steps from (level, hazards, seed, inputs) only.
 * Renderers read its state; they never change it.
 *
 * Coordinates: x = pixels across the street (0..390, left = building wall).
 *              d = distance walked from home in pixels (grows towards the office).
 */
import type { Effects, HazardDef, LevelDef, SimContent } from '../content/types';
import { Rng } from './rng';
import { SciuraBoss, type BossHost } from './bosses/sciura';

export const DT = 1 / 60;
export const PLAYER_W = 22;
export const PLAYER_H = 30;
export const STEP_LENGTH = 26;
/** Ground hazards only touch your feet. */
export const FEET_H = 8;
const ACTIVATE_AHEAD = 700;
const DESPAWN_BEHIND = 400;
export const HOP_TIME = 0.6;
export const HOP_COOLDOWN = 0.9;
const STARE_TIME = 2;
export const STARE_COOLDOWN = 6;
const STARE_RANGE = 560;
const COMPLAIN_COST = 10;
export const COMPLAIN_COOLDOWN = 3;
export const COMPLAIN_RADIUS = 120;
const SHIELD_TIME = 3;
const HURRY_NERVE_DRAIN = 2;

export interface InputFrame {
  /** -1 (left) .. 1 (right) */
  mx: number;
  /** -1 (slow down) .. 1 (hurry) */
  my: number;
  hop?: boolean;
  stare?: boolean;
  complain?: boolean;
  /** Contextual: steals from a nearby umbrella stand, otherwise opens an umbrella. */
  umbrella?: boolean;
}

export type EntityState = 'idle' | 'telegraph' | 'active' | 'deflected' | 'done';

export interface Entity {
  id: number;
  def: HazardDef;
  x: number;
  d: number;
  state: EntityState;
  /** Countdown for the current state. */
  t: number;
  /** Seconds left frozen by a stare. */
  frozen: number;
  vx: number;
  vd: number;
  hit: boolean;
  passed: boolean;
  laneFrom: number;
  laneTo: number;
}

export type EventType =
  | 'narrate' | 'hit' | 'nearMiss' | 'luck' | 'blocked' | 'stolen' | 'caught'
  | 'frozen' | 'noTarget' | 'complain' | 'hop' | 'umbrella'
  | 'trip' | 'bossStart' | 'bossChat' | 'bossHit' | 'bossDown' | 'bossGone';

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
  hits: number;
  splashes: number;
  umbrellas: number;
  complaints: number;
  stares: number;
  trips: number;
  boss: number;
}

interface QueuedSpawn {
  at: number;
  def: HazardDef;
  x: number;
  laneFrom: number;
  laneTo: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export class World implements BossHost {
  readonly rng: Rng;
  tick = 0;
  /** Real seconds simulated. */
  time = 0;
  penaltyMinutes = 0;
  player = { x: 0, d: 0, speed: 0, hop: 0, hopCd: 0, stun: 0, skid: 0, shield: 0, umbrellas: 0 };
  shoes = 100;
  nerves = 100;
  bonus = 0;
  karma = 0;
  cooldowns = { stare: 0, complain: 0 };
  entities: Entity[] = [];
  /** Events produced by the last step only. */
  events: GameEvent[] = [];
  stats: Stats = { poo: 0, leftFoot: 0, nearMisses: 0, hits: 0, splashes: 0, umbrellas: 0, complaints: 0, stares: 0, trips: 0, boss: 0 };
  /** The active boss, while the fight (including intro/outro) is on. */
  boss: SciuraBoss | null = null;
  private bossDone = false;
  private nextIdle = Infinity;
  ended: EndReason | null = null;
  /** After the run: did karma catch up with you (your umbrella got stolen)? */
  karmaStruck: boolean | null = null;
  /** Every input frame, for replays / ghosts / multiplayer. */
  readonly inputs: InputFrame[] = [];

  private readonly queue: QueuedSpawn[] = [];
  private qi = 0;
  private nextId = 1;
  readonly walkMin: number;
  readonly walkMax: number;

  readonly hazards: Map<string, HazardDef>;

  constructor(
    readonly level: LevelDef,
    readonly content: SimContent,
    readonly seed: number,
    /** Dev/testing only: start the walk at this distance (skips earlier spawns). */
    opts: { startAt?: number } = {},
  ) {
    this.hazards = content.hazards;
    this.rng = new Rng(seed);
    if (level.boss && !content.bosses.has(level.boss.id)) throw new Error(`Level ${level.id}: unknown boss "${level.boss.id}"`);
    const walk = level.lanes.filter((l) => l.walkable);
    this.walkMin = Math.min(...walk.map((l) => l.from));
    this.walkMax = Math.max(...walk.map((l) => l.to));
    const sidewalk = level.lanes.find((l) => l.id === 'sidewalk') ?? walk[0];
    this.player.x = (sidewalk.from + sidewalk.to) / 2;
    this.player.speed = level.speeds.base;
    this.buildQueue();
    if (opts.startAt) {
      this.player.d = opts.startAt;
      while (this.qi < this.queue.length && this.queue[this.qi].at < opts.startAt) this.qi++;
    }
    this.narrate(level.narration?.start);
    this.scheduleIdle(6);
  }

  // ---------- derived state ----------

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
    return Math.floor(this.player.d / 10) + this.bonus;
  }
  /** The distance the camera centres on: the player, or the boss arena while fighting. */
  get cameraD(): number {
    return this.boss ? this.boss.arenaD : this.player.d;
  }
  get airborne(): boolean {
    return this.player.hop > 0;
  }
  /** Which foot is down right now. Poo + left foot = luck. */
  get foot(): 'left' | 'right' {
    return Math.floor(this.player.d / STEP_LENGTH) % 2 === 1 ? 'left' : 'right';
  }
  /** An umbrella stand within reach, if any — the UI turns the umbrella button into STEAL. */
  get stealable(): Entity | undefined {
    return this.entities.find(
      (e) =>
        e.def.behaviour === 'stand' &&
        e.state === 'idle' &&
        Math.abs(e.x - this.player.x) < (e.def.params?.reach ?? 34) + PLAYER_W / 2 &&
        Math.abs(e.d - this.player.d) < (e.def.params?.reach ?? 34) + PLAYER_H / 2,
    );
  }

  // ---------- main step ----------

  step(input: InputFrame): void {
    if (this.ended) return;
    this.inputs.push({ ...input });
    this.events = [];
    this.tick++;
    this.time += DT;

    this.updateTimers();
    this.handleActions(input);
    this.movePlayer(input);
    this.updateBoss();
    this.updateIdle();
    this.activateSpawns();
    for (const e of this.entities) this.updateEntity(e);
    this.entities = this.entities.filter((e) => e.d > this.player.d - DESPAWN_BEHIND && e.x > -100 && e.x < 500);
    this.checkEnd();
  }

  // ---------- internals ----------

  private buildQueue(): void {
    const lv = this.level;
    const laneOf = (id?: string) => lv.lanes.find((l) => l.id === id);
    const items: (QueuedSpawn & { order: number })[] = [];
    let order = 0;
    const add = (at: number, hazardId: string, x: number | undefined, laneId: string | undefined) => {
      const def = this.hazards.get(hazardId);
      if (!def) throw new Error(`Level ${lv.id}: unknown hazard "${hazardId}"`);
      const lane = laneOf(laneId);
      const from = lane ? lane.from : 0;
      const to = lane ? lane.to : 390;
      const half = def.size.w / 2;
      const px = x ?? this.rng.range(from + half, Math.max(from + half, to - half));
      items.push({ at, def, x: px, laneFrom: from, laneTo: to, order: order++ });
    };
    for (const s of lv.spawns) add(s.at, s.hazard, s.x, s.lane);
    for (const r of lv.random ?? []) {
      const end = r.to ?? lv.length;
      let d = (r.from ?? 0) + this.rng.range(r.every[0], r.every[1]);
      while (d <= end) {
        add(d, r.hazard, undefined, r.lane);
        d += this.rng.range(r.every[0], r.every[1]);
      }
    }
    items.sort((a, b) => a.at - b.at || a.order - b.order);
    this.queue.push(...items);
  }

  private activateSpawns(): void {
    while (this.qi < this.queue.length && this.queue[this.qi].at <= this.player.d + ACTIVATE_AHEAD) {
      const q = this.queue[this.qi++];
      this.entities.push({
        id: this.nextId++, def: q.def, x: q.x, d: q.at, state: 'idle', t: 0, frozen: 0,
        vx: 0, vd: 0, hit: false, passed: false, laneFrom: q.laneFrom, laneTo: q.laneTo,
      });
    }
  }

  private updateTimers(): void {
    const p = this.player;
    p.hop = Math.max(0, p.hop - DT);
    p.hopCd = Math.max(0, p.hopCd - DT);
    p.stun = Math.max(0, p.stun - DT);
    p.shield = Math.max(0, p.shield - DT);
    this.cooldowns.stare = Math.max(0, this.cooldowns.stare - DT);
    this.cooldowns.complain = Math.max(0, this.cooldowns.complain - DT);
  }

  private handleActions(input: InputFrame): void {
    const p = this.player;

    if (input.hop && p.hop <= 0 && p.hopCd <= 0 && p.stun <= 0) {
      p.hop = HOP_TIME;
      p.hopCd = HOP_COOLDOWN;
      this.emit('hop');
    }

    if (input.stare && this.cooldowns.stare <= 0 && this.boss) {
      if (this.boss.onStare()) {
        this.cooldowns.stare = STARE_COOLDOWN;
        this.stats.stares++;
      }
    } else if (input.stare && this.cooldowns.stare <= 0) {
      const target = this.entities
        .filter(
          (e) =>
            (e.def.behaviour === 'charger' || e.def.behaviour === 'splash') &&
            (e.state === 'telegraph' || e.state === 'active') &&
            e.d >= p.d - 20 && e.d - p.d <= STARE_RANGE,
        )
        .sort((a, b) => a.d - b.d)[0];
      if (target) {
        target.frozen = STARE_TIME;
        this.cooldowns.stare = STARE_COOLDOWN;
        this.stats.stares++;
        this.emit('frozen', target.id);
      } else {
        this.emit('noTarget');
      }
    }

    if (input.complain && this.cooldowns.complain <= 0) {
      this.nerves = clamp(this.nerves - COMPLAIN_COST, 0, 100);
      this.cooldowns.complain = COMPLAIN_COOLDOWN;
      this.stats.complaints++;
      this.emit('complain');
      for (const e of this.entities) {
        if (Math.hypot(e.x - p.x, e.d - p.d) > COMPLAIN_RADIUS) continue;
        if (e.def.behaviour === 'charger' && (e.state === 'telegraph' || e.state === 'active')) {
          e.state = 'deflected';
          e.vx = (e.x >= p.x ? 1 : -1) * 420;
          e.vd = -120;
          this.emit('blocked', e.id);
        } else if (e.def.behaviour === 'splash' && e.state === 'telegraph') {
          e.state = 'done';
          this.emit('blocked', e.id);
        }
      }
      this.boss?.onComplain();
    }

    if (input.umbrella) {
      const stand = this.stealable;
      if (stand) {
        this.steal(stand);
      } else if (p.umbrellas > 0 && p.shield <= 0) {
        p.umbrellas--;
        p.shield = SHIELD_TIME;
        this.emit('umbrella');
      }
    }
  }

  private steal(stand: Entity): void {
    stand.state = 'done';
    if (this.rng.chance(stand.def.params?.noticeChance ?? 0.3)) {
      this.applyEffects(stand.def.effects);
      this.emit('caught', stand.id);
      this.narrate(stand.def.lines?.onCaught);
    } else {
      this.player.umbrellas++;
      this.karma++;
      this.stats.umbrellas++;
      this.emit('stolen', stand.id);
      this.narrate(stand.def.lines?.onSteal);
    }
  }

  private movePlayer(input: InputFrame): void {
    const p = this.player;
    const { base, hurry, slow, strafe } = this.level.speeds;
    const mx = clamp(input.mx, -1, 1);
    const my = clamp(input.my, -1, 1);
    if (this.boss) {
      p.speed = 0;
      if (p.stun <= 0) {
        p.x += mx * strafe * DT;
        p.d += my * strafe * 0.8 * DT;
      }
      p.d = clamp(p.d, this.boss.dMin, this.boss.dMax);
    } else if (p.stun > 0) {
      p.speed = 0;
    } else {
      p.speed = my >= 0 ? base + (hurry - base) * my : base + (base - slow) * my;
      p.x += mx * strafe * DT;
      if (my > 0.3) this.nerves = clamp(this.nerves - HURRY_NERVE_DRAIN * my * DT, 0, 100);
    }
    p.x += p.skid * DT;
    p.skid *= 0.9;
    if (Math.abs(p.skid) < 1) p.skid = 0;
    p.x = clamp(p.x, this.walkMin + PLAYER_W / 2, this.walkMax - PLAYER_W / 2);
    p.d += p.speed * DT;
  }

  private overlaps(e: Entity, w = e.def.size.w, h = e.def.size.h, cx = e.x, cd = e.d): boolean {
    const p = this.player;
    const ph = e.def.damageType === 'ground' ? FEET_H : PLAYER_H;
    return Math.abs(cx - p.x) < (w + PLAYER_W) / 2 && Math.abs(cd - p.d) < (h + ph) / 2;
  }

  private updateEntity(e: Entity): void {
    if (e.state === 'done') return;
    const p = this.player;
    const prm = e.def.params ?? {};

    if (e.frozen > 0) {
      e.frozen = Math.max(0, e.frozen - DT);
      if (e.def.behaviour === 'charger' && e.state === 'telegraph') e.d = p.d + (prm.triggerAhead ?? 500);
      return;
    }

    switch (e.def.behaviour) {
      case 'mine': {
        if (!e.hit && !this.airborne && this.overlaps(e)) {
          e.hit = true;
          e.state = 'done';
          this.stats.poo++;
          this.applyEffects(e.def.effects);
          const skid = e.def.effects.skid ?? 0;
          if (skid) p.skid = (this.rng.chance(0.5) ? 1 : -1) * skid * 260;
          if (this.foot === 'left') {
            this.stats.leftFoot++;
            this.bonus += 200;
            this.nerves = clamp(this.nerves + 5, 0, 100);
            this.emit('luck', e.id);
          } else {
            this.emit('hit', e.id);
          }
          if (this.rng.chance(0.5)) this.narrate(e.def.lines?.onHit);
        }
        break;
      }

      case 'charger': {
        const ahead = prm.triggerAhead ?? 500;
        if (e.state === 'idle' && e.d - p.d <= ahead) {
          e.state = 'telegraph';
          e.t = prm.telegraph ?? 1.2;
          const half = e.def.size.w / 2;
          e.x = clamp(p.x, e.laneFrom + half, e.laneTo - half);
          this.narrate(e.def.lines?.onSpawn);
        }
        if (e.state === 'telegraph') {
          e.d = p.d + ahead;
          e.t -= DT;
          if (e.t <= 0) {
            e.state = 'active';
            e.vd = -(prm.speed ?? 300);
          }
        } else if (e.state === 'active') {
          e.d += e.vd * DT;
          if (!e.hit && this.overlaps(e)) {
            e.hit = true;
            this.stats.hits++;
            this.applyEffects(e.def.effects);
            this.emit('hit', e.id);
          }
          if (!e.passed && e.d < p.d) {
            e.passed = true;
            const near = (e.def.size.w + PLAYER_W) / 2 + (prm.nearMiss ?? 24);
            if (!e.hit && Math.abs(e.x - p.x) < near) {
              this.stats.nearMisses++;
              this.bonus += 50;
              this.nerves = clamp(this.nerves - 3, 0, 100);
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
        const zoneW = prm.zoneW ?? 90;
        const zoneH = prm.zoneH ?? 60;
        if (e.state === 'idle' && e.d - p.d <= (prm.triggerAhead ?? 160) && e.d - p.d > -zoneH / 2) {
          e.state = 'telegraph';
          e.t = prm.telegraph ?? 0.9;
          if (this.rng.chance(0.6)) this.narrate(e.def.lines?.onSpawn);
        } else if (e.state === 'telegraph') {
          e.t -= DT;
          if (e.t <= 0) {
            e.state = 'active';
            e.t = prm.duration ?? 0.7;
          }
        } else if (e.state === 'active') {
          e.t -= DT;
          if (!e.hit && this.overlaps(e, zoneW, zoneH, e.x + zoneW / 2, e.d)) {
            e.hit = true;
            if (e.def.damageType === 'water' && p.shield > 0) {
              this.bonus += 100;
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
        break;
    }
  }

  private updateBoss(): void {
    const lb = this.level.boss;
    if (!this.boss && !this.bossDone && lb && this.player.d >= lb.at) {
      this.narrate(this.level.narration?.bossStart);
      this.boss = new SciuraBoss(this.content.bosses.get(lb.id)!, this, this.player.d);
      this.emit('bossStart');
    }
    if (!this.boss) return;
    this.boss.update(DT);
    if (this.boss.state === 'gone') {
      this.boss = null;
      this.bossDone = true;
      this.narrate(this.level.narration?.bossEnd);
      this.scheduleIdle(4);
    }
  }

  private scheduleIdle(extra = 0): void {
    const n = this.level.narration;
    if (!n?.idle?.length) return;
    const [lo, hi] = n.idleEvery ?? [12, 20];
    this.nextIdle = this.time + extra + this.rng.range(lo, hi);
  }

  private updateIdle(): void {
    if (this.time < this.nextIdle || this.boss) return;
    this.narrate(this.level.narration?.idle);
    this.scheduleIdle();
  }

  /** Adds a hazard mid-run (e.g. a boss's dog leaving a present). */
  spawnHazard(id: string, x: number, d: number): void {
    const def = this.hazards.get(id);
    if (!def) return;
    this.entities.push({
      id: this.nextId++, def, x, d, state: 'idle', t: 0, frozen: 0, vx: 0, vd: 0,
      hit: false, passed: false, laneFrom: this.walkMin, laneTo: this.walkMax,
    });
  }

  say(keys: string[] | undefined, speaker?: string): void {
    const key = keys && this.rng.pick(keys);
    if (key) this.events.push({ type: 'narrate', key, speaker });
  }

  applyEffects(fx: Effects): void {
    this.shoes = clamp(this.shoes + (fx.shoes ?? 0), 0, 100);
    this.nerves = clamp(this.nerves + (fx.nerves ?? 0), 0, 100);
    this.penaltyMinutes += fx.time ?? 0;
    this.player.stun = Math.max(this.player.stun, fx.stun ?? 0);
  }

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

  emit(type: EventType, entity?: number): void {
    this.events.push({ type, entity });
  }

  private narrate(keys?: string[]): void {
    this.say(keys);
  }

  /** Compact fingerprint of the state — equal hashes mean identical runs. */
  hash(): string {
    const p = this.player;
    const r = (n: number) => n.toFixed(3);
    return [
      this.tick, r(p.x), r(p.d), r(this.shoes), r(this.nerves), this.bonus, this.karma, p.umbrellas,
      this.entities.length, this.ended ?? '-', this.rng.state, Object.values(this.stats).join('.'),
      this.boss ? `${this.boss.state}:${this.boss.patience}:${r(this.boss.t)}` : this.bossDone ? 'done' : 'none',
    ].join('|');
  }
}
