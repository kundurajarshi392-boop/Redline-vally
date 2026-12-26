import { useMemo } from 'react';
import { Home, Navigation, Store, X, Flag } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import {
  WORLD_BUSINESSES,
  WORLD_HOUSES,
  WORLD_TOKENS,
  WORLD_ZONES,
} from '../data/phase3WorldContent';
import { PHASE2_RACERS } from '../data/phase2Content';
import { STORY_MISSIONS } from '../data/phase7MissionsContent';
import { VALLEY_TRANSIT_STOPS } from '../data/worldInfinityData';

interface WorldMapModalProps {
  onClose: () => void;
  onFastTravel: (x: number, z: number) => void;
  onEnterHouseDirect: (houseId: string, x: number, z: number) => void;
  onSwitchToCircuitRace: () => void;
}

const MAP_SIZE = 520;
const WORLD_MIN = -560;
const WORLD_MAX = 560;

function projectToMap(x: number, z: number): { x: number; y: number } {
  const pad = 28;
  const span = WORLD_MAX - WORLD_MIN;
  const usable = MAP_SIZE - pad * 2;
  return {
    x: pad + ((x - WORLD_MIN) / span) * usable,
    y: pad + ((z - WORLD_MIN) / span) * usable,
  };
}

export function WorldMapModal({
  onClose,
  onFastTravel,
  onEnterHouseDirect,
  onSwitchToCircuitRace,
}: WorldMapModalProps) {
  const { worldRoadOutline, worldTelemetry, activeDelivery, activeStoryMissionId, save, getWorldSimulation } =
    useGameStore();
  const sim = getWorldSimulation();
  const activeStoryMission = activeStoryMissionId
    ? STORY_MISSIONS.find((m) => m.id === activeStoryMissionId) || null
    : null;

  const roadPathD = useMemo(() => {
    if (worldRoadOutline.length === 0) return '';
    return (
      worldRoadOutline
        .map((p, idx) => {
          const pt = projectToMap(p.x, p.z);
          return `${idx === 0 ? 'M' : 'L'}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
        })
        .join(' ') + ' Z'
    );
  }, [worldRoadOutline]);

  const playerPt = projectToMap(worldTelemetry.playerX, worldTelemetry.playerZ);
  const carPt = projectToMap(worldTelemetry.carX, worldTelemetry.carZ);

  return (
    <div className="absolute inset-0 z-30 bg-[#090B0F]/88 flex items-center justify-center pt-safe pb-safe px-safe md:p-6">
      <div className="w-full max-w-5xl max-h-[92dvh] bg-[#10151E] border border-white/12 rounded-xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 sm:px-5 py-3 sm:py-3.5 border-b border-white/10 shrink-0">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-lg sm:text-xl font-bold text-white truncate">
              Redline Valley World Map
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-400">
              Tap any zone, business, or home to fast travel · {save.collectedTokenIds.length}/{WORLD_TOKENS.length} tokens
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onSwitchToCircuitRace}
              className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#1A212E] hover:bg-[#232C3D] border border-white/10 text-xs font-medium text-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              <Flag className="w-3.5 h-3.5 text-[#FF3B30]" />
              <span>Circuit Race</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-w-[40px] min-h-[40px] p-2 rounded-lg bg-[#1A212E] hover:bg-[#232C3D] text-slate-300 flex items-center justify-center cursor-pointer"
              aria-label="Close map"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body: Interactive SVG Map + Zone/House Fast Travel List */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-[1.25fr_0.95fr] overflow-y-auto mobile-scroll lg:overflow-hidden">
          {/* Map Canvas */}
          <div className="p-3 sm:p-4 flex items-center justify-center bg-[#0B0F17] border-b lg:border-b-0 lg:border-r border-white/10">
            <svg
              viewBox={`0 0 ${MAP_SIZE} ${MAP_SIZE}`}
              className="w-full max-w-[330px] sm:max-w-[440px] lg:max-w-[480px] aspect-square bg-[#0E141F] rounded-lg border border-white/10"
            >
              {/* Zone Regions */}
              {WORLD_ZONES.map((z) => {
                const c = projectToMap(z.centerX, z.centerZ);
                const active = worldTelemetry.zoneId === z.id;
                return (
                  <g
                    key={z.id}
                    onClick={() => onFastTravel(z.centerX, z.centerZ)}
                    className="cursor-pointer"
                  >
                    <circle
                      cx={c.x}
                      cy={c.y}
                      r={56}
                      fill={z.accentColor}
                      fillOpacity={active ? 0.16 : 0.07}
                      stroke={z.accentColor}
                      strokeOpacity={active ? 0.7 : 0.25}
                      strokeWidth={1.2}
                    />
                    <text
                      x={c.x}
                      y={c.y - 36}
                      textAnchor="middle"
                      fill="#E2E8F0"
                      fontSize="10"
                      fontWeight="600"
                    >
                      {z.name}
                    </text>
                  </g>
                );
              })}

              {/* Connected Highway Loop */}
              {roadPathD && (
                <>
                  <path
                    d={roadPathD}
                    fill="none"
                    stroke="rgba(255,255,255,0.18)"
                    strokeWidth={8}
                    strokeLinejoin="round"
                  />
                  <path
                    d={roadPathD}
                    fill="none"
                    stroke="#94A3B8"
                    strokeWidth={2.5}
                    strokeLinejoin="round"
                  />
                </>
              )}

              {/* Uncollected & Collected World Tokens */}
              {WORLD_TOKENS.map((tok) => {
                const pt = projectToMap(tok.x, tok.z);
                const collected = save.collectedTokenIds.includes(tok.id);
                return (
                  <circle
                    key={tok.id}
                    cx={pt.x}
                    cy={pt.y}
                    r={collected ? 2.6 : 4}
                    fill={collected ? '#334155' : '#FBBF24'}
                    stroke="#090B0F"
                    strokeWidth={1}
                  />
                );
              })}

              {/* Locality Businesses & Civic Services */}
              {WORLD_BUSINESSES.map((biz) => {
                const pt = projectToMap(biz.x, biz.z);
                const isTarget = activeDelivery?.toBusinessId === biz.id;
                const civicCode =
                  biz.category === 'hospital'
                    ? '+'
                    : biz.category === 'police'
                      ? 'P'
                      : biz.category === 'fire'
                        ? 'F'
                        : biz.category === 'airport'
                          ? '✈'
                          : biz.category === 'hotel'
                            ? '★'
                            : null;
                return (
                  <g
                    key={biz.id}
                    onClick={() => onFastTravel(biz.x, biz.z)}
                    className="cursor-pointer"
                  >
                    <title>{`${biz.name} (${biz.localityName})`}</title>
                    {isTarget && (
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={10}
                        fill="none"
                        stroke="#22D3EE"
                        strokeWidth={2}
                      />
                    )}
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={civicCode ? 6.8 : 4.2}
                      fill={isTarget ? '#22D3EE' : biz.accentColor}
                      stroke="#090B0F"
                      strokeWidth={1.3}
                    />
                    {civicCode && (
                      <text
                        x={pt.x}
                        y={pt.y + 3}
                        textAnchor="middle"
                        fill="#FFFFFF"
                        fontSize="8.5"
                        fontWeight="800"
                      >
                        {civicCode}
                      </text>
                    )}
                  </g>
                );
              })}

              {/* Active Story Mission Beacon */}
              {activeStoryMission && (() => {
                const mPt = projectToMap(activeStoryMission.targetX, activeStoryMission.targetZ);
                return (
                  <g
                    onClick={() => onFastTravel(activeStoryMission.targetX, activeStoryMission.targetZ)}
                    className="cursor-pointer"
                  >
                    <title>{`Mission: ${activeStoryMission.title}`}</title>
                    <circle
                      cx={mPt.x}
                      cy={mPt.y}
                      r={11}
                      fill="none"
                      stroke="#A855F7"
                      strokeWidth={2.2}
                    />
                    <circle
                      cx={mPt.x}
                      cy={mPt.y}
                      r={5}
                      fill="#A855F7"
                      stroke="#FFFFFF"
                      strokeWidth={1.2}
                    />
                  </g>
                );
              })()}

              {/* Racer Homes */}
              {WORLD_HOUSES.map((h) => {
                const pt = projectToMap(h.x, h.z);
                return (
                  <g
                    key={h.id}
                    onClick={() => onFastTravel(h.x, h.z)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={pt.x - 5}
                      y={pt.y - 5}
                      width={10}
                      height={10}
                      rx={2}
                      fill={h.themeColor}
                      stroke="#FFFFFF"
                      strokeWidth={1.2}
                    />
                  </g>
                );
              })}

              {/* Valley Transit Bus Stops */}
              {VALLEY_TRANSIT_STOPS.map((stop) => {
                const sPt = projectToMap(stop.x, stop.z);
                return (
                  <g
                    key={stop.id}
                    onClick={() => onFastTravel(stop.x, stop.z)}
                    className="cursor-pointer"
                  >
                    <title>{`Bus Stop: ${stop.name}`}</title>
                    <rect
                      x={sPt.x - 5.5}
                      y={sPt.y - 5.5}
                      width={11}
                      height={11}
                      rx={2}
                      fill="#0284C7"
                      stroke="#E0F2FE"
                      strokeWidth={1.1}
                    />
                    <text
                      x={sPt.x}
                      y={sPt.y + 3}
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontSize="8"
                      fontWeight="800"
                    >
                      B
                    </text>
                  </g>
                );
              })}

              {/* Evolving Construction Projects */}
              {sim.constructionProjects.map((proj) => {
                const cPt = projectToMap(proj.x, proj.z);
                return (
                  <g
                    key={proj.id}
                    onClick={() => onFastTravel(proj.x, proj.z)}
                    className="cursor-pointer"
                  >
                    <title>{`${proj.name} (Stage ${proj.stage + 1}/4)`}</title>
                    <rect
                      x={cPt.x - 5.5}
                      y={cPt.y - 5.5}
                      width={11}
                      height={11}
                      rx={2}
                      fill="#D97706"
                      stroke="#FEF3C7"
                      strokeWidth={1.1}
                    />
                    <text
                      x={cPt.x}
                      y={cPt.y + 3}
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontSize="8"
                      fontWeight="800"
                    >
                      C
                    </text>
                  </g>
                );
              })}

              {/* Parked Car Marker */}
              <circle
                cx={carPt.x}
                cy={carPt.y}
                r={5.5}
                fill="#38BDF8"
                stroke="#090B0F"
                strokeWidth={1.5}
              />

              {/* Player Marker */}
              <circle
                cx={playerPt.x}
                cy={playerPt.y}
                r={6.5}
                fill="#FF3B30"
                stroke="#FFFFFF"
                strokeWidth={2}
              />
            </svg>
          </div>

          {/* Right List: Zones & Racer Houses */}
          <div className="p-3.5 sm:p-4 lg:overflow-y-auto lg:mobile-scroll space-y-5">
            <div>
              <div className="text-xs font-semibold text-slate-400 mb-2">
                7 Connected Zones · Fast Travel
              </div>
              <div className="space-y-1.5">
                {WORLD_ZONES.map((z) => {
                  const zoneTokens = WORLD_TOKENS.filter((t) => t.zoneId === z.id);
                  const found = zoneTokens.filter((t) =>
                    save.collectedTokenIds.includes(t.id),
                  ).length;
                  const active = worldTelemetry.zoneId === z.id;
                  return (
                    <div
                      key={z.id}
                      className={`p-2.5 rounded-lg border flex items-center justify-between gap-2 ${
                        active
                          ? 'bg-[#FF3B30]/12 border-[#FF3B30]'
                          : 'bg-[#141B27] border-white/8'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-xs shrink-0"
                            style={{ backgroundColor: z.accentColor }}
                          />
                          <span className="text-sm font-semibold text-white truncate">
                            {z.name}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5 truncate font-mono-tabular">
                          {z.landmarkName} · Tokens {found}/{zoneTokens.length} · Econ{' '}
                          {sim.zoneProsperity[z.id] ?? 65}% · Rep{' '}
                          {(sim.zoneReputation[z.id] ?? 0) >= 0
                            ? `+${sim.zoneReputation[z.id] ?? 0}`
                            : sim.zoneReputation[z.id]}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onFastTravel(z.centerX, z.centerZ)}
                        className="px-2.5 py-1.5 rounded-md bg-white/10 hover:bg-[#FF3B30] text-xs font-medium text-white flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <Navigation className="w-3 h-3" />
                        <span>Travel</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {activeStoryMission && (
              <div className="p-3 rounded-lg bg-violet-500/12 border border-violet-400/50 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-violet-300 flex items-center gap-1.5">
                    <Flag className="w-3.5 h-3.5 shrink-0" />
                    <span>Active Story Contract</span>
                  </div>
                  <div className="text-sm font-semibold text-white truncate mt-0.5">
                    {activeStoryMission.title}
                  </div>
                  <div className="text-[11px] text-slate-300 truncate">
                    {activeStoryMission.targetLabel} · +{activeStoryMission.rewardTokens} CR
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onFastTravel(activeStoryMission.targetX, activeStoryMission.targetZ)
                  }
                  className="px-2.5 py-1.5 rounded-md bg-violet-600 hover:bg-violet-500 text-xs font-medium text-white shrink-0 cursor-pointer"
                >
                  Travel
                </button>
              </div>
            )}

            <div>
              <div className="text-xs font-semibold text-slate-400 mb-2">
                {WORLD_BUSINESSES.length} Locality Businesses · Civic, Shops & Gigs
              </div>
              <div className="space-y-1.5">
                {WORLD_BUSINESSES.map((biz) => {
                  const isTarget = activeDelivery?.toBusinessId === biz.id;
                  return (
                    <div
                      key={biz.id}
                      className={`p-2.5 rounded-lg border flex items-center justify-between gap-2 ${
                        isTarget
                          ? 'bg-cyan-500/12 border-cyan-400/60'
                          : 'bg-[#141B27] border-white/8'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <Store
                            className="w-3.5 h-3.5 shrink-0"
                            style={{ color: biz.accentColor }}
                          />
                          <span className="text-sm font-semibold text-white truncate">
                            {biz.name}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                          {biz.localityName} · {biz.npcName}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onFastTravel(biz.x, biz.z)}
                        className="px-2.5 py-1.5 rounded-md bg-white/10 hover:bg-[#FF3B30] text-xs font-medium text-white flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <Navigation className="w-3 h-3" />
                        <span>Visit</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="text-xs font-semibold text-slate-400 mb-2">
                6 Racer Homes · Furnish & Garage
              </div>
              <div className="space-y-1.5">
                {WORLD_HOUSES.map((h) => {
                  const owner = PHASE2_RACERS.find((r) => r.id === h.racerId);
                  return (
                    <div
                      key={h.id}
                      className="p-2.5 rounded-lg bg-[#141B27] border border-white/8 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <Home className="w-3.5 h-3.5 shrink-0" style={{ color: h.themeColor }} />
                          <span className="text-sm font-semibold text-white truncate">
                            {h.name}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          {owner?.name} · {owner?.locality}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            const doorX = h.x + Math.sin(h.rotationY) * 8;
                            const doorZ = h.z + Math.cos(h.rotationY) * 8;
                            onFastTravel(doorX, doorZ);
                          }}
                          className="px-2.5 py-1.5 rounded-md bg-white/10 hover:bg-white/20 text-xs font-medium text-slate-200 cursor-pointer"
                        >
                          Drive To
                        </button>
                        <button
                          type="button"
                          onClick={() => onEnterHouseDirect(h.id, h.x, h.z)}
                          className="px-2.5 py-1.5 rounded-md bg-[#FF3B30] hover:bg-[#E02E24] text-xs font-medium text-white cursor-pointer"
                        >
                          Enter
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
