import { useCallback, useEffect, useState } from 'react';
import { Coins, Flag, Play, Trophy, Users, Volume2, VolumeX } from 'lucide-react';
import { soundEngine } from './audio/soundEngine';
import { MultiplayerLobby } from './components/MultiplayerLobby';
import { PantryUpgrades } from './components/PantryUpgrades';
import { RacerThumbnail } from './components/RacerThumbnail';
import { RacingCanvas } from './components/RacingCanvas';
import { VictoryModal } from './components/VictoryModal';
import { multiplayerClient } from './multiplayer/multiplayerClient';
import type { ConnectionStatus, RoomSnapshot } from './types/multiplayer';
import {
  DEFAULT_PROGRESS,
  formatRaceTime,
  getRacerById,
  getTrackById,
  loadProgress,
  RACERS,
  saveProgress,
  TRACKS,
  UPGRADE_INFO,
} from './data/gameData';
import {
  AppView,
  GameState,
  PlayerProgress,
  RacerId,
  RaceResult,
  TrackId,
  UpgradeLevels,
} from './types/game';

export default function App() {
  const [progress, setProgress] = useState<PlayerProgress>(() => loadProgress());
  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [activeView, setActiveView] = useState<AppView>('race');
  const [lastResult, setLastResult] = useState<RaceResult | null>(null);
  const [raceInstanceId, setRaceInstanceId] = useState(0);

  // Online multiplayer state
  const [mpRoom, setMpRoom] = useState<RoomSnapshot | null>(null);
  const [mpPlayerId, setMpPlayerId] = useState<string | null>(null);
  const [mpStatus, setMpStatus] = useState<ConnectionStatus>('disconnected');
  const [mpError, setMpError] = useState<string | null>(null);
  const [inviteCode, setInviteCode] = useState<string>('');
  const [isMultiplayerRace, setIsMultiplayerRace] = useState(false);

  useEffect(() => {
    soundEngine.setMuted(progress.soundMuted);
    saveProgress(progress);
  }, [progress]);

  // Subscribe to multiplayer client events & check ?room=CODE invite deep-link
  useEffect(() => {
    const unsubRoom = multiplayerClient.onRoom((room, playerId) => {
      setMpRoom(room);
      setMpPlayerId(playerId);
      if (room) {
        if (room.phase === 'countdown' || room.phase === 'racing') {
          setIsMultiplayerRace(true);
          setActiveView('multiplayer');
          setGameState((prev) => (prev === 'PLAYING' ? prev : 'PLAYING'));
          setLastResult(null);
        } else if (room.phase === 'lobby') {
          setIsMultiplayerRace((wasMp) => {
            if (wasMp) {
              soundEngine.stopMusic();
              setLastResult(null);
              setGameState('TITLE_MENU');
              setActiveView('multiplayer');
            }
            return false;
          });
        }
      } else {
        setIsMultiplayerRace((wasMp) => {
          if (wasMp) {
            soundEngine.stopMusic();
            setLastResult(null);
            setGameState('TITLE_MENU');
            setActiveView('multiplayer');
          }
          return false;
        });
      }
    });

    const unsubStatus = multiplayerClient.onStatus((status, err) => {
      setMpStatus(status);
      if (err) setMpError(err);
    });

    const unsubKicked = multiplayerClient.onKicked((msg) => {
      setMpError(msg);
      soundEngine.stopMusic();
      setIsMultiplayerRace(false);
      setLastResult(null);
      setGameState('TITLE_MENU');
      setActiveView('multiplayer');
    });

    try {
      const params = new URLSearchParams(window.location.search);
      const roomParam = params.get('room');
      if (roomParam) {
        const cleaned = roomParam.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
        if (cleaned.length >= 4) {
          setInviteCode(cleaned);
          setActiveView('multiplayer');
          multiplayerClient.connect();
        }
      }
    } catch {
      // Ignore URL parsing errors
    }

    return () => {
      unsubRoom();
      unsubStatus();
      unsubKicked();
    };
  }, []);

  useEffect(() => {
    if (activeView === 'multiplayer') {
      multiplayerClient.connect();
    }
  }, [activeView]);

  const selectedRacer = getRacerById(progress.selectedRacer);
  const selectedTrack = getTrackById(progress.selectedTrack);
  const activeMpTrack = mpRoom ? getTrackById(mpRoom.trackId) : selectedTrack;
  const activeRaceTrack = isMultiplayerRace && mpRoom ? activeMpTrack : selectedTrack;
  const activeLocalMpPlayer = mpRoom?.players.find((p) => p.id === mpPlayerId) ?? null;
  const headerRacer = activeLocalMpPlayer && isMultiplayerRace ? getRacerById(activeLocalMpPlayer.racerId) : selectedRacer;

  const toggleSound = useCallback(() => {
    setProgress((prev) => ({
      ...prev,
      soundMuted: !prev.soundMuted,
    }));
  }, []);

  const handleSelectRacer = (racerId: RacerId) => {
    setProgress((prev) => ({ ...prev, selectedRacer: racerId }));
  };

  const handleSelectTrack = (trackId: TrackId) => {
    setProgress((prev) => ({ ...prev, selectedTrack: trackId }));
  };

  const handleStartRace = () => {
    setIsMultiplayerRace(false);
    setLastResult(null);
    setRaceInstanceId((id) => id + 1);
    setGameState('PLAYING');
  };

  const handleRaceFinish = useCallback((rawResult: RaceResult) => {
    setProgress((prev) => {
      const prevBest = prev.bestTimes[rawResult.trackId];
      const isNewRecord = prevBest === undefined || rawResult.playerTimeMs < prevBest;
      const earned = rawResult.coinsCollected + rawResult.prizeCoins;

      setLastResult({
        ...rawResult,
        isNewRecord,
      });

      return {
        ...prev,
        coins: prev.coins + earned,
        racesCompleted: prev.racesCompleted + 1,
        wins: prev.wins + (rawResult.playerPosition === 1 ? 1 : 0),
        bestTimes: {
          ...prev.bestTimes,
          [rawResult.trackId]: isNewRecord ? rawResult.playerTimeMs : prevBest,
        },
      };
    });
    setGameState('RACE_RESULTS');
  }, []);

  const handleBuyUpgrade = (key: keyof UpgradeLevels) => {
    const info = UPGRADE_INFO.find((u) => u.key === key);
    if (!info) return;
    setProgress((prev) => {
      const level = prev.upgrades[key];
      if (level >= info.costs.length) return prev;
      const cost = info.costs[level];
      if (prev.coins < cost) return prev;
      soundEngine.playCoin();
      return {
        ...prev,
        coins: prev.coins - cost,
        upgrades: {
          ...prev.upgrades,
          [key]: level + 1,
        },
      };
    });
  };

  const handleResetProgress = () => {
    setProgress(DEFAULT_PROGRESS);
  };

  const handleRaceAgain = () => {
    setLastResult(null);
    setRaceInstanceId((id) => id + 1);
    setGameState('PLAYING');
  };

  const handleNextTrack = (nextTrackId: TrackId) => {
    setProgress((prev) => ({ ...prev, selectedTrack: nextTrackId }));
    setLastResult(null);
    setRaceInstanceId((id) => id + 1);
    setGameState('PLAYING');
  };

  const handleBackToMenu = () => {
    soundEngine.stopMusic();
    if (isMultiplayerRace) {
      multiplayerClient.leaveRoom();
      setIsMultiplayerRace(false);
      setActiveView('multiplayer');
    }
    setLastResult(null);
    setGameState('TITLE_MENU');
  };

  const handleReturnToLobby = () => {
    multiplayerClient.returnToLobby();
  };

  const handleLeaveMpRoom = () => {
    soundEngine.stopMusic();
    multiplayerClient.leaveRoom();
    setIsMultiplayerRace(false);
    setLastResult(null);
    setGameState('TITLE_MENU');
    setActiveView('multiplayer');
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Espresso Arcade Marquee Header */}
      <header className="bg-[#3D2B1F] text-[#F2E8CF]">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={handleBackToMenu}
            className="text-2xl font-display font-extrabold tracking-tight text-[#EDAE49] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Snack Sprint
          </button>

          {gameState === 'TITLE_MENU' ? (
            <nav className="flex items-center gap-6 text-sm font-bold text-[#F2E8CF]/80">
              <button
                type="button"
                onClick={() => setActiveView('race')}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                  activeView === 'race'
                    ? 'border-[#EDAE49] text-[#FAF4E4]'
                    : 'border-transparent hover:text-[#FAF4E4]'
                }`}
              >
                Garage
              </button>
              <button
                type="button"
                onClick={() => setActiveView('tracks')}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                  activeView === 'tracks'
                    ? 'border-[#EDAE49] text-[#FAF4E4]'
                    : 'border-transparent hover:text-[#FAF4E4]'
                }`}
              >
                Tracks
              </button>
              <button
                type="button"
                onClick={() => setActiveView('pantry')}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                  activeView === 'pantry'
                    ? 'border-[#EDAE49] text-[#FAF4E4]'
                    : 'border-transparent hover:text-[#FAF4E4]'
                }`}
              >
                Pantry
              </button>
              <button
                type="button"
                onClick={() => setActiveView('multiplayer')}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 flex items-center gap-1.5 ${
                  activeView === 'multiplayer'
                    ? 'border-[#EDAE49] text-[#FAF4E4]'
                    : 'border-transparent hover:text-[#FAF4E4]'
                }`}
              >
                <Users className="w-3.5 h-3.5" /> Multiplayer
              </button>
            </nav>
          ) : (
            <div className="text-sm text-[#F2E8CF]/90 font-semibold hidden sm:flex items-center gap-2">
              <span className="text-[#EDAE49]">{headerRacer.name}</span>
              <span aria-hidden="true">·</span>
              <span>{activeRaceTrack.name}</span>
              {isMultiplayerRace && mpRoom && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-xs text-[#EDAE49]">Room {mpRoom.code}</span>
                </>
              )}
            </div>
          )}

          <div className="flex items-center gap-3 shrink-0">
            {gameState === 'TITLE_MENU' ? (
              <button
                type="button"
                onClick={handleStartRace}
                className="game-btn px-5 py-2 text-sm font-extrabold text-[#FAF4E4] bg-[#D1495B] rounded-lg hover:bg-[#A93444] whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" /> Start Race
              </button>
            ) : (
              <button
                type="button"
                onClick={handleBackToMenu}
                className="game-btn px-4 py-2 text-sm font-bold text-[#3D2B1F] bg-[#F2E8CF] rounded-lg hover:bg-[#FAF4E4] whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isMultiplayerRace ? 'Leave Race' : 'Exit Race'}
              </button>
            )}
          </div>
        </div>
        <div className="checkered-stripe" aria-hidden="true" />
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-5 sm:py-7">
        {gameState === 'PLAYING' || gameState === 'RACE_RESULTS' ? (
          isMultiplayerRace && mpRoom && mpPlayerId ? (
            <RacingCanvas
              key={`mp-${mpRoom.code}-${mpRoom.raceId}`}
              track={activeMpTrack}
              playerRacerId={activeLocalMpPlayer?.racerId ?? progress.selectedRacer}
              upgrades={progress.upgrades}
              soundMuted={progress.soundMuted}
              onToggleSound={toggleSound}
              onRaceFinish={handleRaceFinish}
              onExitRace={handleLeaveMpRoom}
              multiplayer={{ room: mpRoom, localPlayerId: mpPlayerId }}
            />
          ) : (
            <RacingCanvas
              key={raceInstanceId}
              track={selectedTrack}
              playerRacerId={progress.selectedRacer}
              upgrades={progress.upgrades}
              soundMuted={progress.soundMuted}
              onToggleSound={toggleSound}
              onRaceFinish={handleRaceFinish}
              onExitRace={handleBackToMenu}
            />
          )
        ) : (
          <div className="space-y-7">
            {activeView === 'race' && (
              <>
                {/* Arcade Game Stage: Selected Track Backdrop + Live Racer Grid Showcase */}
                <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                  <div className="lg:col-span-7 relative rounded-2xl overflow-hidden border-[3px] border-[#3D2B1F] shadow-[6px_6px_0_#3D2B1F] min-h-[260px] flex flex-col justify-between bg-[#386641]">
                    <img
                      src={selectedTrack.previewImage}
                      alt={selectedTrack.name}
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#3D2B1F]/95 via-[#3D2B1F]/50 to-[#3D2B1F]/25" />

                    {/* Top Quiet Player Bank Strip */}
                    <div className="relative z-10 p-4 flex items-center justify-between gap-3 text-xs font-bold text-[#F2E8CF]">
                      <div className="flex items-center gap-2 bg-[#3D2B1F]/80 px-3 py-1.5 rounded-lg border border-[#F2E8CF]/25">
                        <Trophy className="w-3.5 h-3.5 text-[#EDAE49]" />
                        <span className="tabular-nums">{progress.wins} Wins</span>
                        <span aria-hidden="true">·</span>
                        <Coins className="w-3.5 h-3.5 text-[#EDAE49]" />
                        <span className="text-[#EDAE49] tabular-nums">{progress.coins} Coins</span>
                      </div>

                      <button
                        type="button"
                        onClick={toggleSound}
                        aria-label={progress.soundMuted ? 'Unmute sound' : 'Mute sound'}
                        className="game-btn p-2 rounded-lg bg-[#F2E8CF] text-[#3D2B1F] hover:bg-[#FAF4E4] cursor-pointer"
                      >
                        {progress.soundMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                      </button>
                    </div>

                    {/* Bottom Racer Showcase & Play Button */}
                    <div className="relative z-10 p-5 sm:p-6 flex flex-wrap items-end justify-between gap-4">
                      <div className="space-y-1">
                        <div className="text-xs font-bold text-[#EDAE49]">
                          {selectedTrack.name} · {selectedTrack.difficulty} · {selectedTrack.lengthMeters} m
                        </div>
                        <h1 className="text-3xl sm:text-4xl font-display font-extrabold text-[#FAF4E4] tracking-tight leading-none">
                          {selectedRacer.name}
                        </h1>
                        <p className="text-sm text-[#F2E8CF]/90 font-medium">
                          {selectedRacer.tagline}
                        </p>

                        <div className="pt-3 flex flex-wrap items-center gap-3">
                          <button
                            type="button"
                            onClick={handleStartRace}
                            className="game-btn px-6 py-3 rounded-xl bg-[#D1495B] text-[#FAF4E4] font-extrabold text-base hover:bg-[#A93444] flex items-center gap-2 cursor-pointer whitespace-nowrap"
                          >
                            <Flag className="w-4 h-4 fill-current" /> Play Race
                          </button>
                          <button
                            type="button"
                            onClick={() => setActiveView('multiplayer')}
                            className="game-btn px-5 py-3 rounded-xl bg-[#386641] text-[#FAF4E4] font-extrabold text-sm hover:bg-[#2e5435] flex items-center gap-2 cursor-pointer whitespace-nowrap"
                          >
                            <Users className="w-4 h-4" /> Online Multiplayer
                          </button>
                        </div>
                      </div>

                      <div className="bg-[#F2E8CF] border-[2.5px] border-[#3D2B1F] shadow-[4px_4px_0_#3D2B1F] rounded-2xl px-3 py-2 shrink-0">
                        <RacerThumbnail racerId={selectedRacer.id} size={126} />
                      </div>
                    </div>
                  </div>

                  {/* Right Panel: Quick Track Selector */}
                  <div className="lg:col-span-5 game-panel rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3">
                    <div className="flex items-baseline justify-between gap-3">
                      <h2 className="text-lg font-display font-extrabold text-[#3D2B1F]">
                        Select Track
                      </h2>
                      <button
                        type="button"
                        onClick={() => setActiveView('tracks')}
                        className="text-xs font-bold text-[#D1495B] hover:underline cursor-pointer whitespace-nowrap"
                      >
                        Track Details
                      </button>
                    </div>

                    <div className="flex flex-col gap-2.5 flex-1 justify-center">
                      {TRACKS.map((track) => {
                        const isSelected = progress.selectedTrack === track.id;
                        const best = progress.bestTimes[track.id];
                        return (
                          <button
                            key={track.id}
                            type="button"
                            onClick={() => handleSelectTrack(track.id)}
                            className={`text-left rounded-xl p-2 flex items-center gap-3 cursor-pointer border-2 transition-all ${
                              isSelected
                                ? 'bg-[#EDAE49] border-[#3D2B1F] shadow-[3px_3px_0_#3D2B1F]'
                                : 'bg-[#F2E8CF] border-[#3D2B1F]/35 hover:border-[#3D2B1F] hover:bg-[#FAF4E4]'
                            }`}
                          >
                            <div className="w-24 h-14 rounded-lg overflow-hidden border border-[#3D2B1F] shrink-0 bg-[#3D2B1F]">
                              <img
                                src={track.previewImage}
                                alt={track.name}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-sm font-extrabold text-[#3D2B1F] truncate">
                                {track.name}
                              </div>
                              <div className="text-xs text-[#3D2B1F]/75 font-semibold">
                                {track.difficulty} · {track.lengthMeters} m · +{track.rewardBonus} Coins
                              </div>
                              <div className="text-[11px] font-mono font-bold text-[#386641] tabular-nums mt-0.5">
                                {best ? `Best ${formatRaceTime(best)}` : 'No Record Yet'}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </section>

                {/* Food Racer Character Select Roster */}
                <section>
                  <div className="flex items-baseline justify-between gap-4 mb-3.5">
                    <h2 className="text-xl font-display font-extrabold text-[#3D2B1F]">
                      Pick Your Food Racer
                    </h2>
                    <span className="text-xs font-bold text-[#5C4332]">
                      Steer: W/S or Arrows · Boost: Space
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {RACERS.map((racer) => {
                      const isSelected = progress.selectedRacer === racer.id;
                      return (
                        <button
                          key={racer.id}
                          type="button"
                          onClick={() => handleSelectRacer(racer.id)}
                          className={`text-left rounded-xl p-4 flex flex-col justify-between gap-3 cursor-pointer border-2 transition-all ${
                            isSelected
                              ? 'bg-[#EDAE49] border-[#3D2B1F] shadow-[4px_4px_0_#3D2B1F] -translate-y-0.5'
                              : 'bg-[#FAF4E4] border-[#3D2B1F] shadow-[3px_3px_0_#3D2B1F] hover:bg-[#F2E8CF]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <h3 className="text-base font-display font-extrabold text-[#3D2B1F]">
                                {racer.name}
                              </h3>
                              <p className="text-xs text-[#3D2B1F]/80 font-medium mt-0.5">
                                {racer.tagline}
                              </p>
                            </div>
                            <div
                              className={`rounded-xl border border-[#3D2B1F]/25 p-1 shrink-0 ${
                                isSelected ? 'bg-[#FAF4E4]' : 'bg-[#F2E8CF]'
                              }`}
                            >
                              <RacerThumbnail racerId={racer.id} size={74} />
                            </div>
                          </div>

                          {/* Stat Bars */}
                          <div
                            className={`grid grid-cols-3 gap-2 pt-2.5 border-t-2 text-xs ${
                              isSelected ? 'border-[#3D2B1F]/20' : 'border-[#3D2B1F]/10'
                            }`}
                          >
                            <StatMini label="Speed" value={racer.speedStat} isSelected={isSelected} color="#D1495B" />
                            <StatMini label="Accel" value={racer.accelStat} isSelected={isSelected} color="#386641" />
                            <StatMini label="Grip" value={racer.handlingStat} isSelected={isSelected} color="#6A994E" />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              </>
            )}

            {activeView === 'tracks' && (
              <section className="space-y-5">
                <div>
                  <h2 className="text-2xl font-display font-extrabold text-[#3D2B1F]">
                    Kitchen Championship Tracks
                  </h2>
                  <p className="text-sm text-[#5C4332] font-medium mt-0.5">
                    Faster rivals, tougher hazards, and bigger Saffron coin purses on every course.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-5">
                  {TRACKS.map((track) => {
                    const isSelected = progress.selectedTrack === track.id;
                    const best = progress.bestTimes[track.id];
                    return (
                      <div
                        key={track.id}
                        className={`rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 items-stretch border-[2.5px] border-[#3D2B1F] shadow-[5px_5px_0_#3D2B1F] ${
                          isSelected ? 'bg-[#EDAE49]/30' : 'bg-[#FAF4E4]'
                        }`}
                      >
                        <div className="md:col-span-5 bg-[#3D2B1F] aspect-video md:aspect-auto border-b-[2.5px] md:border-b-0 md:border-r-[2.5px] border-[#3D2B1F]">
                          <img
                            src={track.previewImage}
                            alt={track.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="md:col-span-7 p-6 flex flex-col justify-between gap-4">
                          <div>
                            <div className="text-xs text-[#386641] font-bold flex flex-wrap items-center gap-2">
                              <span>{track.difficulty}</span>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">{track.lengthMeters} meters</span>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#D1495B]">+{track.rewardBonus} Winner Bonus</span>
                            </div>
                            <h3 className="text-2xl font-display font-extrabold text-[#3D2B1F] mt-1">
                              {track.name}
                            </h3>
                            <p className="text-sm text-[#5C4332] font-medium mt-1">{track.subtitle}</p>
                            <div className="mt-3 text-xs text-[#5C4332]">
                              <span className="font-bold text-[#3D2B1F]">Hazards: </span>
                              {track.hazardNames.join(' · ')}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t-2 border-[#3D2B1F]/12">
                            <div className="text-xs text-[#5C4332] font-semibold flex items-center gap-1.5">
                              <Trophy className="w-4 h-4 text-[#C88926]" />
                              <span>Best Time:</span>
                              <span className="font-mono font-bold text-[#3D2B1F] tabular-nums">
                                {best ? formatRaceTime(best) : '--:--.--'}
                              </span>
                            </div>

                            <div className="flex items-center gap-2.5">
                              <button
                                type="button"
                                onClick={() => {
                                  handleSelectTrack(track.id);
                                  setActiveView('race');
                                }}
                                className="game-btn px-4 py-2 rounded-lg bg-[#F2E8CF] text-sm font-bold text-[#3D2B1F] hover:bg-[#E5D6B3] cursor-pointer whitespace-nowrap"
                              >
                                {isSelected ? 'Selected' : 'Select Track'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  handleSelectTrack(track.id);
                                  setLastResult(null);
                                  setRaceInstanceId((id) => id + 1);
                                  setGameState('PLAYING');
                                }}
                                className="game-btn px-4 py-2 rounded-lg bg-[#D1495B] text-[#FAF4E4] text-sm font-extrabold hover:bg-[#A93444] cursor-pointer whitespace-nowrap"
                              >
                                Race Now
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {activeView === 'pantry' && (
              <PantryUpgrades
                progress={progress}
                onBuyUpgrade={handleBuyUpgrade}
                onResetProgress={handleResetProgress}
              />
            )}

            {activeView === 'multiplayer' && (
              <MultiplayerLobby
                selectedRacer={progress.selectedRacer}
                selectedTrack={progress.selectedTrack}
                upgrades={progress.upgrades}
                room={mpRoom}
                playerId={mpPlayerId}
                connectionStatus={mpStatus}
                errorMessage={mpError}
                initialRoomCode={inviteCode}
                onSelectLocalRacer={handleSelectRacer}
                onSelectLocalTrack={handleSelectTrack}
                onClearError={() => {
                  setMpError(null);
                  multiplayerClient.clearError();
                }}
              />
            )}
          </div>
        )}
      </main>

      {/* Victory Podium Modal */}
      {gameState === 'RACE_RESULTS' && lastResult && (
        <VictoryModal
          result={lastResult}
          onRaceAgain={handleRaceAgain}
          onNextTrack={handleNextTrack}
          onBackToMenu={handleBackToMenu}
          isMultiplayer={isMultiplayerRace}
          isHost={Boolean(mpRoom && mpPlayerId && mpRoom.hostId === mpPlayerId)}
          localPlayerId={mpPlayerId}
          onReturnToLobby={handleReturnToLobby}
          onLeaveRoom={handleLeaveMpRoom}
        />
      )}
    </div>
  );
}

function StatMini({
  label,
  value,
  isSelected,
  color,
}: {
  label: string;
  value: number;
  isSelected: boolean;
  color: string;
}) {
  return (
    <div>
      <div className="flex items-center justify-between text-[#3D2B1F]/80 font-semibold mb-1">
        <span>{label}</span>
        <span className="font-mono font-bold text-[#3D2B1F] tabular-nums">{value}</span>
      </div>
      <div
        className={`h-2 rounded-sm border border-[#3D2B1F]/70 overflow-hidden ${
          isSelected ? 'bg-[#FAF4E4]' : 'bg-[#E5D6B3]'
        }`}
      >
        <div
          className="h-full"
          style={{ width: `${value * 10}%`, backgroundColor: color }}
        />
      </div>
    </div>
  );
}
