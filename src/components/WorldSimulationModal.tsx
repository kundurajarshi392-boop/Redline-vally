import { useState } from 'react';
import {
  Building2,
  Bus,
  Globe,
  Hammer,
  Navigation,
  Package,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import { WORLD_BUSINESSES, WORLD_ZONES } from '../data/phase3WorldContent';
import { BUSINESS_SCHEDULE_BY_ID, VALLEY_TRANSIT_STOPS } from '../data/worldInfinityData';

type WorldTabId = 'pulse' | 'economy' | 'citizens' | 'transit';

interface WorldSimulationModalProps {
  initialTab?: WorldTabId;
  onClose: () => void;
  onFastTravel: (x: number, z: number) => void;
  onBoardTransitBus: (stopId: string) => boolean;
}

const SEASON_LABEL: Record<string, string> = {
  spring: 'Spring',
  summer: 'Summer',
  autumn: 'Autumn',
  winter: 'Winter',
};

const STAGE_LABELS = [
  'Stage 1/4 · Site Excavation',
  'Stage 2/4 · Steel Rigging & Crane',
  'Stage 3/4 · Cladding & Core',
  'Stage 4/4 · Open Landmark',
];

export function WorldSimulationModal({
  initialTab = 'pulse',
  onClose,
  onFastTravel,
  onBoardTransitBus,
}: WorldSimulationModalProps) {
  const [tab, setTab] = useState<WorldTabId>(initialTab);
  const {
    save,
    worldTelemetry,
    getWorldSimulation,
    buyWholesaleFreight,
    sellWholesaleFreight,
    investInBusiness,
    fundConstructionProject,
  } = useGameStore();

  const sim = getWorldSimulation();
  const dayNum = Math.floor(sim.worldDay);
  const openCount = Object.values(sim.businesses).filter((b) => b.isOpenNow).length;

  return (
    <div className="absolute inset-0 z-30 bg-[#090B0F]/82 flex items-center justify-center pt-safe pb-safe px-safe md:p-6">
      <div className="w-full max-w-4xl max-h-[92dvh] bg-[#10151E] border border-white/12 rounded-xl flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-[#162030] border border-cyan-400/25 flex items-center justify-center shrink-0">
              <Globe className="w-5 h-5 text-cyan-400" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-400 truncate font-mono-tabular">
                Day {dayNum} · {SEASON_LABEL[sim.season] || sim.season} · Economy {sim.economyHealth}% ·{' '}
                {openCount}/{WORLD_BUSINESSES.length} Open
              </div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-white truncate">
                Living Valley Network
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden sm:block text-right">
              <div className="text-[10px] text-slate-400">Balance</div>
              <div className="font-mono-tabular text-sm font-bold text-amber-400">
                {save.tokens.toLocaleString()} CR
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-w-[40px] min-h-[40px] p-2 rounded-lg bg-[#1A212E] hover:bg-[#232C3D] text-slate-300 flex items-center justify-center cursor-pointer"
              aria-label="Close living world panel"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="px-4 sm:px-5 py-2 border-b border-white/10 bg-[#0C1018] flex items-center gap-1.5 overflow-x-auto mobile-scroll shrink-0">
          {[
            { id: 'pulse' as const, label: 'Pulse & Events', icon: Globe },
            { id: 'economy' as const, label: 'Economy & Supply', icon: TrendingUp },
            { id: 'citizens' as const, label: 'Citizens & Rep', icon: Users },
            { id: 'transit' as const, label: 'Transit & City Growth', icon: Bus },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#FF3B30] text-white'
                    : 'bg-[#151C28] text-slate-300 hover:bg-[#1C2636]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto mobile-scroll p-4 sm:p-5 space-y-4">
          {tab === 'pulse' && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="bg-[#151C28] border border-white/8 rounded-lg p-3">
                  <div className="text-[11px] text-slate-400">Valley Day</div>
                  <div className="font-mono-tabular text-lg font-bold text-white mt-0.5">
                    Day {dayNum} · {SEASON_LABEL[sim.season]}
                  </div>
                </div>
                <div className="bg-[#151C28] border border-white/8 rounded-lg p-3">
                  <div className="text-[11px] text-slate-400">Market Health</div>
                  <div className="font-mono-tabular text-lg font-bold text-emerald-400 mt-0.5">
                    {sim.economyHealth}%
                  </div>
                </div>
                <div className="bg-[#151C28] border border-white/8 rounded-lg p-3">
                  <div className="text-[11px] text-slate-400">Active Businesses</div>
                  <div className="font-mono-tabular text-lg font-bold text-cyan-300 mt-0.5">
                    {openCount} / {WORLD_BUSINESSES.length}
                  </div>
                </div>
                <div className="bg-[#151C28] border border-white/8 rounded-lg p-3">
                  <div className="text-[11px] text-slate-400">Active Cargo</div>
                  <div className="text-sm font-semibold text-amber-300 mt-1 truncate">
                    {sim.activeFreight ? `${sim.activeFreight.units}x Cargo` : 'Empty Hold'}
                  </div>
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-300 mb-2">
                  Active Regional Events
                </div>
                {sim.activeEvents.length === 0 ? (
                  <div className="p-3.5 rounded-lg bg-[#141B27] border border-white/8 text-xs text-slate-400">
                    All seven districts are experiencing steady traffic and trade.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {sim.activeEvents.map((ev) => {
                      const z = WORLD_ZONES.find((wz) => wz.id === ev.zoneId);
                      return (
                        <div
                          key={ev.id}
                          className="p-3 rounded-lg bg-[#141B27] border border-cyan-400/25 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="text-[11px] font-medium text-cyan-300">
                              {z?.name || ev.zoneId} · Ends Day {ev.expiresAtDay.toFixed(1)}
                            </div>
                            <div className="text-sm font-semibold text-white mt-0.5">
                              {ev.title}
                            </div>
                            <div className="text-xs text-slate-400 mt-0.5">{ev.detail}</div>
                          </div>
                          {z && (
                            <button
                              type="button"
                              onClick={() => {
                                onFastTravel(z.centerX, z.centerZ);
                                onClose();
                              }}
                              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#1D2738] hover:bg-[#FF3B30] text-xs font-semibold text-white flex items-center gap-1.5 shrink-0 cursor-pointer"
                            >
                              <Navigation className="w-3.5 h-3.5" />
                              <span>Go</span>
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-300 mb-2">
                  Persistent World Chronicle
                </div>
                <div className="bg-[#141B27] border border-white/8 rounded-lg divide-y divide-white/6">
                  {sim.worldHistory.slice(0, 8).map((line, i) => (
                    <div key={i} className="px-3.5 py-2.5 text-xs text-slate-300">
                      {line}
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === 'economy' && (
            <>
              {sim.activeFreight && (
                <div className="p-3.5 rounded-lg bg-amber-500/12 border border-amber-400/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-semibold text-amber-300 flex items-center gap-1.5">
                      <Package className="w-3.5 h-3.5" />
                      <span>Cargo Hold Loaded</span>
                    </div>
                    <div className="text-sm font-semibold text-white mt-0.5">
                      {sim.activeFreight.units}x {sim.activeFreight.goodName} (from{' '}
                      {sim.activeFreight.fromBusinessName})
                    </div>
                    <div className="text-xs text-slate-300 mt-0.5">
                      Sell at any other open business—low-stock stores pay up to 1.5x scarcity bonus.
                    </div>
                  </div>
                </div>
              )}

              <div className="space-y-2">
                {WORLD_BUSINESSES.map((biz) => {
                  const bSim = sim.businesses[biz.id];
                  const sched = BUSINESS_SCHEDULE_BY_ID[biz.id];
                  if (!bSim || !sched) return null;
                  const canSellHere =
                    Boolean(sim.activeFreight) &&
                    sim.activeFreight?.fromBusinessId !== biz.id &&
                    bSim.isOpenNow;
                  const unitCost = Math.max(8, Math.round(sched.baseUnitCost * bSim.priceMultiplier));
                  const investCost = 350 + bSim.playerInvestedShares * 200;

                  return (
                    <div
                      key={biz.id}
                      className="p-3 rounded-lg bg-[#141B27] border border-white/8 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-xs text-slate-400">
                          <span className="font-semibold text-white truncate">{biz.name}</span>
                          <span>·</span>
                          <span
                            className={
                              bSim.status === 'booming'
                                ? 'text-emerald-400 font-medium'
                                : bSim.status === 'low_stock'
                                  ? 'text-amber-400 font-medium'
                                  : bSim.isOpenNow
                                    ? 'text-cyan-300'
                                    : 'text-slate-500'
                            }
                          >
                            {bSim.isOpenNow ? bSim.status.replace('_', ' ') : `Closed (${bSim.openHour}:00-${bSim.closeHour}:00)`}
                          </span>
                        </div>
                        <div className="font-mono-tabular text-[11px] text-slate-300 mt-1">
                          Stock {Math.round(bSim.inventory)}% · Price {bSim.priceMultiplier.toFixed(2)}x ·
                          Today {bSim.revenueToday} CR · Shares {bSim.playerInvestedShares}/3
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {canSellHere ? (
                          <button
                            type="button"
                            onClick={() => sellWholesaleFreight(biz.id)}
                            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer"
                          >
                            Deliver Cargo
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!bSim.isOpenNow || Boolean(sim.activeFreight) || save.tokens < unitCost * 5}
                            onClick={() => buyWholesaleFreight(biz.id)}
                            className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#1C2636] hover:bg-[#27354A] disabled:opacity-40 text-xs font-medium text-slate-200 cursor-pointer"
                          >
                            Buy Freight ({unitCost * 5} CR)
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={bSim.playerInvestedShares >= 3 || save.tokens < investCost}
                          onClick={() => investInBusiness(biz.id)}
                          className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#1C2636] hover:bg-[#27354A] disabled:opacity-40 text-xs font-medium text-amber-300 cursor-pointer"
                        >
                          {bSim.playerInvestedShares >= 3 ? 'Max Shares' : `Invest (${investCost} CR)`}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {tab === 'citizens' && (
            <>
              <div>
                <div className="text-xs font-semibold text-slate-300 mb-2">
                  District Reputation & Prosperity
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {WORLD_ZONES.map((z) => {
                    const rep = sim.zoneReputation[z.id] ?? 0;
                    const pros = sim.zoneProsperity[z.id] ?? 65;
                    return (
                      <div
                        key={z.id}
                        className="p-3 rounded-lg bg-[#141B27] border border-white/8 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-white truncate">{z.name}</div>
                          <div className="font-mono-tabular text-[11px] text-slate-400 mt-0.5">
                            Prosperity {pros}% · Standing{' '}
                            <span className={rep >= 0 ? 'text-emerald-400' : 'text-red-400'}>
                              {rep >= 0 ? `+${rep}` : rep}
                            </span>
                          </div>
                        </div>
                        <span className="text-[11px] font-medium text-slate-300 shrink-0">
                          {rep >= 40
                            ? 'Respected'
                            : rep >= 10
                              ? 'Trusted'
                              : rep <= -15
                                ? 'Notorious'
                                : 'Neutral'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-300 mb-2">
                  Citizen Profiles & Memories
                </div>
                <div className="space-y-2">
                  {WORLD_BUSINESSES.map((biz) => {
                    const npc = sim.npcs[biz.id];
                    if (!npc) return null;
                    return (
                      <div
                        key={biz.id}
                        className="p-3 rounded-lg bg-[#141B27] border border-white/8 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="text-sm font-semibold text-white">
                            {npc.name}{' '}
                            <span className="text-xs font-normal text-slate-400">
                              · {biz.npcRole} ({biz.name})
                            </span>
                          </div>
                          <span className="font-mono-tabular text-xs font-semibold text-cyan-300 capitalize shrink-0">
                            {npc.mood} · {npc.activity.replace('_', ' ')} · Trust {npc.trust}
                          </span>
                        </div>
                        <div className="text-xs text-slate-300">Memory: “{npc.lastMemory}”</div>
                        <div className="text-[11px] text-slate-400">{npc.relationNote}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {tab === 'transit' && (
            <>
              <div>
                <div className="text-xs font-semibold text-slate-300 mb-2">
                  Valley Transit Scheduled Coaches
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {VALLEY_TRANSIT_STOPS.map((stop) => {
                    const rep = sim.zoneReputation[stop.zoneId] ?? 0;
                    const discountMult = rep >= 40 ? 0.65 : rep >= 15 ? 0.85 : 1.0;
                    const fare = Math.max(8, Math.round(stop.fareTokens * discountMult));
                    const isHere = worldTelemetry.nearBusStopId === stop.id;
                    const z = WORLD_ZONES.find((wz) => wz.id === stop.zoneId);
                    return (
                      <div
                        key={stop.id}
                        className="p-3 rounded-lg bg-[#141B27] border border-white/8 flex items-center justify-between gap-2.5"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-white truncate">
                            {stop.name}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5 font-mono-tabular">
                            {z?.name || stop.zoneId} · Fare {fare} CR
                            {discountMult < 1 ? ' (Rep Discount)' : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={isHere || save.tokens < fare}
                          onClick={() => {
                            if (onBoardTransitBus(stop.id)) onClose();
                          }}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-45 text-xs font-semibold text-white shrink-0 cursor-pointer"
                        >
                          {isHere ? 'At Stop' : 'Ride Coach'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-300 mb-2">
                  Evolving City Construction Projects
                </div>
                <div className="space-y-2.5">
                  {sim.constructionProjects.map((proj) => (
                    <div
                      key={proj.id}
                      className="p-3.5 rounded-lg bg-[#141B27] border border-white/8 space-y-2"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <Building2 className="w-4 h-4 text-amber-400 shrink-0" />
                            <span className="text-sm font-semibold text-white">{proj.name}</span>
                          </div>
                          <div className="text-xs text-slate-400 mt-0.5">{proj.description}</div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              onFastTravel(proj.x, proj.z);
                              onClose();
                            }}
                            className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#1C2636] hover:bg-[#27354A] text-xs font-medium text-slate-200 cursor-pointer"
                          >
                            Visit Site
                          </button>
                          <button
                            type="button"
                            disabled={proj.progress >= 100 || save.tokens < 220}
                            onClick={() => fundConstructionProject(proj.id)}
                            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#FF3B30] hover:bg-[#E02E24] disabled:opacity-45 text-xs font-semibold text-white flex items-center gap-1 cursor-pointer"
                          >
                            <Hammer className="w-3.5 h-3.5" />
                            <span>{proj.progress >= 100 ? 'Complete' : 'Fund Grant (220 CR)'}</span>
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] font-mono-tabular">
                          <span className="text-amber-300">{STAGE_LABELS[proj.stage]}</span>
                          <span className="text-slate-300">{Math.round(proj.progress)}%</span>
                        </div>
                        <div className="h-2 w-full bg-white/10 rounded-sm overflow-hidden">
                          <div
                            className="h-full bg-amber-400 transition-all duration-300"
                            style={{ width: `${Math.min(100, proj.progress)}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
