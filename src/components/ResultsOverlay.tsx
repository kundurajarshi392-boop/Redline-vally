import { Trophy, RotateCcw, Wrench } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import { REGIONAL_CAREER_EVENTS } from '../data/phase6CareerContent';
import { formatRaceTime } from '../utils/formatTime';

interface ResultsOverlayProps {
  onRaceAgain: () => void;
  onBackToGarage: () => void;
}

export function ResultsOverlay({ onRaceAgain, onBackToGarage }: ResultsOverlayProps) {
  const { telemetry, lastReward, save, playMode, raceMode, selectedEventId } = useGameStore();
  const playerStanding = telemetry.standings.find((s) => s.isPlayer);
  const pos = playerStanding?.position ?? telemetry.position;
  const leaderTime = telemetry.standings[0]?.finishTimeMs ?? telemetry.raceTimeMs;
  const isTimeTrial = playMode === 'race' && raceMode === 'time_trial';
  const careerEvt = REGIONAL_CAREER_EVENTS.find((e) => e.id === selectedEventId);

  const headerSubtitle = isTimeTrial
    ? 'Redline Canyon Circuit · Time Trial Finished'
    : playMode === 'race' && raceMode === 'career' && careerEvt
      ? `${careerEvt.name} · Career Championship`
      : 'Redline Canyon Circuit · Finished';

  return (
    <div className="absolute inset-0 z-30 bg-[#090B0F]/86 flex items-start sm:items-center justify-center pt-safe pb-safe px-safe sm:p-4 overflow-y-auto mobile-scroll">
      <div className="my-auto w-full max-w-xl bg-[#11151C] border border-white/12 rounded-xl p-4 sm:p-6 space-y-4 sm:space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-medium text-slate-400 truncate">{headerSubtitle}</div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white mt-0.5">
              {isTimeTrial
                ? 'Time Trial Complete'
                : pos === 1
                  ? '1st Place Victory'
                  : `Finished P${pos}`}
            </h2>
          </div>
          <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-lg bg-[#FF3B30]/15 border border-[#FF3B30]/40 flex items-center justify-center shrink-0">
            <Trophy className="w-5 h-5 sm:w-6 sm:h-6 text-[#FF3B30]" />
          </div>
        </div>

        {/* Standings Table */}
        <div className="border border-white/10 rounded-lg overflow-x-auto mobile-scroll-x">
          <table className="w-full min-w-[340px] text-left text-xs sm:text-sm">
            <thead className="bg-[#171C26] text-xs text-slate-400">
              <tr>
                <th className="py-2.5 px-3 font-medium">Pos</th>
                <th className="py-2.5 px-3 font-medium">Driver</th>
                <th className="py-2.5 px-3 font-medium text-right">Best Lap</th>
                <th className="py-2.5 px-3 font-medium text-right">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/8">
              {telemetry.standings.map((row) => {
                const gapMs =
                  row.position === 1 || row.finishTimeMs === null
                    ? 0
                    : Math.max(0, row.finishTimeMs - leaderTime);
                return (
                  <tr
                    key={row.id}
                    className={row.isPlayer ? 'bg-[#FF3B30]/12 text-white font-semibold' : 'text-slate-300'}
                  >
                    <td className="py-2.5 px-3 font-display tabular-nums">P{row.position}</td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: row.color }}
                        />
                        <div>
                          <div>{row.name}</div>
                          <div className="text-[11px] text-slate-400 font-normal">
                            {row.carName}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-mono-tabular text-right text-xs">
                      {formatRaceTime(row.bestLapMs)}
                    </td>
                    <td className="py-2.5 px-3 font-mono-tabular text-right text-xs">
                      {row.position === 1
                        ? formatRaceTime(row.finishTimeMs)
                        : `+${(gapMs / 1000).toFixed(2)}s`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Token Earnings Breakdown */}
        {lastReward && (
          <div className="bg-[#151B25] border border-amber-500/25 rounded-lg p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-amber-400">
                {lastReward.careerFirstClearBonus
                  ? 'Tokens Earned · Stage First Clear!'
                  : 'Tokens Earned'}
              </span>
              <span className="font-mono-tabular text-lg font-bold text-amber-400">
                +{lastReward.totalEarned} CR
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs text-slate-300 pt-1">
              <div>
                <span className="text-slate-400 block">
                  {lastReward.raceMode === 'time_trial' ? 'Hot-Lap' : `Finish P${lastReward.position}`}
                </span>
                <span className="font-mono-tabular">+{lastReward.baseTokens}</span>
              </div>
              <div>
                <span className="text-slate-400 block">
                  {lastReward.careerFirstClearBonus ? 'Stage Clear' : 'Difficulty'}
                </span>
                <span className="font-mono-tabular text-emerald-400">
                  {lastReward.careerFirstClearBonus
                    ? `+${lastReward.careerFirstClearBonus}`
                    : lastReward.difficultyBonus >= 0
                      ? `+${lastReward.difficultyBonus}`
                      : lastReward.difficultyBonus}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">Drift Bonus</span>
                <span className="font-mono-tabular">+{lastReward.driftBonus}</span>
              </div>
              <div>
                <span className="text-slate-400 block">Balance</span>
                <span className="font-mono-tabular text-white font-semibold">
                  {save.tokens.toLocaleString()} CR
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Driver Session Summary */}
        <div className="grid grid-cols-3 gap-3 text-center bg-[#161B24] rounded-lg p-3.5 border border-white/8">
          <div>
            <div className="text-xs text-slate-400">Best Lap</div>
            <div className="font-mono-tabular text-base font-bold text-white mt-0.5">
              {formatRaceTime(telemetry.bestLapMs)}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Top Speed</div>
            <div className="font-mono-tabular text-base font-bold text-white mt-0.5">
              {telemetry.topSpeedReachedKmh} km/h
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Drift Distance</div>
            <div className="font-mono-tabular text-base font-bold text-white mt-0.5">
              {telemetry.driftDistanceM} m
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 pt-1">
          <button
            type="button"
            onClick={onBackToGarage}
            className="min-h-[44px] py-2.5 px-3 sm:px-4 rounded-lg bg-[#1A202B] hover:bg-[#232B39] text-slate-200 font-medium text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Wrench className="w-4 h-4 shrink-0" />
            <span>Back to Garage</span>
          </button>
          <button
            type="button"
            onClick={onRaceAgain}
            className="min-h-[44px] py-2.5 px-3 sm:px-4 rounded-lg bg-[#FF3B30] hover:bg-[#E02E24] text-white font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4 shrink-0" />
            <span>Race Again</span>
          </button>
        </div>
      </div>
    </div>
  );
}
