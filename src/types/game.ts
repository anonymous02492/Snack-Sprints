export type GameState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'RACE_RESULTS';

export type AppView = 'race' | 'tracks' | 'pantry' | 'multiplayer';

export type RacerId = 'burger' | 'pizza' | 'sausage' | 'taco' | 'donut' | 'sushi';

export type TrackId = 'diner' | 'picnic' | 'midnight';

export interface RacerConfig {
  id: RacerId;
  name: string;
  tagline: string;
  accentColor: string;
  secondaryColor: string;
  speedStat: number; // 1 to 10
  accelStat: number; // 1 to 10
  handlingStat: number; // 1 to 10
}

export interface TrackConfig {
  id: TrackId;
  name: string;
  subtitle: string;
  difficulty: 'Easy' | 'Medium' | 'Fast';
  lengthMeters: number;
  previewImage: string;
  skyTop: string;
  skyBottom: string;
  roadColor: string;
  roadPatternColor: string;
  curbPrimary: string;
  curbSecondary: string;
  laneDividerColor: string;
  hazardNames: string[];
  rewardBonus: number;
}

export interface UpgradeLevels {
  engine: number; // 0 to 4
  turbo: number; // 0 to 4
  handling: number; // 0 to 4
}

export interface PlayerProgress {
  coins: number;
  racesCompleted: number;
  wins: number;
  bestTimes: Partial<Record<TrackId, number>>;
  upgrades: UpgradeLevels;
  selectedRacer: RacerId;
  selectedTrack: TrackId;
  soundMuted: boolean;
}

export interface RacerStanding {
  playerId?: string;
  racerId: RacerId;
  name: string;
  isPlayer: boolean;
  position: number;
  finishTimeMs: number;
  progress: number;
  accentColor: string;
}

export interface RaceResult {
  trackId: TrackId;
  playerPosition: number;
  playerTimeMs: number;
  coinsCollected: number;
  prizeCoins: number;
  isNewRecord: boolean;
  standings: RacerStanding[];
}

export type EntityType =
  | 'coin'
  | 'boost_pad'
  | 'fizz_can'
  | 'ketchup_spill'
  | 'ice_cube'
  | 'rolling_fork';

export interface TrackEntity {
  id: number;
  type: EntityType;
  x: number; // world x in pixels
  lane: number; // 0..3
  yOffset: number;
  collectedOrHit: boolean;
  bobPhase: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  shape: 'circle' | 'rect' | 'star';
  rotation?: number;
  vRot?: number;
}

export interface FloatingCallout {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}
