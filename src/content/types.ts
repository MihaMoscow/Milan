// Shapes of the JSON files under content/. Keep in sync with schemas/*.schema.json.

export type Behaviour = 'mine' | 'charger' | 'splash' | 'stand';
export type DamageType = 'ground' | 'body' | 'water' | 'none';

export interface Effects {
  shoes?: number;
  nerves?: number;
  /** Game minutes lost. */
  time?: number;
  /** Seconds the player can't move. */
  stun?: number;
  /** Sideways slide strength. */
  skid?: number;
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
  effects: Effects;
  params?: Record<string, number>;
  lines?: { onSpawn?: string[]; onHit?: string[]; onSteal?: string[]; onCaught?: string[] };
  authors: string[];
}

export interface Lane {
  id: string;
  from: number;
  to: number;
  color: string;
  walkable: boolean;
}

export interface SpawnDef {
  at: number;
  hazard: string;
  x?: number;
  lane?: string;
}

export interface RandomSpawnDef {
  hazard: string;
  lane: string;
  every: [number, number];
  from?: number;
  to?: number;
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
  speeds: { base: number; hurry: number; slow: number; strafe: number };
  lanes: Lane[];
  spawns: SpawnDef[];
  random?: RandomSpawnDef[];
  music?: string;
  boss?: { id: string; at: number };
  narration?: {
    start?: string[];
    idle?: string[];
    idleEvery?: [number, number];
    bossStart?: string[];
    bossEnd?: string[];
  };
  authors: string[];
}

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

export interface BossPhase {
  until: number;
  speed: number;
  amp: number;
  pooEvery?: [number, number];
  web?: boolean;
}

export interface BossDef {
  id: string;
  script: 'sciura';
  name: string;
  patience: number;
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
}

export type Lang = 'it' | 'en';
export type Strings = Record<string, string>;
