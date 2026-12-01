// Shapes of the JSON files under content/. Keep in sync with schemas/*.schema.json.

export type Behaviour = 'mine' | 'block' | 'charger' | 'splash' | 'stand' | 'coin' | 'mover';
export type DamageType = 'ground' | 'body' | 'water' | 'none';

export interface Effects {
  shoes?: number;
  nerves?: number;
  /** Game minutes lost. */
  time?: number;
  /** Seconds the player can't move. */
  stun?: number;
  /** How much the rage meter fills. */
  rage?: number;
}

export interface HazardDef {
  id: string;
  name: string;
  label: string;
  behaviour: Behaviour;
  damageType: DamageType;
  size: { w: number; h: number };
  color: string;
  sprite?: string;
  anim?: string[];
  variants?: string[];
  showLabel?: boolean;
  effects: Effects;
  params?: Record<string, number>;
  lines?: { onSpawn?: string[]; onHit?: string[]; onSteal?: string[]; onCaught?: string[] };
  authors: string[];
}

export interface Lane {
  id: string;
  color: string;
}

export interface LevelDef {
  id: string;
  order: number;
  day: string;
  zone: string;
  length: number;
  startClock: number;
  deadlineClock: number;
  secondsPerMinute: number;
  speed: { start: number; max: number; accel: number };
  ragePerSecond?: number;
  traffic?: { hazard: string; lanes: number[]; every: [number, number]; ahead?: number }[];
  shops?: string[];
  lanes: Lane[];
  chunks: {
    start?: string[];
    pool: 'all' | string[];
    rowSpacing: number;
    gapRows: [number, number];
    fillers?: { hazard: string; lane: number; chance: number; solid?: boolean }[];
  };
  music?: string;
  boss?: { id: string; at: number };
  narration?: {
    start?: string[];
    idle?: string[];
    idleEvery?: [number, number];
    bossStart?: string[];
    bossWon?: string[];
    bossLost?: string[];
  };
  authors: string[];
}

export interface ChunkDef {
  id: string;
  difficulty: number;
  weight?: number;
  rows: string[];
  authors: string[];
}

export interface LegendCell {
  hazard: string;
  span?: number;
  solid?: boolean;
  lanes?: number[];
}

export type Lang = 'it' | 'en';
export type Strings = Record<string, string>;

export interface SpriteDef {
  id: string;
  description?: string;
  scale?: number;
  palette?: Record<string, string>;
  frames: Record<string, string[]>;
  variants?: Record<string, Record<string, string>>;
  authors: string[];
}

export interface MusicDef {
  id: string;
  description?: string;
  bpm: number;
  stepsPerBeat: number;
  channels: { wave: 'square' | 'triangle' | 'sawtooth' | 'sine' | 'drums'; volume?: number; notes: string }[];
  authors: string[];
}

export type BossAttack = 'poo' | 'leash' | 'dog';

export interface BossPhase {
  from: number;
  attackEvery: [number, number];
  attacks: BossAttack[];
  leashSpan?: number;
}

export interface BossDef {
  id: string;
  script: 'sciura';
  name: string;
  music?: string;
  sprites: { boss: string; minion?: string; minionVariants?: string[] };
  params: Record<string, number>;
  phases: BossPhase[];
  lines: Record<string, string[]>;
  authors: string[];
}

/** Everything the simulation needs besides the level itself. */
export interface SimContent {
  hazards: Map<string, HazardDef>;
  bosses: Map<string, BossDef>;
  chunks: Map<string, ChunkDef>;
  legend: Record<string, LegendCell>;
  /** Lanes that always leave a way through (from the chunk legend). */
  pathLanes: number[];
}
