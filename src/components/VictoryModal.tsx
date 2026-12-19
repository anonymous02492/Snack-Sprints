import { Coins, Medal, RotateCcw, Trophy, ArrowRight } from 'lucide-react';
import { formatRaceTime, getTrackById, TRACKS } from '../data/gameData';
import { RaceResult, TrackId } from '../types/game';
import { RacerThumbnail } from './RacerThumbnail';

interface VictoryModalProps {
  result: RaceResult;
  onRaceAgain: () => void;
  onNextTrack: (nextTrackId: TrackId) => void;
  onBackToMenu: () => void;
  isMultiplayer?: boolean;
  isHost?: boolean;
  localPlayerId?: string | null;
  onReturnToLobby?: () => void;
  onLeaveRoom?: () => void;
}

export function VictoryModal({
  result,
  onRaceAgain,
  onNextTrack,
  onBackToMenu,
  isMultiplayer = false,
  isHost = false,
  localPlayerId = null,
  onReturnToLobby,
  onLeaveRoom,
}: VictoryModalProps) {
  const track = getTrackById(result.trackId);
  const currentIdx = TRACKS.findIndex((t) => t.id === result.trackId);
  const nextTrack = TRACKS[(currentIdx + 1) % TRACKS.length];
  const isWinner = result.playerPosition === 1;
  const totalCoinsEarned = result.coinsCollected + result.prizeCoins;

  const headline =
    result.playerPosition === 1
      ? 'First Place Victory!'
      : result.playerPosition === 2
      ? 'Second Place Podium!'
      : result.playerPosition === 3
      ? 'Third Place Finish!'
      : 'Race Complete!';

  return (
    <div className="fixed inset-0 z-50 bg-[#3D2B1F]/75 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-[#F2E8CF] border-[3px] border-[#3D2B1F] shadow-[8px_8px_0_#3D2B1F] rounded-2xl max-w-xl w-full overflow-hidden">
        {/* Deep Forest Arcade Banner */}
        <div className="bg-[#386641] text-[#F2E8CF] px-6 py-5 flex items-center justify-between gap-4 border-b-[3px] border-[#3D2B1F]">
          <div>
            <div className="text-xs font-semibold text-[#F2E8CF]/85 flex items-center gap-2">
              <span>{track.name}</span>
              {result.isNewRecord && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#EDAE49] font-extrabold">New Track Record</span>
                </>
              )}
            </div>
            <h2 className="text-3xl font-display font-extrabold text-[#FAF4E4] mt-0.5 tracking-tight">
              {headline}
            </h2>
          </div>

          <div
            className={`w-13 h-13 rounded-xl border-2 border-[#3D2B1F] shadow-[3px_3px_0_#3D2B1F] flex items-center justify-center shrink-0 ${
              isWinner
                ? 'bg-[#EDAE49] text-[#3D2B1F]'
                : 'bg-[#FAF4E4] text-[#3D2B1F]'
            }`}
          >
            {isWinner ? <Trophy className="w-7 h-7" /> : <Medal className="w-7 h-7" />}
          </div>
        </div>

        <div className="checkered-stripe" aria-hidden="true" />

        <div className="p-6">
          {/* Reward Summary Strip */}
          <div className="grid grid-cols-3 gap-3 mb-5">
            <div className="game-panel-sm rounded-xl p-3 text-center">
              <div className="text-[11px] text-[#5C4332] font-semibold">Your Time</div>
              <div className="text-lg font-mono font-bold text-[#3D2B1F] tabular-nums mt-0.5">
                {formatRaceTime(result.playerTimeMs)}
              </div>
            </div>
            <div className="game-panel-sm rounded-xl p-3 text-center">
              <div className="text-[11px] text-[#5C4332] font-semibold">Track Coins</div>
              <div className="text-lg font-mono font-bold text-[#6A994E] tabular-nums mt-0.5">
                +{result.coinsCollected}
              </div>
            </div>
            <div className="bg-[#EDAE49] border-2 border-[#3D2B1F] shadow-[3px_3px_0_#3D2B1F] rounded-xl p-3 text-center">
              <div className="text-[11px] text-[#3D2B1F]/80 font-bold">Total Earned</div>
              <div className="text-lg font-mono font-extrabold text-[#3D2B1F] tabular-nums mt-0.5 flex items-center justify-center gap-1">
                <Coins className="w-4 h-4 text-[#3D2B1F]" />
                +{totalCoinsEarned}
              </div>
            </div>
          </div>

          {/* Final Standings Table */}
          <div className="mb-5">
            <div className="text-xs font-bold text-[#5C4332] mb-2">
              Final Standings
            </div>
            <div className="border-2 border-[#3D2B1F] rounded-xl overflow-hidden divide-y-2 divide-[#3D2B1F]/15 bg-[#FAF4E4]">
              {result.standings.map((entry) => {
                const isSelf = isMultiplayer
                  ? Boolean(localPlayerId && entry.playerId === localPlayerId)
                  : entry.isPlayer;
                const rowKey = entry.playerId ?? `${entry.racerId}-${entry.position}`;
                return (
                  <div
                    key={rowKey}
                    className={`flex items-center justify-between px-4 py-2 ${
                      isSelf ? 'bg-[#EDAE49]/35' : 'bg-[#FAF4E4]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-7 text-sm font-mono font-extrabold tabular-nums ${
                          entry.position === 1 ? 'text-[#D1495B]' : 'text-[#5C4332]'
                        }`}
                      >
                        #{entry.position}
                      </span>
                      <RacerThumbnail racerId={entry.racerId} size={46} className="shrink-0" />
                      <div className="truncate">
                        <span className="text-sm font-bold text-[#3D2B1F]">
                          {entry.name}
                        </span>
                        {isSelf && (
                          <span className="ml-2 text-xs font-extrabold text-[#D1495B]">
                            You
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-sm font-mono font-bold text-[#3D2B1F] tabular-nums shrink-0">
                      {formatRaceTime(entry.finishTimeMs)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Action Buttons */}
          {isMultiplayer ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={onLeaveRoom ?? onBackToMenu}
                className="px-4 py-2.5 rounded-lg text-sm font-bold text-[#3D2B1F] hover:bg-[#E5D6B3] transition-colors cursor-pointer whitespace-nowrap"
              >
                Leave Room
              </button>

              {isHost ? (
                <button
                  type="button"
                  onClick={onReturnToLobby}
                  className="game-btn px-5 py-2.5 rounded-lg bg-[#D1495B] text-[#FAF4E4] text-sm font-extrabold hover:bg-[#A93444] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-4 h-4" /> Return to Lobby
                </button>
              ) : (
                <div className="text-sm font-bold text-[#5C4332]">
                  Waiting for host to return to lobby...
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={onBackToMenu}
                className="px-4 py-2.5 rounded-lg text-sm font-bold text-[#3D2B1F] hover:bg-[#E5D6B3] transition-colors cursor-pointer whitespace-nowrap"
              >
                Back to Garage
              </button>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onRaceAgain}
                  className="game-btn px-4 py-2.5 rounded-lg bg-[#FAF4E4] text-[#3D2B1F] text-sm font-bold hover:bg-[#E5D6B3] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-4 h-4" /> Race Again
                </button>
                <button
                  type="button"
                  onClick={() => onNextTrack(nextTrack.id)}
                  className="game-btn px-5 py-2.5 rounded-lg bg-[#D1495B] text-[#FAF4E4] text-sm font-extrabold hover:bg-[#A93444] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  Next: {nextTrack.name} <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
