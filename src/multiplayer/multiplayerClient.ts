import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import { RACERS, TRACKS } from '../data/gameData';
import type { RacerId, RacerStanding, TrackId, UpgradeLevels } from '../types/game';
import type {
  AuthUserInfo,
  ConnectionStatus,
  LiveRacerPacket,
  PublicRoomPlayer,
  RoomPhase,
  RoomSnapshot,
  SavedSession,
} from '../types/multiplayer';

const SESSION_KEY = 'snack_sprint_fb_mp_room';
const NAME_KEY = 'snack_sprint_mp_name';
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_PLAYERS = 4;
const COUNTDOWN_DURATION_MS = 3400;
const STALE_PLAYER_MS = 22_000;
const STALE_HOST_CLAIM_MS = 26_000;
const FINALIZE_GRACE_MS = 15_000;
const TELEMETRY_THROTTLE_MS = 1000; // Quota-safe >= 1s writes

type RoomListener = (room: RoomSnapshot | null, playerId: string | null) => void;
type StatusListener = (status: ConnectionStatus, error: string | null) => void;
type AuthListener = (user: AuthUserInfo | null, ready: boolean) => void;
type RaceUpdateListener = (raceId: number, fromId: string, packets: LiveRacerPacket[], serverNowMs: number) => void;
type StandingsListener = (raceId: number, standings: RacerStanding[], room: RoomSnapshot) => void;
type KickedListener = (message: string) => void;

