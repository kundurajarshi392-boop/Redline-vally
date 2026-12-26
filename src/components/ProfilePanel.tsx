import { Award, Car, Compass, Flag, Home, Receipt, Trophy, User, Wallet } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import { PHASE2_CARS } from '../data/phase2Content';
import { WORLD_TOKENS, FURNITURE_CATALOG } from '../data/phase3WorldContent';
import { getRankedBracketForPi } from '../data/phase5StoreContent';
import {
  countClearedCareerEvents,
  REGIONAL_CAREER_EVENTS,
} from '../data/phase6CareerContent';
import { STORY_MISSIONS } from '../data/phase7MissionsContent';
import { formatRaceTime } from '../utils/formatTime';

export function ProfilePanel() {
  const {
    save,
    authUser,
    cloudStatus,
    receipts,
    pendingSyncCount,
    getActiveRacer,
    getActiveEffectiveCar,
  } = useGameStore();

  const activeRacer = getActiveRacer();
  const activeCar = getActiveEffectiveCar();
  const bracket = getRankedBracketForPi(activeCar.pi);
  const careerCleared = countClearedCareerEvents(save.stats.careerMask);

  const trophies = [
    {
      id: 'first-win',
      title: 'Canyon Winner',
      desc: 'Win a circuit race',
      earned: save.stats.wins >= 1,
    },
    {
      id: 'veteran',
      title: '5-Race Veteran',
      desc: 'Finish 5 races',
      earned: save.stats.racesCompleted >= 5,
    },
    {
      id: 'collector',
      title: 'Garage Collector',
      desc: 'Own 3 or more cars',
      earned: save.ownedCarIds.length >= 3,
    },
    {
      id: 'explorer',
      title: 'Valley Explorer',
      desc: 'Collect 7+ world tokens',
      earned: save.collectedTokenIds.length >= 7,
    },
    {
      id: 'interior',
      title: 'Home Designer',
      desc: 'Own 4+ house furnishings',
      earned: save.ownedFurnitureIds.length >= 4,
    },
    {
      id: 'speed-demon',
      title: 'Sub-90s Club',
      desc: 'Set a Canyon lap under 1:30.00',
      earned: save.stats.bestLapMs !== null && save.stats.bestLapMs <= 90000,
    },
    {
      id: 'career-champion',
      title: 'Valley Champion',
      desc: 'Clear all 6 Career stages',
      earned: careerCleared >= REGIONAL_CAREER_EVENTS.length,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
            <User className="w-4 h-4 text-[#FF3B30]" />
            <span>Driver Profile</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {authUser
              ? `${authUser.displayName} · Cloud ${cloudStatus}`
              : `Guest Profile · Active Racer ${activeRacer.name}`}
          </p>
        </div>
        <div className="text-right">
          <div className="text-[11px] text-slate-400">Ranked Tier</div>
          <div className="text-xs font-semibold text-amber-400 uppercase">{bracket.id} Tier</div>
        </div>
      </div>

      {/* Career Numbers */}
      <div className="grid grid-cols-2 gap-2.5 text-xs">
        <div className="p-3 rounded-lg bg-[#121721] border border-white/8">
          <div className="text-slate-400 flex items-center gap-1.5">
            <Trophy className="w-3.5 h-3.5 text-amber-400" />
            <span>Career Stages</span>
          </div>
          <div className="font-mono-tabular text-base font-bold text-white mt-1">
            {careerCleared} / {REGIONAL_CAREER_EVENTS.length} Cleared
          </div>
        </div>
        <div className="p-3 rounded-lg bg-[#121721] border border-white/8">
          <div className="text-slate-400 flex items-center gap-1.5">
            <Car className="w-3.5 h-3.5 text-[#FF3B30]" />
            <span>Garage Fleet</span>
          </div>
          <div className="font-mono-tabular text-base font-bold text-white mt-1">
            {save.ownedCarIds.length} / {PHASE2_CARS.length} Cars
          </div>
        </div>
        <div className="p-3 rounded-lg bg-[#121721] border border-white/8">
          <div className="text-slate-400 flex items-center gap-1.5">
            <Compass className="w-3.5 h-3.5 text-amber-400" />
            <span>Open World Tokens</span>
          </div>
          <div className="font-mono-tabular text-base font-bold text-white mt-1">
            {save.collectedTokenIds.length} / {WORLD_TOKENS.length}
          </div>
        </div>
        <div className="p-3 rounded-lg bg-[#121721] border border-white/8">
          <div className="text-slate-400 flex items-center gap-1.5">
            <Home className="w-3.5 h-3.5 text-sky-400" />
            <span>House Furnishings</span>
          </div>
          <div className="font-mono-tabular text-base font-bold text-white mt-1">
            {save.ownedFurnitureIds.length} / {FURNITURE_CATALOG.length}
          </div>
        </div>
        <div className="p-3 rounded-lg bg-[#121721] border border-white/8">
          <div className="text-slate-400 flex items-center gap-1.5">
            <Flag className="w-3.5 h-3.5 text-violet-400" />
            <span>Story Contracts</span>
          </div>
          <div className="font-mono-tabular text-base font-bold text-white mt-1">
            {(save.completedStoryIds ?? []).length} / {STORY_MISSIONS.length} Cleared
          </div>
        </div>
        <div className="p-3 rounded-lg bg-[#121721] border border-white/8">
          <div className="text-slate-400 flex items-center gap-1.5">
            <Trophy className="w-3.5 h-3.5 text-amber-400" />
            <span>Best Canyon Lap</span>
          </div>
          <div className="font-mono-tabular text-base font-bold text-amber-400 mt-1">
            {formatRaceTime(save.stats.bestLapMs)}
          </div>
        </div>
      </div>

      {/* Trophy Cabinet */}
      <div className="space-y-2">
        <div className="text-xs font-semibold text-white flex items-center gap-1.5">
          <Award className="w-3.5 h-3.5 text-amber-400" />
          <span>
            Trophy Shelf ({trophies.filter((t) => t.earned).length}/{trophies.length})
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {trophies.map((t) => (
            <div
              key={t.id}
              className={`p-2.5 rounded-lg border text-xs ${
                t.earned
                  ? 'bg-amber-500/12 border-amber-400/40 text-white'
                  : 'bg-[#121721] border-white/8 text-slate-500'
              }`}
            >
              <div className="font-semibold">{t.title}</div>
              <div className="text-[11px] opacity-80 mt-0.5">{t.desc}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Offline Queue & Verified Receipts */}
      <div className="p-3 rounded-lg bg-[#121721] border border-white/8 space-y-2 text-xs">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-white flex items-center gap-1.5">
            <Receipt className="w-3.5 h-3.5 text-emerald-400" />
            <span>Verified Store Receipts</span>
          </span>
          <span className="text-[11px] text-slate-400 font-mono-tabular">
            Pending offline queue: {pendingSyncCount}
          </span>
        </div>

        {receipts.length === 0 ? (
          <div className="text-[11px] text-slate-400">
            No token pack purchases yet. Earn tokens in races or browse packs in the Store tab.
          </div>
        ) : (
          <div className="space-y-1.5">
            {receipts.slice(0, 5).map((r) => (
              <div
                key={r.orderId}
                className="flex items-center justify-between text-[11px] py-1 border-b border-white/5 last:border-0"
              >
                <span className="font-mono-tabular text-slate-300 truncate max-w-[180px]">
                  {r.orderId}
                </span>
                <span className="font-mono-tabular font-semibold text-amber-400">
                  +{r.tokensCredited.toLocaleString()} CR
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Recent Credit Ledger */}
      {(save.transactions ?? []).length > 0 && (
        <div className="p-3 rounded-lg bg-[#121721] border border-white/8 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-white flex items-center gap-1.5">
              <Wallet className="w-3.5 h-3.5 text-cyan-400" />
              <span>Recent Credit Activity</span>
            </span>
          </div>
          <div className="space-y-1.5">
            {(save.transactions ?? []).slice(0, 6).map((tx) => (
              <div
                key={tx.id}
                className="flex items-center justify-between text-[11px] py-1 border-b border-white/5 last:border-0"
              >
                <span className="text-slate-300 truncate max-w-[195px]">{tx.label}</span>
                <span
                  className={`font-mono-tabular font-semibold ${
                    tx.amount >= 0 ? 'text-emerald-400' : 'text-red-400'
                  }`}
                >
                  {tx.amount >= 0 ? '+' : ''}
                  {tx.amount.toLocaleString()} CR
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
