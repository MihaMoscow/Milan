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
  narration?: { start?: string[] };
  authors: string[];
}

export type Lang = 'it' | 'en';
export type Strings = Record<string, string>;