interface FirestoreRoomDoc {
  code: string;
  trackId: TrackId;
  maxPlayers: number;
  fillWithAi: boolean;
  phase: RoomPhase;
  hostId: string;
  hostLastSeenAt?: Timestamp | null;
  memberIds: string[];
  raceId: number;
  raceSeed?: number | null;
  raceStartAtMs?: number | null;
  aiRacers: {
    id: string;
    racerId: RacerId;
    name: string;
    lane: number;
    accentColor: string;
  }[];
  standings: RacerStanding[];
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

interface FirestorePlayerDoc {
  playerId: string;
  roomCode: string;
  name: string;
  racerId: RacerId;
  lane: number;
  ready: boolean;
  engineLevel: number;
  turboLevel: number;
  handlingLevel: number;
  x: number;
  y: number;
  vy: number;
  speed: number;
  boost: boolean;
  wobble: boolean;
  coinsCollected: number;
  progress: number;
  finished: boolean;
  finishTimeMs?: number | null;
  lastSeenAt?: Timestamp | null;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

function sanitizeName(raw: string): string {
  const cleaned = raw.replace(/[^\w\s\-'.]/g, '').trim().slice(0, 18);
  return cleaned.length > 0 ? cleaned : 'Chef Racer';
}

function normalizeCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

function generateRoomCode(): string {
  let code = '';
  const bytes = new Uint8Array(6);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 6; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  for (let i = 0; i < 6; i++) {
    code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return code;
}

function tsToMs(val?: Timestamp | null): number {
  if (val && typeof val.toMillis === 'function') return val.toMillis();
  return Date.now();
}

function clamp(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function buildAiRacers(players: FirestorePlayerDoc[], fillWithAi: boolean) {
  if (!fillWithAi) return [];
  const usedIds = new Set<RacerId>(players.map((p) => p.racerId));
  const available = RACERS.filter((r) => !usedIds.has(r.id));
  const pool = [...available, ...RACERS];
  const slotsNeeded = Math.max(0, MAX_PLAYERS - players.length);
  const startLane = players.length;

  return Array.from({ length: slotsNeeded }, (_, i) => {
    const r = pool[i % pool.length];
    return {
      id: `ai-${i}`,
      racerId: r.id,
      name: `${r.name} Bot`,
      lane: startLane + i,
      accentColor: r.accentColor,
    };
  });
}

export function loadSavedPlayerName(): string {
  try {
    const val = sessionStorage.getItem(NAME_KEY) || localStorage.getItem(NAME_KEY);
    return val ? val.slice(0, 18) : '';
  } catch {
    return '';
  }
}

export function savePlayerName(name: string): void {
  const cleaned = sanitizeName(name);
  try {
    sessionStorage.setItem(NAME_KEY, cleaned);
    localStorage.setItem(NAME_KEY, cleaned);
  } catch {
    // Ignore storage issues
  }
}

class MultiplayerClient {
  private authReady = false;
  private authUser: AuthUserInfo | null = null;
  private status: ConnectionStatus = 'disconnected';
  private lastError: string | null = null;
  private roomDoc: FirestoreRoomDoc | null = null;
  private playerDocs: FirestorePlayerDoc[] = [];
  private snapshotRoom: RoomSnapshot | null = null;
  private activeRoomCode: string | null = null;
  private serverOffsetMs = 0;
  private lastTelemetryWriteMs = 0;
  private lastTelemetryHash = '';
  private lastEmittedStandingsRaceId = -1;
  private aiFinishCache = new Map<string, { finishTimeMs?: number; progress: number }>();
  private unsubRoom: Unsubscribe | null = null;
  private unsubPlayers: Unsubscribe | null = null;
  private heartbeatTimer: number | null = null;
  private finalizeTimer: number | null = null;
  private hostClaimTimer: number | null = null;
  private authInitDone = false;
  private isLeaving = false;

  private roomListeners = new Set<RoomListener>();
  private statusListeners = new Set<StatusListener>();
  private authListeners = new Set<AuthListener>();
  private raceUpdateListeners = new Set<RaceUpdateListener>();
  private standingsListeners = new Set<StandingsListener>();
  private kickedListeners = new Set<KickedListener>();

  private initAuthListener() {
    if (this.authInitDone) return;
    this.authInitDone = true;
    onAuthStateChanged(auth, (fbUser: User | null) => {
      this.authReady = true;
      if (fbUser && fbUser.emailVerified) {
        this.authUser = {
          uid: fbUser.uid,
          displayName: sanitizeName(fbUser.displayName || loadSavedPlayerName() || 'Chef Racer'),
        };
        if (!loadSavedPlayerName() && fbUser.displayName) {
          savePlayerName(fbUser.displayName);
        }
        this.emitStatus('connected', null);
        this.emitAuth();
        void this.tryRestoreSession();
      } else {
        this.authUser = null;
        this.emitAuth();
        this.emitStatus('signed_out', null);
        this.cleanupRoomListeners();
        this.roomDoc = null;
        this.playerDocs = [];
        this.snapshotRoom = null;
        this.emitRoom();
      }
    });
  }

  public getStatus() {
    return this.status;
  }

  public getAuthUser() {
    return this.authUser;
  }

  public getRoom() {
    return this.snapshotRoom;
  }

  public getPlayerId() {
    return this.authUser?.uid ?? null;
  }

  public getServerNowMs() {
    return Date.now() + this.serverOffsetMs;
  }

  public onAuth(cb: AuthListener): () => void {
    this.initAuthListener();
    this.authListeners.add(cb);
    cb(this.authUser, this.authReady);
    return () => {
      this.authListeners.delete(cb);
    };
  }

  public onRoom(cb: RoomListener): () => void {
    this.roomListeners.add(cb);
    cb(this.snapshotRoom, this.authUser?.uid ?? null);
    return () => {
      this.roomListeners.delete(cb);
    };
  }

  public onStatus(cb: StatusListener): () => void {
    this.statusListeners.add(cb);
    cb(this.status, this.lastError);
    return () => {
      this.statusListeners.delete(cb);
    };
  }

  public onRaceUpdate(cb: RaceUpdateListener): () => void {
    this.raceUpdateListeners.add(cb);
    return () => {
      this.raceUpdateListeners.delete(cb);
    };
  }

  public onStandings(cb: StandingsListener): () => void {
    this.standingsListeners.add(cb);
    return () => {
      this.standingsListeners.delete(cb);
    };
  }

  public onKicked(cb: KickedListener): () => void {
    this.kickedListeners.add(cb);
    return () => {
      this.kickedListeners.delete(cb);
    };
  }

  private emitAuth() {
    for (const cb of this.authListeners) cb(this.authUser, this.authReady);
  }

  private emitRoom() {
    for (const cb of this.roomListeners) cb(this.snapshotRoom, this.authUser?.uid ?? null);
  }

  private emitStatus(status: ConnectionStatus, error: string | null = null) {
    this.status = status;
    this.lastError = error;
    for (const cb of this.statusListeners) cb(status, error);
  }

  public clearError() {
    this.lastError = null;
    this.emitStatus(this.status, null);
  }

  private saveSession(session: SavedSession | null) {
    try {
      if (!session) sessionStorage.removeItem(SESSION_KEY);
      else sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } catch {
      // Ignore
    }
  }

  private loadSession(): SavedSession | null {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      return JSON.parse(raw) as SavedSession;
    } catch {
      return null;
    }
  }

  private async syncServerClock() {
    try {
      const t0 = Date.now();
      const res = await fetch('/api/health', { cache: 'no-store' });
      if (!res.ok) return;
      const t1 = Date.now();
      const data = (await res.json()) as { serverNowMs?: number };
      if (typeof data.serverNowMs === 'number') {
        const rtt = Math.max(0, t1 - t0);
        this.serverOffsetMs = data.serverNowMs - (t0 + rtt / 2);
      }
    } catch {
      // Non-fatal fallback to local clock
    }
  }

  public async connect(): Promise<void> {
    this.initAuthListener();
    void this.syncServerClock();
    if (this.authReady && !this.authUser) {
      this.emitStatus('signed_out', null);
    }
  }

  public async signInWithGoogle(): Promise<void> {
    this.initAuthListener();
    this.clearError();
    this.emitStatus('connecting', null);
    try {
      await signInWithPopup(auth, googleProvider);
      void this.syncServerClock();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in was cancelled.';
      this.emitStatus('signed_out', msg.includes('popup-closed') ? 'Sign-in popup was closed.' : msg);
    }
  }

  public async signOutPlayer(): Promise<void> {
    if (this.activeRoomCode) {
      await this.leaveRoom();
    }
    try {
      await signOut(auth);
    } catch {
      // Ignore
    }
  }

  private async tryRestoreSession() {
    if (!this.authUser || this.activeRoomCode) return;
    const saved = this.loadSession();
    if (!saved || saved.playerId !== this.authUser.uid) return;
    const code = normalizeCode(saved.code);
    if (code.length !== 6) {
      this.saveSession(null);
      return;
    }

    const roomPath = `rooms/${code}`;
    try {
      const snap = await getDoc(doc(db, 'rooms', code));
      if (!snap.exists()) {
        this.saveSession(null);
        return;
      }
      const data = snap.data() as FirestoreRoomDoc;
      if (!data.memberIds.includes(this.authUser.uid)) {
        this.saveSession(null);
        return;
      }
      this.subscribeToRoom(code);
    } catch (error) {
      this.saveSession(null);
      console.warn('Could not restore room session:', roomPath, error);
    }
  }

  private cleanupRoomListeners() {
    if (this.unsubRoom) {
      this.unsubRoom();
      this.unsubRoom = null;
    }
    if (this.unsubPlayers) {
      this.unsubPlayers();
      this.unsubPlayers = null;
    }
    if (this.heartbeatTimer !== null) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.finalizeTimer !== null) {
      clearTimeout(this.finalizeTimer);
      this.finalizeTimer = null;
    }
    if (this.hostClaimTimer !== null) {
      clearTimeout(this.hostClaimTimer);
      this.hostClaimTimer = null;
    }
    this.activeRoomCode = null;
    this.aiFinishCache.clear();
  }

  private rebuildSnapshot() {
    const r = this.roomDoc;
    const uid = this.authUser?.uid ?? null;
    if (!r || !uid) {
      this.snapshotRoom = null;
      this.emitRoom();
      return;
    }

    // If we were removed from memberIds by host kick, exit gracefully
    if (!this.isLeaving && !r.memberIds.includes(uid)) {
      this.saveSession(null);
      this.cleanupRoomListeners();
      this.roomDoc = null;
      this.playerDocs = [];
      this.snapshotRoom = null;
      this.emitRoom();
      for (const cb of this.kickedListeners) {
        cb('You were removed from the room by the host.');
      }
      return;
    }

    const nowMs = this.getServerNowMs();
    let phase: RoomPhase = r.phase;
    if (phase === 'countdown' && typeof r.raceStartAtMs === 'number' && nowMs >= r.raceStartAtMs) {
      phase = 'racing';
    }

    const sortedPlayers = [...this.playerDocs]
      .filter((p) => r.memberIds.includes(p.playerId))
      .sort((a, b) => a.lane - b.lane || a.playerId.localeCompare(b.playerId));

    const publicPlayers: PublicRoomPlayer[] = sortedPlayers.map((p) => {
      const seenMs = tsToMs(p.lastSeenAt);
      const isOnline = p.playerId === uid || nowMs - seenMs < STALE_PLAYER_MS;
      return {
        id: p.playerId,
        name: p.name,
        racerId: p.racerId,
        lane: p.lane,
        ready: p.ready,
        isHost: p.playerId === r.hostId,
        connected: isOnline,
        upgrades: {
          engine: p.engineLevel,
          turbo: p.turboLevel,
          handling: p.handlingLevel,
        },
        finished: p.finished,
        finishTimeMs: typeof p.finishTimeMs === 'number' ? p.finishTimeMs : null,
        coinsCollected: p.coinsCollected,
        progress: p.progress,
      };
    });

    this.snapshotRoom = {
      code: r.code,
      trackId: r.trackId,
      maxPlayers: r.maxPlayers,
      fillWithAi: r.fillWithAi,
      phase,
      hostId: r.hostId,
      players: publicPlayers,
      raceId: r.raceId,
      raceSeed: typeof r.raceSeed === 'number' ? r.raceSeed : null,
      raceStartAtMs: typeof r.raceStartAtMs === 'number' ? r.raceStartAtMs : null,
      serverNowMs: nowMs,
      standings: Array.isArray(r.standings) ? r.standings : [],
      aiRacers: Array.isArray(r.aiRacers) ? r.aiRacers : [],
    };

    if (r.phase === 'lobby') {
      this.lastEmittedStandingsRaceId = -1;
      this.aiFinishCache.clear();
      if (this.finalizeTimer !== null) {
        clearTimeout(this.finalizeTimer);
        this.finalizeTimer = null;
      }
    }

    // Forward remote player position packets to RacingCanvas
    if ((phase === 'countdown' || phase === 'racing') && sortedPlayers.length > 0) {
      const remotePackets: LiveRacerPacket[] = [];
      for (const p of sortedPlayers) {
        if (p.playerId === uid) continue;
        remotePackets.push({
          id: p.playerId,
          x: p.x,
          y: p.y,
          vy: p.vy,
          speed: p.speed,
          boost: p.boost,
          wobble: p.wobble,
          coins: p.coinsCollected,
          progress: p.progress,
          finished: p.finished,
          finishTimeMs: typeof p.finishTimeMs === 'number' ? p.finishTimeMs : undefined,
          ts: tsToMs(p.updatedAt),
        });
      }
      if (remotePackets.length > 0) {
        for (const cb of this.raceUpdateListeners) {
          cb(r.raceId, 'firestore', remotePackets, nowMs);
        }
      }
    }

    // Host checks if all players finished (or 15s grace timer after first finish)
    if (r.hostId === uid && (r.phase === 'countdown' || r.phase === 'racing')) {
      const allFinished =
        sortedPlayers.length > 0 && sortedPlayers.every((p) => p.finished);
      const anyFinished = sortedPlayers.some((p) => p.finished);
      if (allFinished) {
        void this.finalizeRace();
      } else if (anyFinished && this.finalizeTimer === null) {
        this.finalizeTimer = window.setTimeout(() => {
          this.finalizeTimer = null;
          void this.finalizeRace();
        }, FINALIZE_GRACE_MS);
      }
    }

    // Detect stale host for automatic host migration
    const hostSeenMs = tsToMs(r.hostLastSeenAt);
    if (r.hostId !== uid && nowMs - hostSeenMs > STALE_HOST_CLAIM_MS - 4000) {
      const online = publicPlayers.filter((p) => p.connected);
      if (online[0]?.id === uid && this.hostClaimTimer === null) {
        const waitMs = Math.max(1500, hostSeenMs + STALE_HOST_CLAIM_MS - nowMs + 800);
        this.hostClaimTimer = window.setTimeout(() => {
          this.hostClaimTimer = null;
          void this.tryClaimHost();
        }, waitMs);
      }
    } else if (this.hostClaimTimer !== null && r.hostId === uid) {
      clearTimeout(this.hostClaimTimer);
      this.hostClaimTimer = null;
    }

    this.emitRoom();

    // Emit authoritative standings once per raceId when room reaches results
    if (
      r.phase === 'results' &&
      r.standings.length > 0 &&
      this.lastEmittedStandingsRaceId !== r.raceId
    ) {
      this.lastEmittedStandingsRaceId = r.raceId;
      for (const cb of this.standingsListeners) {
        cb(r.raceId, r.standings, this.snapshotRoom);
      }
    }
  }

  private subscribeToRoom(code: string) {
    if (this.activeRoomCode === code && this.unsubRoom && this.unsubPlayers) return;
    this.cleanupRoomListeners();
    this.activeRoomCode = code;
    this.isLeaving = false;

    const uid = this.authUser?.uid;
    if (uid) {
      this.saveSession({ code, playerId: uid });
    }

    const roomPath = `rooms/${code}`;
    this.unsubRoom = onSnapshot(
      doc(db, 'rooms', code),
      (snap) => {
        if (!snap.exists()) {
          this.saveSession(null);
          this.cleanupRoomListeners();
          this.roomDoc = null;
          this.playerDocs = [];
          this.snapshotRoom = null;
          this.emitRoom();
          return;
        }
        this.roomDoc = snap.data() as FirestoreRoomDoc;
        this.rebuildSnapshot();
      },
      (error) => {
        if (!this.isLeaving) {
          handleFirestoreError(error, OperationType.GET, roomPath);
        }
      }
    );

    const playersPath = `rooms/${code}/players`;
    const playersQuery = queryBoundedPlayers(code);
    this.unsubPlayers = onSnapshot(
      playersQuery,
      (snap) => {
        this.playerDocs = snap.docs.map((d) => d.data() as FirestorePlayerDoc);
        this.rebuildSnapshot();
      },
      (error) => {
        if (!this.isLeaving) {
          console.warn('Players listener stopped:', error);
          // Gracefully handle kick/permission revocation when removed from memberIds
          if (error instanceof Error && error.message.toLowerCase().includes('permission')) {
            this.saveSession(null);
            this.cleanupRoomListeners();
            this.roomDoc = null;
            this.playerDocs = [];
            this.snapshotRoom = null;
            this.emitRoom();
            for (const cb of this.kickedListeners) {
              cb('You were removed from the room by the host.');
            }
            return;
          }
          handleFirestoreError(error, OperationType.LIST, playersPath);
        }
      }
    );

    // Gentle heartbeat every 15s (only in lobby; during racing telemetry updates lastSeenAt automatically)
    this.heartbeatTimer = window.setInterval(() => {
      if (!this.authUser || !this.activeRoomCode || !this.roomDoc) return;
      if (this.roomDoc.phase === 'racing') return;
      void this.sendHeartbeat();
    }, 15_000);
  }

  private async sendHeartbeat() {
    const uid = this.authUser?.uid;
    const code = this.activeRoomCode;
    if (!uid || !code || !this.roomDoc) return;
    try {
      await updateDoc(doc(db, 'rooms', code, 'players', uid), {
        lastSeenAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (this.roomDoc.hostId === uid) {
        await updateDoc(doc(db, 'rooms', code), {
          hostLastSeenAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      // Transient offline hiccup; retry on next tick
    }
  }

  private async tryClaimHost() {
    const uid = this.authUser?.uid;
    const r = this.roomDoc;
    if (!uid || !r || r.hostId === uid) return;
    const hostSeenMs = tsToMs(r.hostLastSeenAt);
    if (this.getServerNowMs() - hostSeenMs <= STALE_HOST_CLAIM_MS) return;
    try {
      await updateDoc(doc(db, 'rooms', r.code), {
        hostId: uid,
        hostLastSeenAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Another member may have claimed host or host returned
    }
  }

  public createRoom(name: string, racerId: RacerId, trackId: TrackId, upgrades: UpgradeLevels) {
    void (async () => {
      const uid = this.authUser?.uid;
      if (!uid) {
        this.emitStatus('signed_out', 'Please sign in with Google to create a room.');
        return;
      }
      this.clearError();
      const safeName = sanitizeName(name);
      savePlayerName(safeName);

      // Find an unused 6-char room code
      let chosenCode = '';
      for (let attempt = 0; attempt < 6; attempt++) {
        const candidate = generateRoomCode();
        const existing = await getDoc(doc(db, 'rooms', candidate)).catch(() => null);
        if (!existing || !existing.exists()) {
          chosenCode = candidate;
          break;
        }
      }
      if (!chosenCode) {
        this.emitStatus('connected', 'Could not allocate a unique room code. Please retry.');
        return;
      }

      const batch = writeBatch(db);
      const roomRef = doc(db, 'rooms', chosenCode);
      const playerRef = doc(db, 'rooms', chosenCode, 'players', uid);

      batch.set(roomRef, {
        code: chosenCode,
        trackId,
        maxPlayers: MAX_PLAYERS,
        fillWithAi: true,
        phase: 'lobby',
        hostId: uid,
        hostLastSeenAt: serverTimestamp(),
        memberIds: [uid],
        raceId: 0,
        raceSeed: null,
        raceStartAtMs: null,
        aiRacers: [],
        standings: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(playerRef, {
        playerId: uid,
        roomCode: chosenCode,
        name: safeName,
        racerId,
        lane: 0,
        ready: true,
        engineLevel: clamp(Math.floor(upgrades.engine), 0, 4),
        turboLevel: clamp(Math.floor(upgrades.turbo), 0, 4),
        handlingLevel: clamp(Math.floor(upgrades.handling), 0, 4),
        x: 0,
        y: 0,
        vy: 0,
        speed: 0,
        boost: false,
        wobble: false,
        coinsCollected: 0,
        progress: 0,
        finished: false,
        finishTimeMs: null,
        lastSeenAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      try {
        await batch.commit();
        this.subscribeToRoom(chosenCode);
      } catch (error) {
        this.emitStatus('connected', 'Could not create racing room. Please try again.');
        handleFirestoreError(error, OperationType.WRITE, `rooms/${chosenCode}`);
      }
    })();
  }

  public joinRoom(rawCode: string, name: string, racerId: RacerId, upgrades: UpgradeLevels) {
    void (async () => {
      const uid = this.authUser?.uid;
      if (!uid) {
        this.emitStatus('signed_out', 'Please sign in with Google to join a room.');
        return;
      }
      const code = normalizeCode(rawCode);
      if (code.length !== 6) {
        this.emitStatus('connected', 'Enter a valid 6-character room code.');
        return;
      }
      this.clearError();
      const safeName = sanitizeName(name);
      savePlayerName(safeName);

      try {
        const roomSnap = await getDoc(doc(db, 'rooms', code));
        if (!roomSnap.exists()) {
          this.emitStatus('connected', `Room ${code} was not found.`);
          return;
        }
        const roomData = roomSnap.data() as FirestoreRoomDoc;

        // Reconnect path for existing member
        if (roomData.memberIds.includes(uid)) {
          await updateDoc(doc(db, 'rooms', code, 'players', uid), {
            lastSeenAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          this.subscribeToRoom(code);
          return;
        }

        if (roomData.phase !== 'lobby') {
          this.emitStatus('connected', 'Race already in progress. Wait for the next round.');
          return;
        }
        if (roomData.memberIds.length >= MAX_PLAYERS) {
          this.emitStatus('connected', 'This room is full (4/4 players).');
          return;
        }

        const batch = writeBatch(db);
        batch.update(doc(db, 'rooms', code), {
          memberIds: [...roomData.memberIds, uid],
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'rooms', code, 'players', uid), {
          playerId: uid,
          roomCode: code,
          name: safeName,
          racerId,
          lane: clamp(roomData.memberIds.length, 0, 3),
          ready: false,
          engineLevel: clamp(Math.floor(upgrades.engine), 0, 4),
          turboLevel: clamp(Math.floor(upgrades.turbo), 0, 4),
          handlingLevel: clamp(Math.floor(upgrades.handling), 0, 4),
          x: 0,
          y: 0,
          vy: 0,
          speed: 0,
          boost: false,
          wobble: false,
          coinsCollected: 0,
          progress: 0,
          finished: false,
          finishTimeMs: null,
          lastSeenAt: serverTimestamp(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        this.subscribeToRoom(code);
      } catch (error) {
        this.emitStatus('connected', 'Unable to join room. Check the code and try again.');
        handleFirestoreError(error, OperationType.WRITE, `rooms/${code}`);
      }
    })();
  }

  public async leaveRoom(): Promise<void> {
    const uid = this.authUser?.uid;
    const r = this.roomDoc;
    this.isLeaving = true;
    this.saveSession(null);

    if (uid && r) {
      const code = r.code;
      const remaining = r.memberIds.filter((id) => id !== uid);
      try {
        const batch = writeBatch(db);
        batch.delete(doc(db, 'rooms', code, 'players', uid));
        if (remaining.length === 0) {
          batch.delete(doc(db, 'rooms', code));
        } else if (r.hostId === uid) {
          batch.update(doc(db, 'rooms', code), {
            memberIds: remaining,
            hostId: remaining[0],
            hostLastSeenAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.update(doc(db, 'rooms', code), {
            memberIds: remaining,
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      } catch (error) {
        console.warn('Leave room cleanup error:', error);
      }
    }

    this.cleanupRoomListeners();
    this.roomDoc = null;
    this.playerDocs = [];
    this.snapshotRoom = null;
    this.emitRoom();
  }

  public setRacer(racerId: RacerId) {
    const uid = this.authUser?.uid;
    const code = this.activeRoomCode;
    if (!uid || !code) return;
    void updateDoc(doc(db, 'rooms', code, 'players', uid), {
      racerId,
      lastSeenAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `rooms/${code}/players/${uid}`));
  }

  public setName(name: string) {
    const uid = this.authUser?.uid;
    const code = this.activeRoomCode;
    if (!uid || !code) return;
    const safeName = sanitizeName(name);
    savePlayerName(safeName);
    void updateDoc(doc(db, 'rooms', code, 'players', uid), {
      name: safeName,
      lastSeenAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `rooms/${code}/players/${uid}`));
  }

  public setReady(ready: boolean) {
    const uid = this.authUser?.uid;
    const code = this.activeRoomCode;
    if (!uid || !code) return;
    void updateDoc(doc(db, 'rooms', code, 'players', uid), {
      ready,
      lastSeenAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `rooms/${code}/players/${uid}`));
  }

  public updateSettings(settings: { trackId?: TrackId; fillWithAi?: boolean }) {
    const uid = this.authUser?.uid;
    const r = this.roomDoc;
    if (!uid || !r || r.hostId !== uid || r.phase !== 'lobby') return;
    const updates: Record<string, unknown> = {
      hostLastSeenAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (settings.trackId) updates.trackId = settings.trackId;
    if (typeof settings.fillWithAi === 'boolean') updates.fillWithAi = settings.fillWithAi;
    void updateDoc(doc(db, 'rooms', r.code), updates).catch((err) =>
      handleFirestoreError(err, OperationType.UPDATE, `rooms/${r.code}`)
    );
  }

  public kickPlayer(targetPlayerId: string) {
    const uid = this.authUser?.uid;
    const r = this.roomDoc;
    if (!uid || !r || r.hostId !== uid || r.phase !== 'lobby') return;
    if (targetPlayerId === uid || !r.memberIds.includes(targetPlayerId)) return;
    const remaining = r.memberIds.filter((id) => id !== targetPlayerId);
    const batch = writeBatch(db);
    batch.delete(doc(db, 'rooms', r.code, 'players', targetPlayerId));
    batch.update(doc(db, 'rooms', r.code), {
      memberIds: remaining,
      hostLastSeenAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    void batch.commit().catch((err) => handleFirestoreError(err, OperationType.WRITE, `rooms/${r.code}`));
  }

  public startRace() {
    const uid = this.authUser?.uid;
    const r = this.roomDoc;
    if (!uid || !r || r.hostId !== uid || r.phase !== 'lobby') return;

    const activePlayers = this.playerDocs.filter((p) => r.memberIds.includes(p.playerId));
    if (activePlayers.length < 2 && !r.fillWithAi) {
      this.emitStatus('connected', 'Invite a friend or enable AI fill to start.');
      return;
    }
    const everyoneReady = activePlayers.every((p) => p.ready || p.playerId === uid);
    if (!everyoneReady) {
      this.emitStatus('connected', 'Waiting for all players to mark Ready.');
      return;
    }

    const aiRacers = buildAiRacers(activePlayers, r.fillWithAi);
    const raceSeed = Math.floor(Math.random() * 2_000_000_000) + 1;
    const raceStartAtMs = Math.round(this.getServerNowMs() + COUNTDOWN_DURATION_MS);

    const batch = writeBatch(db);
    batch.update(doc(db, 'rooms', r.code), {
      phase: 'countdown',
      raceId: r.raceId + 1,
      raceSeed,
      raceStartAtMs,
      aiRacers,
      standings: [],
      hostLastSeenAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    activePlayers.forEach((p, idx) => {
      batch.update(doc(db, 'rooms', r.code, 'players', p.playerId), {
        lane: clamp(idx, 0, 3),
        x: 0,
        y: 0,
        vy: 0,
        speed: 0,
        boost: false,
        wobble: false,
        coinsCollected: 0,
        progress: 0,
        finished: false,
        finishTimeMs: null,
        updatedAt: serverTimestamp(),
      });
    });

    void batch.commit().catch((err) => handleFirestoreError(err, OperationType.WRITE, `rooms/${r.code}`));
  }

  public returnToLobby() {
    const uid = this.authUser?.uid;
    const r = this.roomDoc;
    if (!uid || !r || r.hostId !== uid) return;

    const activePlayers = this.playerDocs.filter((p) => r.memberIds.includes(p.playerId));
    const batch = writeBatch(db);
    batch.update(doc(db, 'rooms', r.code), {
      phase: 'lobby',
      raceSeed: null,
      raceStartAtMs: null,
      aiRacers: [],
      standings: [],
      hostLastSeenAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    activePlayers.forEach((p, idx) => {
      batch.update(doc(db, 'rooms', r.code, 'players', p.playerId), {
        lane: clamp(idx, 0, 3),
        ready: p.playerId === uid,
        x: 0,
        y: 0,
        vy: 0,
        speed: 0,
        boost: false,
        wobble: false,
        coinsCollected: 0,
        progress: 0,
        finished: false,
        finishTimeMs: null,
        updatedAt: serverTimestamp(),
      });
    });

    void batch.commit().catch((err) => handleFirestoreError(err, OperationType.WRITE, `rooms/${r.code}`));
  }

  /**
   * Quota-safe telemetry write: strictly throttled >= 1.0s per player, skips no-ops,
   * and writes ZERO documents for AI bots. Clients extrapolate smoothly at 60 FPS.
   */
  public sendRaceState(
    _raceId: number,
    player: Omit<LiveRacerPacket, 'id'>,
    aiStates?: LiveRacerPacket[]
  ) {
    if (aiStates && aiStates.length > 0) {
      for (const ai of aiStates) {
        this.aiFinishCache.set(ai.id, {
          progress: ai.progress,
          ...(ai.finished && typeof ai.finishTimeMs === 'number'
            ? { finishTimeMs: ai.finishTimeMs }
            : {}),
        });
      }
    }

    const uid = this.authUser?.uid;
    const code = this.activeRoomCode;
    const r = this.roomDoc;
    if (!uid || !code || !r || player.finished) return;
    if (r.phase !== 'countdown' && r.phase !== 'racing') return;

    const now = Date.now();
    if (now - this.lastTelemetryWriteMs < TELEMETRY_THROTTLE_MS) return;

    const payloadHash = `${Math.round(player.x)}|${Math.round(player.y)}|${player.boost}|${player.wobble}|${player.coins}`;
    if (payloadHash === this.lastTelemetryHash) return;

    this.lastTelemetryWriteMs = now;
    this.lastTelemetryHash = payloadHash;

    void updateDoc(doc(db, 'rooms', code, 'players', uid), {
      x: clamp(player.x, -50, 30000),
      y: clamp(player.y, 0, 600),
      vy: clamp(player.vy, -1000, 1000),
      speed: clamp(player.speed, 0, 1600),
      boost: Boolean(player.boost),
      wobble: Boolean(player.wobble),
      coinsCollected: clamp(Math.floor(player.coins), 0, 500),
      progress: clamp(player.progress, 0, 1),
      finished: false,
      lastSeenAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }).catch(() => {
      // Ignore transient telemetry drop; next tick retries cleanly
    });

    if (r.hostId === uid && now % 3 === 0) {
      void updateDoc(doc(db, 'rooms', code), {
        hostLastSeenAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
  }

  public sendRaceFinish(_raceId: number, finishTimeMs: number, coinsCollected: number) {
    const uid = this.authUser?.uid;
    const code = this.activeRoomCode;
    if (!uid || !code) return;
    const safeTime = Math.max(4000, Math.min(600_000, Math.round(finishTimeMs)));
    void updateDoc(doc(db, 'rooms', code, 'players', uid), {
      finished: true,
      finishTimeMs: safeTime,
      coinsCollected: clamp(Math.floor(coinsCollected), 0, 500),
      progress: 1,
      lastSeenAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }).catch((err) =>
      handleFirestoreError(err, OperationType.UPDATE, `rooms/${code}/players/${uid}`)
    );
  }

  public sendAiFinish(_raceId: number, aiId: string, finishTimeMs: number) {
    this.aiFinishCache.set(aiId, {
      finishTimeMs: Math.max(4000, Math.min(600_000, Math.round(finishTimeMs))),
      progress: 1,
    });
  }

  private async finalizeRace() {
    const uid = this.authUser?.uid;
    const r = this.roomDoc;
    if (!uid || !r || r.hostId !== uid || r.phase === 'results') return;

    const track = TRACKS.find((t) => t.id === r.trackId) ?? TRACKS[0];
    const trackLenPx = track.lengthMeters * 4.2;
    const elapsedFallback = r.raceStartAtMs
      ? Math.max(4000, this.getServerNowMs() - r.raceStartAtMs)
      : 15_000;

    const activePlayers = this.playerDocs.filter((p) => r.memberIds.includes(p.playerId));
    type Combined = {
      playerId?: string;
      racerId: RacerId;
      name: string;
      isPlayer: boolean;
      accentColor: string;
      finished: boolean;
      finishTimeMs: number | null;
      progress: number;
    };

    const combined: Combined[] = activePlayers.map((p) => ({
      playerId: p.playerId,
      racerId: p.racerId,
      name: p.name,
      isPlayer: true,
      accentColor: RACERS.find((rc) => rc.id === p.racerId)?.accentColor ?? '#D1495B',
      finished: p.finished,
      finishTimeMs: typeof p.finishTimeMs === 'number' ? p.finishTimeMs : null,
      progress: p.progress,
    }));

    for (const ai of r.aiRacers ?? []) {
      const cached = this.aiFinishCache.get(ai.id);
      const isFin = typeof cached?.finishTimeMs === 'number';
      combined.push({
        racerId: ai.racerId,
        name: ai.name,
        isPlayer: false,
        accentColor: ai.accentColor,
        finished: isFin,
        finishTimeMs: isFin ? (cached?.finishTimeMs ?? null) : null,
        progress: cached?.progress ?? 0,
      });
    }

    combined.sort((a, b) => {
      if (a.finished && b.finished) return (a.finishTimeMs ?? Infinity) - (b.finishTimeMs ?? Infinity);
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });

    const standings: RacerStanding[] = combined.map((entry, idx) => {
      const remainingPx = Math.max(0, (1 - entry.progress) * trackLenPx);
      const estTime = entry.finishTimeMs ?? Math.round(elapsedFallback + (remainingPx / 380) * 1000);
      return {
        ...(entry.playerId ? { playerId: entry.playerId } : {}),
        racerId: entry.racerId,
        name: entry.name,
        isPlayer: entry.isPlayer,
        position: idx + 1,
        finishTimeMs: Math.round(estTime),
        progress: entry.finished ? 1 : Math.min(0.999, entry.progress),
        accentColor: entry.accentColor,
      };
    });

    const batch = writeBatch(db);
    batch.update(doc(db, 'rooms', r.code), {
      phase: 'results',
      standings,
      hostLastSeenAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'rooms', r.code, 'results', `race_${r.raceId}`), {
      roomCode: r.code,
      raceId: r.raceId,
      trackId: r.trackId,
      recordedBy: uid,
      standings,
      createdAt: serverTimestamp(),
    });

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `rooms/${r.code}`);
    }
  }

  public disconnect() {
    this.cleanupRoomListeners();
    this.emitStatus(this.authUser ? 'connected' : 'signed_out', null);
  }
}

function queryBoundedPlayers(code: string) {
  return query(collection(db, 'rooms', code, 'players'), limit(MAX_PLAYERS));
}

export const multiplayerClient = new MultiplayerClient();
