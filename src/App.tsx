import { useCallback, useEffect, useState } from 'react';
import { Coins, Flag, Play, Trophy, Volume2, VolumeX } from 'lucide-react';
import { soundEngine } from './audio/soundEngine';
import { PantryUpgrades } from './components/PantryUpgrades';
import { RacerThumbnail } from './components/RacerThumbnail';
import { RacingCanvas } from './components/RacingCanvas';
import { VictoryModal } from './components/VictoryModal';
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

  useEffect(() => {
    soundEngine.setMuted(progress.soundMuted);
    saveProgress(progress);
  }, [progress]);

  const selectedRacer = getRacerById(progress.selectedRacer);
  const selectedTrack = getTrackById(progress.selectedTrack);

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
    setLastResult(null);
    setGameState('TITLE_MENU');
  };

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900 flex flex-col">
      {/* Top Bar Contract: [Brand title] — [concise nav links] — [1 primary action] */}
      <header className="bg-white border-b border-stone-200">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={handleBackToMenu}
            className="text-xl font-display font-extrabold tracking-tight text-stone-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Snack Sprint
          </button>

          {gameState === 'TITLE_MENU' ? (
            <nav className="flex items-center gap-6 text-sm font-medium text-stone-600">
              <button
                type="button"
                onClick={() => setActiveView('race')}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                  activeView === 'race'
                    ? 'border-orange-600 text-stone-900 font-semibold'
                    : 'border-transparent hover:text-stone-900'
                }`}
              >
                Race Setup
              </button>
              <button
                type="button"
                onClick={() => setActiveView('tracks')}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                  activeView === 'tracks'
                    ? 'border-orange-600 text-stone-900 font-semibold'
                    : 'border-transparent hover:text-stone-900'
                }`}
              >
                Tracks
              </button>
              <button
                type="button"
                onClick={() => setActiveView('pantry')}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                  activeView === 'pantry'
                    ? 'border-orange-600 text-stone-900 font-semibold'
                    : 'border-transparent hover:text-stone-900'
                }`}
              >
                Pantry Upgrades
              </button>
            </nav>
          ) : (
            <div className="text-sm text-stone-600 font-medium hidden sm:flex items-center gap-2">
              <span>{selectedRacer.name}</span>
              <span aria-hidden="true">·</span>
              <span>{selectedTrack.name}</span>
            </div>
          )}

          <div className="flex items-center gap-3 shrink-0">
            {gameState === 'TITLE_MENU' ? (
              <button
                type="button"
                onClick={handleStartRace}
                className="px-5 py-2 text-sm font-semibold text-white bg-orange-600 rounded-lg hover:bg-orange-500 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Play className="w-4 h-4 fill-current" /> Start Race
              </button>
            ) : (
              <button
                type="button"
                onClick={handleBackToMenu}
                className="px-4 py-2 text-sm font-semibold text-stone-700 bg-stone-100 rounded-lg hover:bg-stone-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Exit Race
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {gameState === 'PLAYING' || gameState === 'RACE_RESULTS' ? (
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
        ) : (
          <div className="space-y-8">
            {/* Compact Status & Summary Banner */}
            <section className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-7 space-y-4">
                <div className="text-xs font-semibold text-stone-500 flex flex-wrap items-center gap-2">
                  <span>Food Grand Prix</span>
                  <span aria-hidden="true">·</span>
                  <span>{progress.wins} Wins</span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-amber-700 font-bold tabular-nums">
                    <Coins className="w-3.5 h-3.5 text-amber-500" />
                    {progress.coins} Coins
                  </span>
                </div>

                <h1 className="text-3xl sm:text-4xl font-display font-extrabold text-stone-900 tracking-tight text-balance">
                  Pick your snack racer and hit the kitchen track
                </h1>

                <p className="text-base text-stone-600 max-w-xl leading-relaxed">
                  Steer across four lanes, dodge ketchup spills and rolling forks, collect golden coins, and fire your hot-sauce turbo to cross the finish line first.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={handleStartRace}
                    className="px-6 py-3 rounded-lg bg-orange-600 text-white font-semibold text-sm hover:bg-orange-500 transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap shadow-xs"
                  >
                    <Flag className="w-4 h-4" /> Race {selectedTrack.name}
                  </button>

                  <button
                    type="button"
                    onClick={toggleSound}
                    className="px-4 py-3 rounded-lg border border-stone-200 bg-stone-50 text-stone-700 font-semibold text-sm hover:bg-stone-100 transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap"
                  >
                    {progress.soundMuted ? (
                      <>
                        <VolumeX className="w-4 h-4" /> Sound Off
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-4 h-4" /> Sound On
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Active Racer & Track Spotlight */}
              <div className="lg:col-span-5 bg-stone-50 border border-stone-200 rounded-xl p-5 flex items-center justify-between gap-4">
                <div className="space-y-1.5 min-w-0">
                  <div className="text-xs font-semibold text-stone-500">Ready on the Grid</div>
                  <div className="text-xl font-display font-bold text-stone-900 truncate">
                    {selectedRacer.name}
                  </div>
                  <div className="text-xs text-stone-600">{selectedRacer.tagline}</div>
                  <div className="pt-2 text-xs text-stone-500 font-medium">
                    Track: <span className="text-stone-800 font-semibold">{selectedTrack.name}</span>
                  </div>
                </div>
                <div className="shrink-0 bg-white border border-stone-200 rounded-xl p-2">
                  <RacerThumbnail racerId={selectedRacer.id} size={110} />
                </div>
              </div>
            </section>

            {activeView === 'race' && (
              <div className="space-y-8">
                {/* 1. Choose Your Food Racer */}
                <section>
                  <div className="flex items-baseline justify-between gap-4 mb-4">
                    <h2 className="text-xl font-display font-bold text-stone-900">
                      01. Choose Your Food Racer
                    </h2>
                    <span className="text-xs text-stone-500">6 playable snacks</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {RACERS.map((racer) => {
                      const isSelected = progress.selectedRacer === racer.id;
                      return (
                        <button
                          key={racer.id}
                          type="button"
                          onClick={() => handleSelectRacer(racer.id)}
                          className={`text-left rounded-xl p-4 border transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                            isSelected
                              ? 'bg-amber-50/70 border-orange-500 ring-2 ring-orange-500/20'
                              : 'bg-white border-stone-200 hover:border-stone-300'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <h3 className="text-base font-display font-bold text-stone-900">
                                {racer.name}
                              </h3>
                              <p className="text-xs text-stone-600 mt-0.5">{racer.tagline}</p>
                            </div>
                            <RacerThumbnail racerId={racer.id} size={78} className="shrink-0" />
                          </div>

                          {/* Stat Bars */}
                          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-stone-100 text-xs">
                            <StatMini label="Speed" value={racer.speedStat} />
                            <StatMini label="Accel" value={racer.accelStat} />
                            <StatMini label="Grip" value={racer.handlingStat} />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* 2. Choose Your Race Track */}
                <section>
                  <div className="flex items-baseline justify-between gap-4 mb-4">
                    <h2 className="text-xl font-display font-bold text-stone-900">
                      02. Choose Your Race Track
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveView('tracks')}
                      className="text-xs font-semibold text-orange-700 hover:underline cursor-pointer"
                    >
                      View Track Details
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                    {TRACKS.map((track) => {
                      const isSelected = progress.selectedTrack === track.id;
                      const best = progress.bestTimes[track.id];
                      return (
                        <button
                          key={track.id}
                          type="button"
                          onClick={() => handleSelectTrack(track.id)}
                          className={`text-left rounded-xl overflow-hidden border transition-all cursor-pointer flex flex-col ${
                            isSelected
                              ? 'bg-white border-orange-500 ring-2 ring-orange-500/20'
                              : 'bg-white border-stone-200 hover:border-stone-300'
                          }`}
                        >
                          <div className="aspect-video w-full bg-stone-200 overflow-hidden relative">
                            <img
                              src={track.previewImage}
                              alt={track.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-stone-950/60 via-transparent to-transparent" />
                            <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-xs text-white font-semibold">
                              <span>{track.difficulty}</span>
                              <span className="tabular-nums">{track.lengthMeters} m</span>
                            </div>
                          </div>

                          <div className="p-4 flex-1 flex flex-col justify-between gap-2">
                            <div>
                              <h3 className="text-base font-display font-bold text-stone-900">
                                {track.name}
                              </h3>
                              <p className="text-xs text-stone-600 mt-0.5">{track.subtitle}</p>
                            </div>

                            <div className="pt-2 border-t border-stone-100 flex items-center justify-between text-xs text-stone-500">
                              <span>Prize: +{track.rewardBonus} Coins</span>
                              <span className="font-mono tabular-nums text-stone-700 font-semibold">
                                {best ? `Best ${formatRaceTime(best)}` : 'No Record'}
                              </span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              </div>
            )}

            {activeView === 'tracks' && (
              <section className="space-y-5">
                <div>
                  <h2 className="text-2xl font-display font-bold text-stone-900">
                    Kitchen Championship Tracks
                  </h2>
                  <p className="text-sm text-stone-600 mt-1">
                    Each track introduces faster rivals, unique hazards, and bigger coin rewards.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-5">
                  {TRACKS.map((track) => {
                    const isSelected = progress.selectedTrack === track.id;
                    const best = progress.bestTimes[track.id];
                    return (
                      <div
                        key={track.id}
                        className={`bg-white border rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 items-stretch ${
                          isSelected ? 'border-orange-500 ring-2 ring-orange-500/20' : 'border-stone-200'
                        }`}
                      >
                        <div className="md:col-span-5 bg-stone-200 aspect-video md:aspect-auto">
                          <img
                            src={track.previewImage}
                            alt={track.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="md:col-span-7 p-6 flex flex-col justify-between gap-4">
                          <div>
                            <div className="text-xs text-stone-500 font-medium flex items-center gap-2">
                              <span>{track.difficulty} Difficulty</span>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">{track.lengthMeters} meters</span>
                              <span aria-hidden="true">·</span>
                              <span>+{track.rewardBonus} Winner Bonus</span>
                            </div>
                            <h3 className="text-2xl font-display font-bold text-stone-900 mt-1">
                              {track.name}
                            </h3>
                            <p className="text-sm text-stone-600 mt-1">{track.subtitle}</p>
                            <div className="mt-3 text-xs text-stone-600">
                              <span className="font-semibold text-stone-800">Track Hazards: </span>
                              {track.hazardNames.join(' · ')}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-stone-100">
                            <div className="text-xs text-stone-600 flex items-center gap-1.5">
                              <Trophy className="w-4 h-4 text-amber-500" />
                              <span>Best Time:</span>
                              <span className="font-mono font-bold text-stone-900 tabular-nums">
                                {best ? formatRaceTime(best) : '--:--.--'}
                              </span>
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  handleSelectTrack(track.id);
                                  setActiveView('race');
                                }}
                                className="px-4 py-2 rounded-lg border border-stone-200 text-sm font-semibold text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer whitespace-nowrap"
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
                                className="px-4 py-2 rounded-lg bg-orange-600 text-white text-sm font-semibold hover:bg-orange-500 transition-colors cursor-pointer whitespace-nowrap"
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
        />
      )}
    </div>
  );
}

function StatMini({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <div className="flex items-center justify-between text-stone-500 mb-1">
        <span>{label}</span>
        <span className="font-mono font-semibold text-stone-800 tabular-nums">{value}</span>
      </div>
      <div className="h-1.5 bg-stone-100 rounded-full overflow-hidden">
        <div
          className="h-full bg-orange-500 rounded-full"
          style={{ width: `${value * 10}%` }}
        />
      </div>
    </div>
  );
}
