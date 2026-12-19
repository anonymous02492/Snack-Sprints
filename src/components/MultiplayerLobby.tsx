import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  Link2,
  LogOut,
  Play,
  RefreshCw,
  UserMinus,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { RACERS, TRACKS } from '../data/gameData';
import { loadSavedPlayerName, multiplayerClient, savePlayerName } from '../multiplayer/multiplayerClient';
import type { RacerId, TrackId, UpgradeLevels } from '../types/game';
import type { AuthUserInfo, ConnectionStatus, RoomSnapshot } from '../types/multiplayer';
import { RacerThumbnail } from './RacerThumbnail';

interface MultiplayerLobbyProps {
  selectedRacer: RacerId;
  selectedTrack: TrackId;
  upgrades: UpgradeLevels;
  room: RoomSnapshot | null;
  playerId: string | null;
  connectionStatus: ConnectionStatus;
  errorMessage: string | null;
  initialRoomCode?: string;
  onSelectLocalRacer: (racerId: RacerId) => void;
  onSelectLocalTrack: (trackId: TrackId) => void;
  onClearError: () => void;
}

export function MultiplayerLobby({
  selectedRacer,
  selectedTrack,
  upgrades,
  room,
  playerId,
  connectionStatus,
  errorMessage,
  initialRoomCode = '',
  onSelectLocalRacer,
  onSelectLocalTrack,
  onClearError,
}: MultiplayerLobbyProps) {
  const [playerName, setPlayerName] = useState(() => loadSavedPlayerName() || 'Chef Racer');
  const [joinCode, setJoinCode] = useState(() => initialRoomCode.toUpperCase());
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [busyAction, setBusyAction] = useState<'create' | 'join' | null>(null);
  const [authUser, setAuthUser] = useState<AuthUserInfo | null>(() => multiplayerClient.getAuthUser());
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
    const unsub = multiplayerClient.onAuth((user, ready) => {
      setAuthUser(user);
      setAuthReady(ready);
      if (user && !loadSavedPlayerName() && user.displayName) {
        setPlayerName(user.displayName);
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (initialRoomCode && !room) {
      setJoinCode(initialRoomCode.toUpperCase());
    }
  }, [initialRoomCode, room]);

  useEffect(() => {
    if (room || errorMessage) {
      setBusyAction(null);
    }
  }, [room, errorMessage]);

  const cleanName = playerName.trim() || 'Chef Racer';

  const handleCreateRoom = () => {
    onClearError();
    setBusyAction('create');
    savePlayerName(cleanName);
    multiplayerClient.createRoom(cleanName, selectedRacer, selectedTrack, upgrades);
  };

  const handleJoinRoom = (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleaned = joinCode.trim().toUpperCase();
    if (cleaned.length < 4) return;
    onClearError();
    setBusyAction('join');
    savePlayerName(cleanName);
    multiplayerClient.joinRoom(cleaned, cleanName, selectedRacer, upgrades);
  };

  const handleCopyCode = async () => {
    if (!room) return;
    try {
      await navigator.clipboard.writeText(room.code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Fallback ignored in restricted frames
    }
  };

  const handleCopyInviteLink = async () => {
    if (!room) return;
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('room', room.code);
      await navigator.clipboard.writeText(url.toString());
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Fallback ignored
    }
  };

  const isConnected = connectionStatus === 'connected' && Boolean(authUser);
  const isSignedOut = !authUser;
  const statusLabel =
    isConnected
      ? 'Online'
      : connectionStatus === 'connecting'
      ? 'Signing in...'
      : connectionStatus === 'reconnecting'
      ? 'Reconnecting...'
      : authReady
      ? 'Sign In'
      : 'Connecting...';

  // Entry Screen (Create or Join a Room)
  if (!room) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-display font-extrabold text-[#3D2B1F] tracking-tight">
              Online Multiplayer
            </h1>
            <p className="text-sm text-[#5C4332] font-medium mt-1">
              Race up to 4 friends live on the same track with synchronized timers, hazards, and podium standings.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            {authUser && (
              <button
                type="button"
                onClick={() => void multiplayerClient.signOutPlayer()}
                className="px-3 py-1.5 rounded-lg border-2 border-[#3D2B1F]/40 bg-[#FAF4E4] text-[#3D2B1F] text-xs font-bold hover:bg-[#E5D6B3] cursor-pointer whitespace-nowrap"
              >
                Sign Out
              </button>
            )}
            <div
              className={`px-3 py-1.5 rounded-lg border-2 border-[#3D2B1F] text-xs font-extrabold flex items-center gap-1.5 ${
                isConnected ? 'bg-[#6A994E] text-[#FAF4E4]' : 'bg-[#EDAE49] text-[#3D2B1F]'
              }`}
            >
              {isConnected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              <span>{statusLabel}</span>
            </div>
          </div>
        </div>

        {isSignedOut && (
          <div className="game-panel rounded-2xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-[#FAF4E4]">
            <div className="space-y-1">
              <div className="text-lg font-display font-extrabold text-[#3D2B1F]">
                Sign in to race online
              </div>
              <p className="text-sm font-medium text-[#5C4332]">
                Sign in with Google to create private rooms, join friends by code, and save verified race standings. Single-player mode works without signing in.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void multiplayerClient.signInWithGoogle()}
              className="game-btn px-5 py-3 rounded-xl bg-[#D1495B] text-[#FAF4E4] text-sm font-extrabold hover:bg-[#A93444] whitespace-nowrap cursor-pointer shrink-0"
            >
              Sign in with Google
            </button>
          </div>
        )}

        {errorMessage && (
          <div className="bg-[#D1495B]/15 border-2 border-[#D1495B] text-[#3D2B1F] rounded-xl px-4 py-3 text-sm font-bold flex items-center justify-between gap-3">
            <span>{errorMessage}</span>
            <button
              type="button"
              onClick={onClearError}
              className="text-xs underline cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Racer Name & Character Bar */}
        <div className="game-panel rounded-2xl p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex-1 w-full max-w-sm">
            <label htmlFor="mp-player-name" className="block text-xs font-bold text-[#5C4332] mb-1.5">
              Your Racer Name
            </label>
            <input
              id="mp-player-name"
              type="text"
              maxLength={18}
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              placeholder="Enter nickname"
              className="w-full px-3.5 py-2.5 rounded-lg border-2 border-[#3D2B1F] bg-[#FAF4E4] text-[#3D2B1F] font-bold text-sm focus:outline-none focus:ring-2 focus:ring-[#EDAE49]"
            />
          </div>

          <div className="flex items-center gap-2 overflow-x-auto max-w-full pb-1">
            {RACERS.map((r) => {
              const active = r.id === selectedRacer;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onSelectLocalRacer(r.id)}
                  title={r.name}
                  className={`p-1.5 rounded-xl border-2 transition-all cursor-pointer shrink-0 ${
                    active
                      ? 'bg-[#EDAE49] border-[#3D2B1F] shadow-[3px_3px_0_#3D2B1F] -translate-y-0.5'
                      : 'bg-[#F2E8CF] border-[#3D2B1F]/35 hover:border-[#3D2B1F]'
                  }`}
                >
                  <RacerThumbnail racerId={r.id} size={56} />
                </button>
              );
            })}
          </div>
        </div>

        {/* Create vs Join Panels */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="game-panel rounded-2xl p-6 flex flex-col justify-between gap-5">
            <div>
              <div className="w-11 h-11 rounded-xl bg-[#386641] text-[#EDAE49] border-2 border-[#3D2B1F] flex items-center justify-center mb-4">
                <Users className="w-5 h-5" />
              </div>
              <h2 className="text-2xl font-display font-extrabold text-[#3D2B1F]">
                Create a Room
              </h2>
              <p className="text-sm text-[#5C4332] font-medium mt-1">
                Host a private 4-player lobby, pick the track, and share your 6-letter room code with friends.
              </p>

              <div className="mt-4">
                <div className="text-xs font-bold text-[#5C4332] mb-2">Starting Track</div>
                <div className="grid grid-cols-3 gap-2">
                  {TRACKS.map((t) => {
                    const active = t.id === selectedTrack;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => onSelectLocalTrack(t.id)}
                        className={`rounded-lg p-1.5 border-2 text-left cursor-pointer transition-all ${
                          active
                            ? 'bg-[#EDAE49] border-[#3D2B1F] shadow-[2px_2px_0_#3D2B1F]'
                            : 'bg-[#F2E8CF] border-[#3D2B1F]/30 hover:border-[#3D2B1F]'
                        }`}
                      >
                        <img
                          src={t.previewImage}
                          alt={t.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-11 object-cover rounded border border-[#3D2B1F]/40"
                        />
                        <div className="text-[11px] font-extrabold text-[#3D2B1F] truncate mt-1">
                          {t.name.split(' ')[0]}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={isSignedOut || busyAction !== null}
              onClick={handleCreateRoom}
              className={`w-full py-3 px-5 rounded-xl font-extrabold text-sm flex items-center justify-center gap-2 whitespace-nowrap ${
                isSignedOut || busyAction !== null
                  ? 'bg-[#E5D6B3] text-[#3D2B1F]/45 border-2 border-[#3D2B1F]/30 cursor-not-allowed'
                  : 'game-btn bg-[#D1495B] text-[#FAF4E4] hover:bg-[#A93444] cursor-pointer'
              }`}
            >
              {busyAction === 'create' ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" /> Creating Room...
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" /> Create Online Room
                </>
              )}
            </button>
          </div>

          <form
            onSubmit={handleJoinRoom}
            className="game-panel rounded-2xl p-6 flex flex-col justify-between gap-5"
          >
            <div>
              <div className="w-11 h-11 rounded-xl bg-[#EDAE49] text-[#3D2B1F] border-2 border-[#3D2B1F] flex items-center justify-center mb-4">
                <Link2 className="w-5 h-5" />
              </div>
              <h2 className="text-2xl font-display font-extrabold text-[#3D2B1F]">
                Join with Room Code
              </h2>
              <p className="text-sm text-[#5C4332] font-medium mt-1">
                Enter the 6-character code from your friend to jump onto the starting grid together.
              </p>

              <div className="mt-5">
                <label htmlFor="mp-room-code" className="block text-xs font-bold text-[#5C4332] mb-1.5">
                  Room Code
                </label>
                <input
                  id="mp-room-code"
                  type="text"
                  maxLength={6}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                  placeholder="E.g. K7M9P2"
                  className="w-full px-4 py-3 rounded-xl border-2 border-[#3D2B1F] bg-[#FAF4E4] text-[#3D2B1F] font-mono font-extrabold text-xl tracking-[0.22em] uppercase text-center focus:outline-none focus:ring-2 focus:ring-[#EDAE49]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isSignedOut || joinCode.trim().length < 6 || busyAction !== null}
              className={`w-full py-3 px-5 rounded-xl font-extrabold text-sm flex items-center justify-center gap-2 whitespace-nowrap ${
                !isSignedOut && joinCode.trim().length >= 6 && busyAction === null
                  ? 'game-btn bg-[#386641] text-[#FAF4E4] hover:bg-[#2e5435] cursor-pointer'
                  : 'bg-[#E5D6B3] text-[#3D2B1F]/45 border-2 border-[#3D2B1F]/30 cursor-not-allowed'
              }`}
            >
              {busyAction === 'join' ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" /> Joining Room...
                </>
              ) : (
                'Join Race Room'
              )}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Active Room Lobby
  const me = room.players.find((p) => p.id === playerId) ?? null;
  const isHost = room.hostId === playerId;
  const activeTrack = TRACKS.find((t) => t.id === room.trackId) ?? TRACKS[0];
  const connectedPlayers = room.players.filter((p) => p.connected);
  const everyoneReady = connectedPlayers.every((p) => p.ready || p.isHost);
  const hasEnoughRacers = connectedPlayers.length >= 2 || room.fillWithAi;
  const canStart = isHost && everyoneReady && hasEnoughRacers;

  return (
    <div className="space-y-6">
      {/* Room Header Banner */}
      <div className="bg-[#386641] text-[#F2E8CF] border-[3px] border-[#3D2B1F] shadow-[5px_5px_0_#3D2B1F] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-bold text-[#EDAE49] flex items-center gap-2">
            <span>{statusLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {room.players.length} / {room.maxPlayers} Racers
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm font-bold text-[#F2E8CF]/85">Room Code</span>
            <span className="px-3.5 py-1 rounded-lg bg-[#3D2B1F] border-2 border-[#EDAE49] text-2xl font-mono font-extrabold tracking-[0.2em] text-[#EDAE49] tabular-nums">
              {room.code}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleCopyCode}
            className="game-btn px-3.5 py-2 rounded-lg bg-[#F2E8CF] text-[#3D2B1F] text-xs font-extrabold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            {copiedCode ? <Check className="w-3.5 h-3.5 text-[#386641]" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedCode ? 'Copied!' : 'Copy Code'}
          </button>

          <button
            type="button"
            onClick={handleCopyInviteLink}
            className="game-btn px-3.5 py-2 rounded-lg bg-[#EDAE49] text-[#3D2B1F] text-xs font-extrabold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
            {copiedLink ? 'Link Copied!' : 'Invite Link'}
          </button>

          <button
            type="button"
            onClick={() => multiplayerClient.leaveRoom()}
            className="game-btn px-3.5 py-2 rounded-lg bg-[#3D2B1F] text-[#F2E8CF] text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap hover:bg-[#5C4332]"
          >
            <LogOut className="w-3.5 h-3.5" /> Leave
          </button>
        </div>
      </div>

      {errorMessage && (
        <div className="bg-[#D1495B]/15 border-2 border-[#D1495B] text-[#3D2B1F] rounded-xl px-4 py-3 text-sm font-bold flex items-center justify-between gap-3">
          <span>{errorMessage}</span>
          <button type="button" onClick={onClearError} className="text-xs underline cursor-pointer shrink-0">
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Player Grid Slots */}
        <div className="lg:col-span-7 space-y-4">
          <div className="game-panel rounded-2xl p-5">
            <h2 className="text-lg font-display font-extrabold text-[#3D2B1F] mb-3.5">
              Starting Grid ({room.players.length}/{room.maxPlayers})
            </h2>

            <div className="space-y-2.5">
              {[0, 1, 2, 3].map((slotIdx) => {
                const p = room.players.find((pl) => pl.lane === slotIdx);
                if (!p) {
                  return (
                    <div
                      key={slotIdx}
                      className="rounded-xl border-2 border-dashed border-[#3D2B1F]/25 bg-[#F2E8CF]/70 px-4 py-3 flex items-center justify-between text-sm text-[#5C4332]"
                    >
                      <span className="font-mono font-bold text-xs">Lane {slotIdx + 1}</span>
                      <span className="font-semibold text-xs">
                        {room.fillWithAi ? 'Open slot (AI Bot fills on start)' : 'Waiting for friend...'}
                      </span>
                    </div>
                  );
                }

                const racerMeta = RACERS.find((r) => r.id === p.racerId) ?? RACERS[0];
                const isSelf = p.id === playerId;
                return (
                  <div
                    key={p.id}
                    className={`rounded-xl border-2 px-4 py-2.5 flex items-center justify-between gap-3 ${
                      isSelf
                        ? 'bg-[#EDAE49]/35 border-[#3D2B1F] shadow-[3px_3px_0_#3D2B1F]'
                        : 'bg-[#FAF4E4] border-[#3D2B1F]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-xs font-mono font-extrabold text-[#5C4332] w-6 shrink-0">
                        L{slotIdx + 1}
                      </span>
                      <div className="bg-[#F2E8CF] border border-[#3D2B1F]/30 rounded-lg p-0.5 shrink-0">
                        <RacerThumbnail racerId={p.racerId} size={52} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-display font-extrabold text-[#3D2B1F] truncate">
                            {p.name}
                          </span>
                          {isSelf && (
                            <span className="text-xs font-bold text-[#D1495B]">(You)</span>
                          )}
                          {p.isHost && (
                            <Crown className="w-3.5 h-3.5 text-[#C88926] shrink-0" aria-label="Host" />
                          )}
                        </div>
                        <div className="text-xs text-[#5C4332] font-semibold">
                          {racerMeta.name}
                          {!p.connected && (
                            <span className="ml-2 text-[#D1495B] font-bold">· Reconnecting</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-xs font-extrabold px-2.5 py-1 rounded-md border border-[#3D2B1F]/40 ${
                          p.isHost
                            ? 'bg-[#386641] text-[#FAF4E4]'
                            : p.ready
                            ? 'bg-[#6A994E] text-[#FAF4E4]'
                            : 'bg-[#F2E8CF] text-[#5C4332]'
                        }`}
                      >
                        {p.isHost ? 'Host' : p.ready ? 'Ready' : 'Not Ready'}
                      </span>

                      {isHost && !p.isHost && (
                        <button
                          type="button"
                          onClick={() => multiplayerClient.kickPlayer(p.id)}
                          aria-label={`Remove ${p.name}`}
                          className="p-1.5 rounded-lg border border-[#3D2B1F]/30 text-[#5C4332] hover:bg-[#D1495B] hover:text-[#FAF4E4] cursor-pointer transition-colors"
                        >
                          <UserMinus className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Choose Your Racer inside Lobby */}
          <div className="game-panel rounded-2xl p-5">
            <h3 className="text-sm font-display font-extrabold text-[#3D2B1F] mb-3">
              Choose Your Racer
            </h3>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
              {RACERS.map((r) => {
                const active = me?.racerId === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      onSelectLocalRacer(r.id);
                      multiplayerClient.setRacer(r.id);
                    }}
                    className={`rounded-xl p-2 border-2 flex flex-col items-center gap-1 cursor-pointer transition-all ${
                      active
                        ? 'bg-[#EDAE49] border-[#3D2B1F] shadow-[3px_3px_0_#3D2B1F] -translate-y-0.5'
                        : 'bg-[#F2E8CF] border-[#3D2B1F]/35 hover:border-[#3D2B1F]'
                    }`}
                  >
                    <RacerThumbnail racerId={r.id} size={52} />
                    <span className="text-[11px] font-bold text-[#3D2B1F] truncate w-full text-center">
                      {r.name.split(' ')[1] ?? r.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Side: Track Settings & Ready / Start Controls */}
        <div className="lg:col-span-5 game-panel rounded-2xl p-5 space-y-5">
          <div>
            <div className="text-xs font-bold text-[#5C4332] mb-2">
              {isHost ? 'Select Track (Host Control)' : 'Selected Track'}
            </div>

            <div className="rounded-xl overflow-hidden border-2 border-[#3D2B1F] mb-3 bg-[#3D2B1F]">
              <img
                src={activeTrack.previewImage}
                alt={activeTrack.name}
                referrerPolicy="no-referrer"
                className="w-full h-36 object-cover"
              />
            </div>

            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-xl font-display font-extrabold text-[#3D2B1F]">
                {activeTrack.name}
              </h3>
              <span className="text-xs font-bold text-[#386641]">
                {activeTrack.difficulty} · {activeTrack.lengthMeters} m
              </span>
            </div>

            {isHost && (
              <div className="grid grid-cols-3 gap-2 mt-3">
                {TRACKS.map((t) => {
                  const active = room.trackId === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => multiplayerClient.updateSettings({ trackId: t.id })}
                      className={`py-2 px-2 rounded-lg border-2 text-xs font-extrabold cursor-pointer truncate ${
                        active
                          ? 'bg-[#EDAE49] border-[#3D2B1F] text-[#3D2B1F]'
                          : 'bg-[#F2E8CF] border-[#3D2B1F]/30 text-[#5C4332] hover:border-[#3D2B1F]'
                      }`}
                    >
                      {t.name.split(' ')[0]}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="pt-4 border-t-2 border-[#3D2B1F]/12 flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-extrabold text-[#3D2B1F]">Fill empty lanes with AI</div>
              <div className="text-xs text-[#5C4332]">Keep all 4 lanes exciting</div>
            </div>
            <button
              type="button"
              disabled={!isHost}
              onClick={() => multiplayerClient.updateSettings({ fillWithAi: !room.fillWithAi })}
              className={`px-3.5 py-1.5 rounded-lg border-2 border-[#3D2B1F] text-xs font-extrabold whitespace-nowrap ${
                room.fillWithAi
                  ? 'bg-[#6A994E] text-[#FAF4E4]'
                  : 'bg-[#E5D6B3] text-[#3D2B1F]'
              } ${isHost ? 'cursor-pointer' : 'opacity-70 cursor-default'}`}
            >
              {room.fillWithAi ? 'On' : 'Off'}
            </button>
          </div>

          <div className="pt-2 space-y-2.5">
            {isHost ? (
              <>
                <button
                  type="button"
                  disabled={!canStart}
                  onClick={() => multiplayerClient.startRace()}
                  className={`w-full py-3.5 px-5 rounded-xl font-extrabold text-base flex items-center justify-center gap-2 whitespace-nowrap ${
                    canStart
                      ? 'game-btn bg-[#D1495B] text-[#FAF4E4] hover:bg-[#A93444] cursor-pointer'
                      : 'bg-[#E5D6B3] text-[#3D2B1F]/45 border-2 border-[#3D2B1F]/30 cursor-not-allowed'
                  }`}
                >
                  <Play className="w-4 h-4 fill-current" /> Start Online Race
                </button>
                {!everyoneReady && (
                  <p className="text-xs text-center font-semibold text-[#5C4332]">
                    Waiting for all players to mark Ready...
                  </p>
                )}
                {everyoneReady && !hasEnoughRacers && (
                  <p className="text-xs text-center font-semibold text-[#5C4332]">
                    Invite a friend or turn on AI Fill to race.
                  </p>
                )}
              </>
            ) : (
              <button
                type="button"
                onClick={() => multiplayerClient.setReady(!me?.ready)}
                className={`game-btn w-full py-3.5 px-5 rounded-xl font-extrabold text-base cursor-pointer whitespace-nowrap ${
                  me?.ready
                    ? 'bg-[#6A994E] text-[#FAF4E4] hover:bg-[#5c8643]'
                    : 'bg-[#EDAE49] text-[#3D2B1F] hover:bg-[#f2bb62]'
                }`}
              >
                {me?.ready ? 'Ready! (Click to Unready)' : 'Mark Ready'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
