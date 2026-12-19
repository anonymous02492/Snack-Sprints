import { Coins, Medal, RotateCcw, Trophy, ArrowRight } from 'lucide-react';
import { formatRaceTime, getTrackById, TRACKS } from '../data/gameData';
import { RaceResult, TrackId } from '../types/game';
import { RacerThumbnail } from './RacerThumbnail';

interface VictoryModalProps {
  result: RaceResult;
  onRaceAgain: () => void;
  onNextTrack: (nextTrackId: TrackId) => void;
  onBackToMenu: () => void;
}

export function VictoryModal({
  result,
  onRaceAgain,
  onNextTrack,
  onBackToMenu,
}: VictoryModalProps) {
  const track = getTrackById(result.trackId);
  const currentIdx = TRACKS.findIndex((t) => t.id === result.trackId);
  const nextTrack = TRACKS[(currentIdx + 1) % TRACKS.length];
  const isWinner = result.playerPosition === 1;
  const totalCoinsEarned = result.coinsCollected + result.prizeCoins;

  const headline =
    result.playerPosition === 1
      ? 'First Place Finish!'
      : result.playerPosition === 2
      ? 'Second Place Podium!'
      : result.playerPosition === 3
      ? 'Third Place Finish!'
      : 'Race Complete!';

  return (
    <div className="fixed inset-0 z-50 bg-stone-950/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-stone-200 rounded-2xl max-w-xl w-full p-6 sm:p-8 shadow-2xl">
        {/* Header Celebration */}
        <div className="flex items-start justify-between gap-4 pb-5 border-b border-stone-200">
          <div>
            <div className="text-xs font-semibold text-stone-500 flex items-center gap-2">
              <span>{track.name}</span>
              {result.isNewRecord && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-emerald-700 font-bold">New Track Record</span>
                </>
              )}
            </div>
            <h2 className="text-3xl font-display font-extrabold text-stone-900 mt-1">
              {headline}
            </h2>
          </div>

          <div
            className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${
              isWinner
                ? 'bg-amber-100 text-amber-600'
                : 'bg-stone-100 text-stone-600'
            }`}
          >
            {isWinner ? <Trophy className="w-6 h-6" /> : <Medal className="w-6 h-6" />}
          </div>
        </div>

        {/* Reward Summary Strip */}
        <div className="grid grid-cols-3 gap-4 py-4 border-b border-stone-200">
          <div>
            <div className="text-xs text-stone-500 font-medium">Your Time</div>
            <div className="text-lg font-mono font-bold text-stone-900 tabular-nums mt-0.5">
              {formatRaceTime(result.playerTimeMs)}
            </div>
          </div>
          <div>
            <div className="text-xs text-stone-500 font-medium">Track Coins</div>
            <div className="text-lg font-mono font-bold text-stone-900 tabular-nums mt-0.5">
              +{result.coinsCollected}
            </div>
          </div>
          <div>
            <div className="text-xs text-stone-500 font-medium">Total Earned</div>
            <div className="text-lg font-mono font-bold text-amber-600 tabular-nums mt-0.5 flex items-center gap-1">
              <Coins className="w-4 h-4 text-amber-500" />
              +{totalCoinsEarned}
            </div>
          </div>
        </div>

        {/* Final Standings Table */}
        <div className="py-4">
          <div className="text-xs font-semibold text-stone-500 mb-2.5">
            Final Standings
          </div>
          <div className="divide-y divide-stone-100 border border-stone-200 rounded-xl overflow-hidden">
            {result.standings.map((entry) => (
              <div
                key={entry.racerId}
                className={`flex items-center justify-between px-4 py-2.5 ${
                  entry.isPlayer ? 'bg-amber-50/70' : 'bg-white'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-6 text-sm font-mono font-bold tabular-nums ${
                      entry.position === 1 ? 'text-amber-600' : 'text-stone-500'
                    }`}
                  >
                    #{entry.position}
                  </span>
                  <RacerThumbnail racerId={entry.racerId} size={46} className="shrink-0" />
                  <div className="truncate">
                    <span className="text-sm font-semibold text-stone-900">
                      {entry.name}
                    </span>
                    {entry.isPlayer && (
                      <span className="ml-2 text-xs font-semibold text-orange-700">
                        You
                      </span>
                    )}
                  </div>
                </div>
                <div className="text-sm font-mono font-semibold text-stone-700 tabular-nums shrink-0">
                  {formatRaceTime(entry.finishTimeMs)}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <button
            type="button"
            onClick={onBackToMenu}
            className="px-4 py-2.5 rounded-lg text-sm font-semibold text-stone-600 hover:bg-stone-100 transition-colors cursor-pointer whitespace-nowrap"
          >
            Back to Garage
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onRaceAgain}
              className="px-4 py-2.5 rounded-lg border border-stone-300 bg-white text-stone-800 text-sm font-semibold hover:bg-stone-50 transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" /> Race Again
            </button>
            <button
              type="button"
              onClick={() => onNextTrack(nextTrack.id)}
              className="px-5 py-2.5 rounded-lg bg-orange-600 text-white text-sm font-semibold hover:bg-orange-500 transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-xs"
            >
              Next: {nextTrack.name} <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
