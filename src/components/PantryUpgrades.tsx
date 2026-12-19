import { Coins, Flame, Gauge, ShieldCheck, Trophy } from 'lucide-react';
import { formatRaceTime, TRACKS, UPGRADE_INFO } from '../data/gameData';
import { PlayerProgress, UpgradeLevels } from '../types/game';

interface PantryUpgradesProps {
  progress: PlayerProgress;
  onBuyUpgrade: (key: keyof UpgradeLevels) => void;
  onResetProgress: () => void;
}

export function PantryUpgrades({
  progress,
  onBuyUpgrade,
  onResetProgress,
}: PantryUpgradesProps) {
  const icons: Record<keyof UpgradeLevels, typeof Gauge> = {
    engine: Gauge,
    turbo: Flame,
    handling: ShieldCheck,
  };

  return (
    <div className="space-y-8">
      {/* Upgrades Section */}
      <section>
        <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
          <div>
            <h2 className="text-2xl font-display font-extrabold text-[#3D2B1F]">
              Pantry Tune-Up Workshop
            </h2>
            <p className="text-sm text-[#5C4332] font-medium mt-0.5">
              Upgrade every food racer with coins won on the track.
            </p>
          </div>
          <div className="bg-[#EDAE49] border-2 border-[#3D2B1F] shadow-[3px_3px_0_#3D2B1F] rounded-lg px-3.5 py-1.5 text-sm font-extrabold text-[#3D2B1F] flex items-center gap-1.5 tabular-nums">
            <Coins className="w-4 h-4 text-[#3D2B1F]" />
            <span>{progress.coins} Coins</span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {UPGRADE_INFO.map((item) => {
            const level = progress.upgrades[item.key];
            const maxLevel = item.costs.length;
            const isMaxed = level >= maxLevel;
            const nextCost = isMaxed ? 0 : item.costs[level];
            const canAfford = !isMaxed && progress.coins >= nextCost;
            const Icon = icons[item.key];

            return (
              <div
                key={item.key}
                className="game-panel rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <div className="w-11 h-11 rounded-lg bg-[#386641] text-[#EDAE49] border-2 border-[#3D2B1F] flex items-center justify-center">
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-mono font-bold text-[#3D2B1F] tabular-nums">
                      Lv. {level} / {maxLevel}
                    </span>
                  </div>

                  <h3 className="text-lg font-display font-extrabold text-[#3D2B1F] mt-3.5">
                    {item.label}
                  </h3>
                  <p className="text-sm text-[#5C4332] mt-1 leading-relaxed">
                    {item.description}
                  </p>

                  {/* Level Bar */}
                  <div className="grid grid-cols-4 gap-1.5 mt-4">
                    {item.costs.map((_, idx) => (
                      <div
                        key={idx}
                        className={`h-2.5 rounded-sm border border-[#3D2B1F] ${
                          idx < level ? 'bg-[#6A994E]' : 'bg-[#E5D6B3]'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isMaxed || !canAfford}
                  onClick={() => onBuyUpgrade(item.key)}
                  className={`w-full py-2.5 px-4 rounded-lg text-sm font-extrabold whitespace-nowrap ${
                    isMaxed
                      ? 'bg-[#E5D6B3] text-[#5C4332] border-2 border-[#3D2B1F]/40 cursor-default'
                      : canAfford
                      ? 'game-btn bg-[#D1495B] text-[#FAF4E4] hover:bg-[#A93444] cursor-pointer'
                      : 'bg-[#E5D6B3] text-[#3D2B1F]/45 border-2 border-[#3D2B1F]/30 cursor-not-allowed'
                  }`}
                >
                  {isMaxed ? 'Maxed Out' : `Upgrade · ${nextCost} Coins`}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Track Records & Stats */}
      <section className="pt-6 border-t-2 border-[#3D2B1F]/15">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div>
            <h2 className="text-xl font-display font-extrabold text-[#3D2B1F]">
              Track Records
            </h2>
            <p className="text-sm text-[#5C4332] font-medium mt-0.5 tabular-nums">
              {progress.racesCompleted} Races · {progress.wins} Wins
            </p>
          </div>

          <button
            type="button"
            onClick={onResetProgress}
            className="game-btn px-3.5 py-2 rounded-lg text-xs font-bold text-[#3D2B1F] bg-[#FAF4E4] hover:bg-[#E5D6B3] cursor-pointer whitespace-nowrap"
          >
            Reset Save Data
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {TRACKS.map((track) => {
            const best = progress.bestTimes[track.id];
            return (
              <div
                key={track.id}
                className="game-panel-sm rounded-xl p-4 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="text-sm font-extrabold text-[#3D2B1F]">{track.name}</div>
                  <div className="text-xs text-[#5C4332] font-medium mt-0.5">
                    {track.difficulty} · {track.lengthMeters} m
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-[#5C4332] font-semibold flex items-center justify-end gap-1">
                    <Trophy className="w-3.5 h-3.5 text-[#C88926]" /> Best
                  </div>
                  <div className="text-sm font-mono font-bold text-[#3D2B1F] tabular-nums mt-0.5">
                    {best ? formatRaceTime(best) : '--:--.--'}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
