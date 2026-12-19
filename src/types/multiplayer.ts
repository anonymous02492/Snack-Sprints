import type { RacerId, RacerStanding, TrackId, UpgradeLevels } from './game';

export type RoomPhase = 'lobby' | 'countdown' | 'racing' | 'results';

export interface PublicRoomPlayer {
  id: string;
  name: string;
  racerId: RacerId;
  lane: number;
  ready: boolean;
  isHost: boolean;
  connected: boolean;
  upgrades: UpgradeLevels;
  finished: boolean;
  finishTimeMs: number | null;
  coinsCollected: number;
  progress: number;
}

export interface RoomSnapshot {
  code: string;
  trackId: TrackId;
  maxPlayers: number;
  fillWithAi: boolean;
  phase: RoomPhase;
  hostId: string;
  players: PublicRoomPlayer[];
  raceId: number;
  raceSeed: number | null;
  raceStartAtMs: number | null;
  serverNowMs: number;
  standings: RacerStanding[];
  aiRacers: {
    id: string;
    racerId: RacerId;
    name: string;
    lane: number;
    accentColor: string;
  }[];
}

export interface LiveRacerPacket {
  id: string; // playerId (Firebase auth uid) or aiId (e.g. "ai-0")
  x: number;
  y: number;
  vy: number;
  speed: number;
  boost: boolean;
  wobble: boolean;
  coins: number;
  progress: number;
  finished: boolean;
  finishTimeMs?: number;
  ts: number;
}

export interface AuthUserInfo {
  uid: string;
  displayName: string;
}

export interface SavedSession {
  code: string;
  playerId: string;
}

export type ConnectionStatus =
  | 'disconnected'
  | 'signed_out'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'error';
