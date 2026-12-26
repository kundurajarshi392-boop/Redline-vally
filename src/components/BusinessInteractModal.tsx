import { useState } from 'react';
import {
  Coffee,
  Flame,
  Flag,
  HeartPulse,
  MessageSquare,
  Package,
  ShieldCheck,
  Store,
  Wrench,
  X,
} from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import { WORLD_BUSINESSES, WORLD_ZONES } from '../data/phase3WorldContent';
import { STORY_MISSIONS } from '../data/phase7MissionsContent';
import { BUSINESS_SCHEDULE_BY_ID } from '../data/worldInfinityData';

interface BusinessInteractModalProps {
  onRefuelNitro: () => void;
  onOpenGarageCustomise: () => void;
  onRepairCar?: () => void;
  onHealPlayer?: () => void;
}

export function BusinessInteractModal({
  onRefuelNitro,
  onOpenGarageCustomise,
  onRepairCar,
  onHealPlayer,
}: BusinessInteractModalProps) {
  const {
    activeBusinessId,
    activeDelivery,
    activeStoryMissionId,
    save,
    setActiveBusinessId,
    setActiveDelivery,
    setActiveStoryMissionId,
    spendTokens,
    activateWalkBoost,
    setBusinessToast,
    getWorldSimulation,
    buyWholesaleFreight,
    sellWholesaleFreight,
    investInBusiness,
  } = useGameStore();

  const [tipIndex, setTipIndex] = useState(0);

  const biz = WORLD_BUSINESSES.find((b) => b.id === activeBusinessId);
  if (!biz) return null;

  const sim = getWorldSimulation();
  const simBiz = sim.businesses[biz.id];
  const npcMind = sim.npcs[biz.id];
  const schedMeta = BUSINESS_SCHEDULE_BY_ID[biz.id];
  const zoneRep = sim.zoneReputation[biz.zoneId] ?? 0;

  const zone = WORLD_ZONES.find((z) => z.id === biz.zoneId);
  const destBiz = WORLD_BUSINESSES.find((b) => b.id === biz.deliveryTargetId);
  const destZone = destBiz ? WORLD_ZONES.find((z) => z.id === destBiz.zoneId) : null;
  const activeTip = biz.tips[tipIndex % biz.tips.length] || biz.greeting;

  const isSourceOfActiveJob = activeDelivery?.fromBusinessId === biz.id;
  const storyMission = STORY_MISSIONS.find(
    (m) => m.giverBusinessId === biz.id && !(save.completedStoryIds ?? []).includes(m.id),
  );
  const isSourceOfActiveStory = storyMission ? activeStoryMissionId === storyMission.id : false;

  const unitCost = schedMeta && simBiz ? Math.max(8, Math.round(schedMeta.baseUnitCost * simBiz.priceMultiplier)) : 18;
  const canSellActiveCargo =
    Boolean(sim.activeFreight) &&
    sim.activeFreight?.fromBusinessId !== biz.id &&
    Boolean(simBiz?.isOpenNow);
  const investCost = simBiz ? 350 + simBiz.playerInvestedShares * 200 : 350;

  const showTimedToast = (msg: string, ms = 2800) => {
    setBusinessToast(msg);
    window.setTimeout(() => {
      useGameStore.getState().setBusinessToast(null);
    }, ms);
  };

  const handleAcceptDelivery = () => {
    if (!destBiz) return;
    setActiveDelivery({
      fromBusinessId: biz.id,
      toBusinessId: destBiz.id,
      toBusinessName: destBiz.name,
      toZoneName: destZone?.name || destBiz.localityName,
      label: biz.deliveryLabel,
      rewardTokens: biz.deliveryRewardTokens,
      targetX: destBiz.x,
      targetZ: destBiz.z,
    });
    showTimedToast(`Courier started: head to ${destBiz.name}`);
    setActiveBusinessId(null);
  };

  const handleEspressoBoost = () => {
    activateWalkBoost(60000);
    showTimedToast('Espresso Sprint Boost active for 60s', 2600);
  };

  const handleHospitalCare = () => {
    if (!spendTokens(45, 'Hospital Medical Care')) {
      showTimedToast('Need 45 CR for ER Trauma Care');
      return;
    }
    onHealPlayer?.();
    showTimedToast('ER Medical Care complete — 100% HP & Armor');
    setActiveBusinessId(null);
  };

  const handleRepairService = () => {
    if (!spendTokens(35, 'Body & Radiator Repair')) {
      showTimedToast('Need 35 CR for Chassis & Radiator Service');
      return;
    }
    onRepairCar?.();
    showTimedToast('Chassis & Radiator repaired to 100%');
    setActiveBusinessId(null);
  };

  const handleStartStoryMission = () => {
    if (!storyMission) return;
    setActiveStoryMissionId(storyMission.id);
    showTimedToast(`Mission started: ${storyMission.title}`);
    setActiveBusinessId(null);
  };

  return (
    <div className="absolute inset-0 z-30 bg-[#090B0F]/75 flex items-center justify-center pt-safe pb-safe px-safe sm:p-4">
      <div className="w-full max-w-xl max-h-[90dvh] flex flex-col bg-[#10151E] border border-white/12 rounded-xl overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0 border border-white/10"
              style={{ backgroundColor: `${biz.accentColor}22`, color: biz.accentColor }}
            >
              <Store className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-400 truncate font-mono-tabular">
                {zone?.name || 'Redline Valley'} · {biz.localityName} ·{' '}
                {simBiz?.isOpenNow ? `Open (${simBiz.openHour}:00–${simBiz.closeHour}:00)` : `Closed (${simBiz?.openHour ?? 7}:00–${simBiz?.closeHour ?? 21}:00)`}
              </div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-white truncate">
                {biz.name}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActiveBusinessId(null)}
            className="min-w-[40px] min-h-[40px] p-2 rounded-lg bg-[#1A212E] hover:bg-[#232C3D] text-slate-300 flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Close storefront"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto mobile-scroll">
          {/* NPC Dialogue & Living Citizen Mind */}
          <div className="bg-[#151C28] border border-white/8 rounded-lg p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div
                  className="w-8 h-8 rounded-md flex items-center justify-center text-xs font-bold text-white shrink-0"
                  style={{ backgroundColor: biz.npcShirtColor }}
                >
                  {biz.npcName
                    .split(' ')
                    .map((w) => w[0])
                    .join('')
                    .slice(0, 2)}
                </div>
                <div>
                  <div className="text-sm font-semibold text-white leading-tight">
                    {biz.npcName}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {biz.npcRole} ·{' '}
                    <span className="capitalize text-cyan-300">
                      {npcMind?.mood ?? 'focused'}
                    </span>{' '}
                    · Trust {npcMind?.trust ?? 0} · Zone Rep {zoneRep >= 0 ? `+${zoneRep}` : zoneRep}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setTipIndex((i) => i + 1)}
                className="px-2.5 py-1.5 rounded-md bg-white/8 hover:bg-white/15 text-xs font-medium text-slate-200 flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <MessageSquare className="w-3.5 h-3.5 text-amber-400" />
                <span>Ask Local Tip</span>
              </button>
            </div>

            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
              “{tipIndex === 0 ? biz.greeting : activeTip}”
            </p>

            {npcMind && (
              <div className="pt-2 border-t border-white/6 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px] text-slate-400">
                <span>Memory: “{npcMind.lastMemory}”</span>
                {simBiz && (
                  <span className="font-mono-tabular text-slate-300 shrink-0">
                    Stock {Math.round(simBiz.inventory)}% · {simBiz.priceMultiplier.toFixed(2)}x Index
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Storefront Services */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                onRefuelNitro();
                setActiveBusinessId(null);
              }}
              className="p-3 rounded-lg bg-[#151C28] hover:bg-[#1C2536] border border-white/10 text-left transition-colors flex items-start gap-3 cursor-pointer"
            >
              <Flame className="w-4 h-4 text-cyan-400 mt-0.5 shrink-0" />
              <div>
                <div className="text-xs font-semibold text-white">Refill Tank & N2O</div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Top off 100% nitro pressure on your ride
                </div>
              </div>
            </button>

            {biz.category === 'hospital' ? (
              <button
                type="button"
                onClick={handleHospitalCare}
                className="p-3 rounded-lg bg-[#151C28] hover:bg-[#1C2536] border border-emerald-400/25 text-left transition-colors flex items-start gap-3 cursor-pointer"
              >
                <HeartPulse className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                <div>
                  <div className="text-xs font-semibold text-white">ER Trauma Care (45 CR)</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Restore 100% health and tactical vest armor
                  </div>
                </div>
              </button>
            ) : biz.category === 'cafe' || biz.category === 'market' ? (
              <button
                type="button"
                onClick={() => {
                  handleEspressoBoost();
                  setActiveBusinessId(null);
                }}
                className="p-3 rounded-lg bg-[#151C28] hover:bg-[#1C2536] border border-white/10 text-left transition-colors flex items-start gap-3 cursor-pointer"
              >
                <Coffee className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" />
                <div>
                  <div className="text-xs font-semibold text-white">Double Espresso Boost</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    +38% on-foot walk & sprint speed for 60s
                  </div>
                </div>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setActiveBusinessId(null);
                  onOpenGarageCustomise();
                }}
                className="p-3 rounded-lg bg-[#151C28] hover:bg-[#1C2536] border border-white/10 text-left transition-colors flex items-start gap-3 cursor-pointer"
              >
                <Wrench className="w-4 h-4 text-[#FF3B30] mt-0.5 shrink-0" />
                <div>
                  <div className="text-xs font-semibold text-white">Customise & Tune</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Open garage bay to upgrade & paint your car
                  </div>
                </div>
              </button>
            )}

            {(biz.category === 'fuel' || biz.category === 'garage' || biz.category === 'fire') && onRepairCar && (
              <button
                type="button"
                onClick={handleRepairService}
                className="sm:col-span-2 p-3 rounded-lg bg-[#151C28] hover:bg-[#1C2536] border border-amber-400/25 text-left transition-colors flex items-start gap-3 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" />
                <div>
                  <div className="text-xs font-semibold text-white">
                    Chassis & Radiator Overhaul (35 CR)
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Repair body damage, cool overheated engine, and restore handling
                  </div>
                </div>
              </button>
            )}
          </div>

          {/* Wholesale Supply Chain Trading & Equity Investment */}
          {simBiz && schedMeta && (
            <div className="bg-[#151C28] border border-white/10 rounded-lg p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-200">
                  Market Trade & Equity ({schedMeta.wholesaleGood})
                </span>
                <span className="font-mono-tabular text-amber-300">
                  Shares {simBiz.playerInvestedShares}/3
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {canSellActiveCargo ? (
                  <button
                    type="button"
                    onClick={() => {
                      sellWholesaleFreight(biz.id);
                    }}
                    className="min-h-[40px] px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer"
                  >
                    Sell {sim.activeFreight?.units}x Cargo Here
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!simBiz.isOpenNow || Boolean(sim.activeFreight) || save.tokens < unitCost * 5}
                    onClick={() => buyWholesaleFreight(biz.id)}
                    className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[#1D2738] hover:bg-[#27354A] disabled:opacity-45 text-xs font-semibold text-white cursor-pointer"
                  >
                    {sim.activeFreight
                      ? 'Cargo Hold Full'
                      : `Buy 5x Wholesale (${unitCost * 5} CR)`}
                  </button>
                )}

                <button
                  type="button"
                  disabled={simBiz.playerInvestedShares >= 3 || save.tokens < investCost}
                  onClick={() => investInBusiness(biz.id)}
                  className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[#1D2738] hover:bg-[#27354A] disabled:opacity-45 text-xs font-semibold text-amber-300 cursor-pointer"
                >
                  {simBiz.playerInvestedShares >= 3
                    ? 'Max Partnership Owned'
                    : `Invest in Business (${investCost} CR)`}
                </button>
              </div>
            </div>
          )}

          {/* District Story Mission Offer */}
          {storyMission && (
            <div className="bg-[#151C28] border border-violet-400/35 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-violet-300">
                  <Flag className="w-3.5 h-3.5 shrink-0" />
                  <span>Story Contract · {storyMission.giverName}</span>
                </div>
                <div className="text-sm font-semibold text-white mt-0.5">{storyMission.title}</div>
                <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">
                  {storyMission.briefing}
                </p>
                <div className="font-mono-tabular text-xs font-bold text-amber-400 mt-1">
                  Target: {storyMission.targetLabel} · +{storyMission.rewardTokens} CR
                </div>
              </div>

              {isSourceOfActiveStory ? (
                <button
                  type="button"
                  onClick={() => setActiveStoryMissionId(null)}
                  className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-slate-200 shrink-0 cursor-pointer"
                >
                  Abandon Contract
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleStartStoryMission}
                  className="px-3.5 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white shrink-0 cursor-pointer"
                >
                  Accept Contract
                </button>
              )}
            </div>
          )}

          {/* Local Courier Delivery Job */}
          {destBiz && (
            <div className="bg-[#151C28] border border-cyan-500/25 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-cyan-300">
                  <Package className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Courier Run · To {destBiz.localityName} ({destZone?.name || ''})
                  </span>
                </div>
                <div className="text-sm font-semibold text-white mt-0.5">{biz.deliveryLabel}</div>
                <div className="font-mono-tabular text-xs font-bold text-amber-400 mt-0.5">
                  Reward: +{biz.deliveryRewardTokens} CR
                </div>
              </div>

              {isSourceOfActiveJob ? (
                <button
                  type="button"
                  onClick={() => setActiveDelivery(null)}
                  className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-slate-200 shrink-0 cursor-pointer"
                >
                  Cancel Job
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleAcceptDelivery}
                  className="px-3.5 py-2 rounded-lg bg-[#FF3B30] hover:bg-[#E02E24] text-xs font-semibold text-white shrink-0 cursor-pointer"
                >
                  {activeDelivery ? 'Replace Active Run' : 'Accept Delivery'}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
