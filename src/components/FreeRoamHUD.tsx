import { useState } from 'react';
import {
  Armchair,
  Bus,
  Camera,
  CloudRain,
  Compass,
  DoorOpen,
  Eye,
  Flag,
  Flame,
  Footprints,
  Globe,
  Map as MapIcon,
  MessageSquare,
  Package,
  Pause,
  RotateCcw,
  Store,
  Sun,
  Star,
  Swords,
  Thermometer,
  Volume2,
  VolumeX,
  Car,
  Lightbulb,
} from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import { MiniMap } from './MiniMap';
import { MobileTouchPad } from './MobileTouchPad';
import { ControlInputs, RacerMapDot, WeatherType } from '../types/game';
import {
  WEATHER_CONFIGS,
  WORLD_BUSINESSES,
  WORLD_HOUSES,
  WORLD_TOKENS,
  WORLD_ZONES,
} from '../data/phase3WorldContent';
import { STORY_MISSIONS } from '../data/phase7MissionsContent';
import { VALLEY_TRANSIT_STOPS } from '../data/worldInfinityData';
import { useViewport } from '../hooks/useViewport';

interface FreeRoamHUDProps {
  onCycleCamera: () => void;
  onCycleWalkCamera: () => void;
  onPause: () => void;
  onResetCar: () => void;
  onToggleMute: () => void;
  onToggleWalkOrHouse: () => void;
  onInteractBusiness: () => void;
  onRestorePersonalCar: () => void;
  onOpenWorldMap: () => void;
  onOpenWorldSim?: (tab?: 'pulse' | 'economy' | 'citizens' | 'transit') => void;
  onTouchInput: (partial: Partial<ControlInputs>) => void;
  onCameraDrag?: (dx: number, dy: number) => void;
  onManualShift: (delta: 1 | -1) => void;
  onFight: () => void;
  onJump?: () => void;
  onToggleHeadlights?: () => void;
  onToggleCrouch?: () => void;
  onSitBench?: () => void;
}

const WEATHER_ORDER: WeatherType[] = [
  'sunny',
  'cloudy',
  'rain',
  'thunderstorm',
  'fog',
  'snow',
  'dust-storm',
];

function formatClock24(hourFloat: number): string {
  const totalMinutes = Math.floor(((hourFloat % 24) + 24) % 24 * 60);
  const hh = Math.floor(totalMinutes / 60);
  const mm = totalMinutes % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function FreeRoamHUD({
  onCycleCamera,
  onCycleWalkCamera,
  onPause,
  onResetCar,
  onToggleMute,
  onToggleWalkOrHouse,
  onInteractBusiness,
  onRestorePersonalCar,
  onOpenWorldMap,
  onOpenWorldSim,
  onTouchInput,
  onCameraDrag,
  onManualShift,
  onFight,
  onJump,
  onToggleHeadlights,
  onToggleCrouch,
  onSitBench,
}: FreeRoamHUDProps) {
  const {
    explorationMode,
    walkingViewMode,
    walkingSpeedBoostUntil,
    activeDelivery,
    activeStoryMissionId,
    businessToast,
    cameraMode,
    transmission,
    muted,
    showTouchControls,
    mobileControlScale,
    joystickSensitivity,
    cameraSensitivity,
    touchSteeringAssist,
    tiltSteeringEnabled,
    tiltSensitivity,
    tiltInvert,
    telemetry,
    worldTelemetry,
    worldRoadOutline,
    weather,
    autoWeather,
    timeOfDay,
    autoDayNight,
    save,
    tokenToast,
    setWeather,
    setAutoWeather,
    setTimeOfDay,
    setAutoDayNight,
    setTiltSteeringEnabled,
    getWorldSimulation,
  } = useGameStore();

  const { isMobile } = useViewport();
  const [envOpen, setEnvOpen] = useState(false);

  const worldSim = getWorldSimulation();
  const worldDayNum = Math.floor(worldSim.worldDay);

  const currentZone =
    WORLD_ZONES.find((z) => z.id === worldTelemetry.zoneId) || WORLD_ZONES[0];
  const nearHouse = worldTelemetry.nearHouseId
    ? WORLD_HOUSES.find((h) => h.id === worldTelemetry.nearHouseId) || null
    : null;
  const nearBusiness = worldTelemetry.nearBusinessId
    ? WORLD_BUSINESSES.find((b) => b.id === worldTelemetry.nearBusinessId) || null
    : null;
  const nearBusStop = worldTelemetry.nearBusStopId
    ? VALLEY_TRANSIT_STOPS.find((s) => s.id === worldTelemetry.nearBusStopId) || null
    : null;
  const deliveryTargetBiz = activeDelivery
    ? WORLD_BUSINESSES.find((b) => b.id === activeDelivery.toBusinessId) || null
    : null;
  const activeStoryMission = activeStoryMissionId
    ? STORY_MISSIONS.find((m) => m.id === activeStoryMissionId) || null
    : null;

  const gearLabel =
    telemetry.gear === -1 ? 'R' : telemetry.gear === 0 ? 'N' : String(telemetry.gear);
  const rpmPct = Math.min(100, Math.max(0, (telemetry.rpm / telemetry.maxRpm) * 100));
  const nitroPct = Math.min(100, (telemetry.nitro / Math.max(1, telemetry.maxNitro)) * 100);
  const isRedline = telemetry.rpm >= 7300;
  const isWalking = explorationMode === 'walking';
  const canExitCar = isWalking || telemetry.speedKmh <= 25;
  const walkBoostActive = walkingSpeedBoostUntil > Date.now();
  const engineTemp = Math.round(worldTelemetry.engineTemp ?? telemetry.engineTemp ?? 85);
  const isOverheated = Boolean(worldTelemetry.overheated ?? telemetry.overheated);

  const deliveryDistM = deliveryTargetBiz
    ? Math.round(
        Math.hypot(
          worldTelemetry.playerX - deliveryTargetBiz.x,
          worldTelemetry.playerZ - deliveryTargetBiz.z,
        ),
      )
    : 0;
  const storyDistM = activeStoryMission
    ? Math.round(
        Math.hypot(
          worldTelemetry.playerX - activeStoryMission.targetX,
          worldTelemetry.playerZ - activeStoryMission.targetZ,
        ),
      )
    : 0;

  const miniMapDots: RacerMapDot[] = [
    ...(deliveryTargetBiz
      ? [
          {
            id: 'delivery-target',
            x: deliveryTargetBiz.x,
            z: deliveryTargetBiz.z,
            heading: 0,
            isPlayer: false,
            color: '#22D3EE',
          },
        ]
      : []),
    ...(activeStoryMission
      ? [
          {
            id: 'story-target',
            x: activeStoryMission.targetX,
            z: activeStoryMission.targetZ,
            heading: 0,
            isPlayer: false,
            color: '#A855F7',
          },
        ]
      : []),
    {
      id: 'freeroam-car',
      x: worldTelemetry.carX,
      z: worldTelemetry.carZ,
      heading: worldTelemetry.playerHeading,
      isPlayer: !isWalking,
      color: '#F59E0B',
    },
    ...worldTelemetry.policeDots.map((pol) => ({
      id: pol.id,
      x: pol.x,
      z: pol.z,
      heading: 0,
      isPlayer: false,
      color: '#3B82F6',
    })),
    ...(isWalking
      ? [
          {
            id: 'freeroam-walker',
            x: worldTelemetry.playerX,
            z: worldTelemetry.playerZ,
            heading: worldTelemetry.playerHeading,
            isPlayer: true,
            color: '#FF3B30',
          },
        ]
      : []),
  ];

  const carHp = worldTelemetry.carHp ?? 100;
  const carDestroyed = Boolean(worldTelemetry.carDestroyed);

  let interactLabel = 'Walk Footpath (F)';
  if (isWalking) {
    if (nearHouse) {
      interactLabel = `Enter ${nearHouse.name} (F)`;
    } else if (worldTelemetry.nearCar) {
      interactLabel = 'Enter Car (F)';
    } else if (worldTelemetry.nearStreetCarName) {
      interactLabel = `Take ${worldTelemetry.nearStreetCarName} (F)`;
    } else {
      interactLabel = 'Walk to Car or Door';
    }
  } else if (telemetry.speedKmh > 25) {
    interactLabel = 'Slow Down to Exit';
  }

  const speedRushIntensity =
    explorationMode === 'driving'
      ? Math.min(
          1,
          Math.max(0, (telemetry.speedKmh - 165) / 110) + (telemetry.isNitroActive ? 0.35 : 0),
        )
      : 0;

  return (
    <div className="absolute inset-0 z-10 pointer-events-none flex flex-col justify-between pt-safe pb-safe px-safe md:p-6">
      {speedRushIntensity > 0.02 && (
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none transition-opacity duration-150"
          style={{
            opacity: speedRushIntensity * 0.52,
            background: telemetry.isNitroActive
              ? 'radial-gradient(circle at 50% 50%, transparent 56%, rgba(6, 182, 212, 0.22) 86%, rgba(255, 59, 48, 0.35) 100%)'
              : 'radial-gradient(circle at 50% 50%, transparent 60%, rgba(15, 23, 42, 0.42) 90%, rgba(255, 59, 48, 0.2) 100%)',
          }}
        />
      )}

      {/* Top Row: Zone & Courier Objective (Left) + Actions & MiniMap (Right) */}
      <div className="flex items-start justify-between gap-2 sm:gap-4 relative z-10">
        <div className="flex flex-col gap-1.5 min-w-0">
          {/* Top-Left Zone & Exploration Telemetry */}
          <div className="bg-[#0B0E14]/90 border border-white/10 rounded-lg px-3 py-2 sm:px-4 sm:py-3 flex items-center gap-3 sm:gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-medium text-slate-400 truncate">
                <Compass className="w-3.5 h-3.5 text-[#FF3B30] shrink-0" />
                <span className="truncate">
                  {isWalking ? 'On Foot' : worldTelemetry.drivingStreetCarName || 'Free Roam'} ·{' '}
                  {currentZone.landmarkName}
                </span>
              </div>
              <div className="font-display text-sm sm:text-xl font-bold text-white leading-tight mt-0.5 truncate">
                {currentZone.name}
              </div>
            </div>

            <div className="h-7 sm:h-9 w-px bg-white/10 shrink-0" />

            <div className="shrink-0">
              <div className="text-[10px] sm:text-[11px] text-slate-400">Tokens</div>
              <div className="font-mono-tabular text-xs sm:text-base font-bold text-white mt-0.5">
                {save.collectedTokenIds.length}/{WORLD_TOKENS.length}
              </div>
            </div>

            <div className="h-9 w-px bg-white/10 hidden sm:block" />

            <div className="hidden sm:block">
              <div className="text-[11px] text-slate-400">Balance</div>
              <div className="font-mono-tabular text-sm md:text-base font-bold text-amber-400 mt-0.5">
                {save.tokens.toLocaleString()} CR
              </div>
            </div>
          </div>

          {/* GTA Wanted Stars + Health / Armor / Car Hull Bars */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="bg-[#0B0E14]/88 border border-white/10 rounded-lg px-2.5 py-1.5 flex items-center gap-2.5">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-semibold text-emerald-400">HP</span>
                <div className="w-14 sm:w-16 h-1.5 bg-white/10 rounded-sm overflow-hidden">
                  <div
                    className={`h-full transition-all duration-100 ${
                      worldTelemetry.health < 30 ? 'bg-red-500' : 'bg-emerald-400'
                    }`}
                    style={{ width: `${Math.max(0, Math.min(100, worldTelemetry.health))}%` }}
                  />
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-semibold text-sky-400">AR</span>
                <div className="w-11 sm:w-14 h-1.5 bg-white/10 rounded-sm overflow-hidden">
                  <div
                    className="h-full bg-sky-400 transition-all duration-100"
                    style={{ width: `${Math.max(0, Math.min(100, worldTelemetry.armor))}%` }}
                  />
                </div>
              </div>
              {(carHp < 100 || carDestroyed) && (
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-semibold text-amber-400">CAR</span>
                  <div className="w-11 sm:w-14 h-1.5 bg-white/10 rounded-sm overflow-hidden">
                    <div
                      className={`h-full transition-all duration-100 ${
                        carDestroyed || carHp < 28 ? 'bg-red-500' : 'bg-amber-400'
                      }`}
                      style={{ width: `${Math.max(0, Math.min(100, carHp))}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {worldTelemetry.wantedLevel > 0 && (
              <div
                className={`bg-[#0B0E14]/92 border rounded-lg px-2.5 py-1 flex items-center gap-1 ${
                  worldTelemetry.wantedEvading
                    ? 'border-white/20 animate-pulse'
                    : 'border-red-500/60'
                }`}
              >
                {Array.from({ length: 5 }).map((_, idx) => {
                  const active = idx < worldTelemetry.wantedLevel;
                  return (
                    <Star
                      key={idx}
                      className={`w-3.5 h-3.5 ${
                        active ? 'text-amber-400 fill-amber-400' : 'text-slate-600'
                      }`}
                    />
                  );
                })}
                <span className="text-[10px] font-semibold text-slate-300 ml-1">
                  {worldTelemetry.wantedEvading ? 'Evading' : 'Police'}
                </span>
              </div>
            )}

            {carDestroyed && (
              <button
                type="button"
                onClick={onResetCar}
                className="pointer-events-auto px-2.5 py-1 rounded-lg bg-[#FF3B30] hover:bg-[#E02E24] text-white text-[11px] font-semibold cursor-pointer"
              >
                Repair / Respawn (R)
              </button>
            )}
          </div>

          {/* Mobile Compact Speedometer / On-Foot Badge under top-left */}
          {isMobile && !isWalking && (
            <div className="bg-[#0B0E14]/88 border border-white/10 rounded-lg px-3 py-1.5 flex items-center gap-3 w-fit">
              <div className="flex items-baseline gap-1">
                <span className="font-display text-2xl font-bold text-white tabular-nums leading-none">
                  {telemetry.speedKmh}
                </span>
                <span className="text-[10px] text-slate-400">km/h</span>
              </div>
              <div className="h-5 w-px bg-white/10" />
              <span
                className={`font-display text-lg font-bold tabular-nums leading-none ${
                  isRedline ? 'text-[#FF3B30]' : 'text-white'
                }`}
              >
                {gearLabel}
              </span>
              <div className="w-16 space-y-1">
                <div className="h-1.5 w-full bg-white/10 rounded-sm overflow-hidden">
                  <div
                    className={`h-full ${isRedline ? 'bg-[#FF3B30]' : 'bg-amber-400'}`}
                    style={{ width: `${rpmPct}%` }}
                  />
                </div>
                <div className="h-1 w-full bg-white/10 rounded-sm overflow-hidden">
                  <div className="h-full bg-cyan-400" style={{ width: `${nitroPct}%` }} />
                </div>
              </div>
            </div>
          )}

          {/* Active Story Mission Banner */}
          {activeStoryMission && (
            <div className="bg-[#0B0E14]/92 border border-violet-400/45 rounded-lg px-3 py-1.5 sm:px-3.5 sm:py-2 flex items-center gap-2.5 max-w-[260px] sm:max-w-sm">
              <Flag className="w-4 h-4 text-violet-400 shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="text-[10px] sm:text-[11px] font-medium text-violet-300 truncate">
                  {activeStoryMission.title}
                </div>
                <div className="text-[11px] sm:text-xs text-slate-200 truncate">
                  {activeStoryMission.targetLabel}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="font-mono-tabular text-xs font-bold text-white">
                  {storyDistM}m
                </div>
                <div className="font-mono-tabular text-[10px] text-amber-400">
                  +{activeStoryMission.rewardTokens}
                </div>
              </div>
            </div>
          )}

          {/* Active Courier Delivery Objective Banner */}
          {activeDelivery && deliveryTargetBiz && (
            <div className="bg-[#0B0E14]/92 border border-cyan-400/35 rounded-lg px-3 py-1.5 sm:px-3.5 sm:py-2 flex items-center gap-2.5 max-w-[240px] sm:max-w-sm">
              <Package className="w-4 h-4 text-cyan-400 shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="text-[10px] sm:text-[11px] font-medium text-cyan-300 truncate">
                  {deliveryTargetBiz.name} ({deliveryTargetBiz.localityName})
                </div>
                <div className="text-[11px] sm:text-xs text-slate-200 truncate">{activeDelivery.label}</div>
              </div>
              <div className="text-right shrink-0">
                <div className="font-mono-tabular text-xs font-bold text-white">
                  {deliveryDistM}m
                </div>
                <div className="font-mono-tabular text-[10px] text-amber-400">
                  +{activeDelivery.rewardTokens}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Top-Right Action Bar & World MiniMap */}
        <div className="flex flex-col items-end gap-2 shrink-0">
          <div className="flex flex-wrap items-center justify-end gap-1 sm:gap-1.5 pointer-events-auto max-w-[180px] sm:max-w-none">
            {onOpenWorldSim && (
              <button
                type="button"
                onClick={() => onOpenWorldSim('pulse')}
                title="Living World Economy, Citizens & Transit"
                className="min-h-[40px] px-2.5 py-2 rounded-lg bg-[#0B0E14]/90 border border-white/10 text-slate-200 hover:bg-[#191F29] transition-colors flex items-center gap-1.5 text-xs font-medium cursor-pointer"
              >
                <Globe className="w-4 h-4 text-cyan-400" />
                <span className="hidden xs:inline sm:inline font-mono-tabular">Day {worldDayNum}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenWorldMap}
              title="Open World Map (Tab)"
              className="min-h-[40px] px-2.5 py-2 rounded-lg bg-[#0B0E14]/90 border border-white/10 text-slate-200 hover:bg-[#191F29] transition-colors flex items-center gap-1.5 text-xs font-medium cursor-pointer"
            >
              <MapIcon className="w-4 h-4 text-[#FF3B30]" />
              <span className="hidden xs:inline sm:inline">Map</span>
            </button>

            <button
              type="button"
              onClick={() => setEnvOpen((v) => !v)}
              title="Time & Weather Controls"
              className={`min-h-[40px] min-w-[40px] px-2.5 py-2 rounded-lg border transition-colors flex items-center justify-center gap-1.5 text-xs font-medium cursor-pointer ${
                envOpen
                  ? 'bg-[#FF3B30] border-[#FF3B30] text-white'
                  : 'bg-[#0B0E14]/90 border-white/10 text-slate-200 hover:bg-[#191F29]'
              }`}
            >
              <CloudRain className="w-4 h-4" />
              <span className="hidden sm:inline">{WEATHER_CONFIGS[weather].label}</span>
              <span className="font-mono-tabular text-slate-300 hidden md:inline">
                {formatClock24(timeOfDay)}
              </span>
            </button>

            {worldTelemetry.drivingStreetCarName && !isWalking && (
              <button
                type="button"
                onClick={onRestorePersonalCar}
                title="Deliver your personal garage car"
                className="min-h-[40px] min-w-[40px] px-2.5 py-2 rounded-lg bg-[#0B0E14]/90 border border-amber-400/35 text-amber-300 hover:bg-[#191F29] transition-colors flex items-center justify-center gap-1.5 text-xs font-medium cursor-pointer"
              >
                <Car className="w-4 h-4" />
                <span className="hidden md:inline">My Car</span>
              </button>
            )}

            <button
              type="button"
              onClick={onToggleWalkOrHouse}
              disabled={!canExitCar}
              title="Exit / Enter Car, Street Car or House (F)"
              className="min-h-[40px] min-w-[40px] px-2.5 py-2 rounded-lg bg-[#0B0E14]/90 border border-white/10 text-slate-200 hover:bg-[#191F29] disabled:opacity-50 transition-colors flex items-center justify-center gap-1.5 text-xs font-medium cursor-pointer"
            >
              {isWalking ? (
                nearHouse ? (
                  <DoorOpen className="w-4 h-4 text-amber-400" />
                ) : (
                  <Car className="w-4 h-4 text-emerald-400" />
                )
              ) : (
                <Footprints className="w-4 h-4 text-amber-400" />
              )}
              <span className="hidden md:inline">{interactLabel}</span>
            </button>

            {isWalking ? (
              <button
                type="button"
                onClick={onCycleWalkCamera}
                title="Switch In-Person / 3rd-Person View (C)"
                className="min-h-[40px] min-w-[40px] px-2.5 py-2 rounded-lg bg-[#0B0E14]/90 border border-white/10 text-slate-200 hover:bg-[#191F29] transition-colors flex items-center justify-center gap-1.5 text-xs font-medium cursor-pointer"
              >
                <Eye className="w-4 h-4 text-cyan-400" />
                <span className="hidden lg:inline">
                  {walkingViewMode === 'first' ? 'In-Person (C)' : '3rd-Person (C)'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onCycleCamera}
                title="Cycle Camera (C)"
                className="min-h-[40px] min-w-[40px] px-2.5 py-2 rounded-lg bg-[#0B0E14]/90 border border-white/10 text-slate-200 hover:bg-[#191F29] transition-colors flex items-center justify-center gap-1.5 text-xs font-medium cursor-pointer"
              >
                <Camera className="w-4 h-4 text-[#FF3B30]" />
                <span className="capitalize hidden lg:inline">{cameraMode}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onResetCar}
              title="Reset Car to Highway (R)"
              className="min-h-[40px] min-w-[40px] p-2 rounded-lg bg-[#0B0E14]/90 border border-white/10 text-slate-200 hover:bg-[#191F29] transition-colors flex items-center justify-center cursor-pointer"
              aria-label="Reset Car to Highway"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            {!isWalking && onToggleHeadlights && (
              <button
                type="button"
                onClick={onToggleHeadlights}
                title="Toggle Headlights (L)"
                className={`min-h-[40px] min-w-[40px] p-2 rounded-lg border transition-colors flex items-center justify-center cursor-pointer ${
                  worldTelemetry.headlightsOn
                    ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                    : 'bg-[#0B0E14]/90 border-white/10 text-slate-400 hover:bg-[#191F29]'
                }`}
                aria-label="Toggle Headlights"
              >
                <Lightbulb className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={onToggleMute}
              title="Toggle Audio (M)"
              className="min-h-[40px] min-w-[40px] p-2 rounded-lg bg-[#0B0E14]/90 border border-white/10 text-slate-200 hover:bg-[#191F29] transition-colors flex items-center justify-center cursor-pointer"
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            >
              {muted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onPause}
              title="Pause (Esc)"
              className="min-h-[40px] min-w-[40px] p-2 rounded-lg bg-[#0B0E14]/90 border border-white/10 text-slate-200 hover:bg-[#191F29] transition-colors flex items-center justify-center cursor-pointer"
              aria-label="Pause"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>

          {/* Environment Panel */}
          {envOpen && (
            <div className="pointer-events-auto w-72 max-w-[calc(100vw-2rem)] sm:w-80 bg-[#0B0E14]/95 border border-white/12 rounded-xl p-3.5 space-y-3">
              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-200">
                    <Sun className="w-3.5 h-3.5 text-amber-400" />
                    Time of Day
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-tabular text-slate-300">
                      {formatClock24(timeOfDay)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setAutoDayNight(!autoDayNight)}
                      className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer ${
                        autoDayNight
                          ? 'bg-[#FF3B30] text-white'
                          : 'bg-[#19202D] text-slate-400 hover:text-white'
                      }`}
                    >
                      {autoDayNight ? 'Auto' : 'Manual'}
                    </button>
                  </div>
                </div>
                <input
                  type="range"
                  min={0}
                  max={23.9}
                  step={0.1}
                  value={timeOfDay}
                  onChange={(e) => {
                    setAutoDayNight(false);
                    setTimeOfDay(parseFloat(e.target.value));
                  }}
                  className="w-full accent-[#FF3B30] cursor-pointer"
                />
              </div>

              <div className="h-px bg-white/10" />

              <div>
                <div className="flex items-center justify-between text-xs mb-2">
                  <span className="font-medium text-slate-200">Weather</span>
                  <button
                    type="button"
                    onClick={() => setAutoWeather(!autoWeather)}
                    className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer ${
                      autoWeather
                        ? 'bg-[#FF3B30] text-white'
                        : 'bg-[#19202D] text-slate-400 hover:text-white'
                    }`}
                  >
                    {autoWeather ? 'Auto Cycle' : 'Locked'}
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {WEATHER_ORDER.map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => {
                        setAutoWeather(false);
                        setWeather(w);
                      }}
                      className={`px-2.5 py-2 rounded-md text-xs font-medium text-left transition-colors cursor-pointer ${
                        weather === w
                          ? 'bg-[#FF3B30] text-white'
                          : 'bg-[#151B26] text-slate-300 hover:bg-[#1E2634]'
                      }`}
                    >
                      {WEATHER_CONFIGS[w].label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {!envOpen && (
            <MiniMap outline={worldRoadOutline} dots={miniMapDots} compact={isMobile} />
          )}
        </div>
      </div>

      {/* Transient Top-Center Toasts (Auto-dismiss & tap to dismiss, never blocks center view) */}
      {(tokenToast || businessToast) && (
        <div className="pointer-events-none absolute top-3 sm:top-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1.5 max-w-[min(90vw,360px)]">
          {tokenToast && (
            <button
              type="button"
              onClick={() => useGameStore.getState().setTokenToast(null)}
              className="pointer-events-auto cursor-pointer bg-[#0B0E14]/92 border border-amber-400/50 rounded-lg px-3.5 py-1.5 text-center shadow-lg backdrop-blur-sm max-w-full"
            >
              <div className="text-[10px] font-medium text-amber-300 truncate">
                {tokenToast.zoneName}
              </div>
              <div className="font-mono-tabular text-sm font-bold text-white leading-tight">
                +{tokenToast.amount} CR
              </div>
            </button>
          )}

          {businessToast && (
            <button
              type="button"
              onClick={() => useGameStore.getState().setBusinessToast(null)}
              className="pointer-events-auto cursor-pointer bg-[#0B0E14]/92 border border-cyan-400/45 rounded-lg px-3 py-1 text-[11px] font-semibold text-white text-center shadow-lg backdrop-blur-sm truncate max-w-full"
            >
              {businessToast}
            </button>
          )}
        </div>
      )}

      {/* Proximity Interaction Prompts (Anchored lower so player/car stay clear) */}
      <div className="flex flex-col items-center justify-end gap-2 mt-auto mb-2 sm:mb-3">

        {nearBusiness && (
          <div className="pointer-events-auto bg-[#0B0E14]/94 border border-white/15 rounded-lg px-3.5 py-2 flex items-center gap-2.5 max-w-[92vw]">
            <Store className="w-4 h-4 shrink-0" style={{ color: nearBusiness.accentColor }} />
            <div className="text-xs text-slate-200 truncate">
              <span className="font-semibold text-white">{nearBusiness.name}</span>
              <span className="text-slate-400 hidden sm:inline"> · Talk to {nearBusiness.npcName}</span>
            </div>
            <button
              type="button"
              onClick={onInteractBusiness}
              className="min-h-[36px] px-3 py-1.5 rounded bg-[#FF3B30] hover:bg-[#E02E24] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>{isMobile ? 'Talk' : 'Talk / Visit (E)'}</span>
            </button>
          </div>
        )}

        {nearHouse && (
          <div className="pointer-events-auto bg-[#0B0E14]/94 border border-white/15 rounded-lg px-3.5 py-2 flex items-center gap-2.5 max-w-[92vw]">
            <div className="text-xs text-slate-200 truncate">
              At doorway: <span className="font-semibold text-white">{nearHouse.name}</span>
            </div>
            <button
              type="button"
              onClick={onToggleWalkOrHouse}
              className="min-h-[36px] px-3 py-1.5 rounded bg-[#FF3B30] hover:bg-[#E02E24] text-white text-xs font-semibold cursor-pointer shrink-0"
            >
              {isWalking ? (isMobile ? 'Enter' : 'Enter (F)') : isMobile ? 'Walk' : 'Stop & Walk (F)'}
            </button>
          </div>
        )}

        {isWalking && (worldTelemetry.nearBench || worldTelemetry.sittingOnBench) && !nearBusiness && !nearHouse && (
          <div className="pointer-events-auto bg-[#0B0E14]/94 border border-emerald-400/35 rounded-lg px-3.5 py-2 flex items-center gap-2.5 max-w-[92vw]">
            <Armchair className="w-4 h-4 text-emerald-400 shrink-0" />
            <div className="text-xs text-slate-200 truncate">
              {worldTelemetry.sittingOnBench ? 'Resting on Bench (+HP/Stamina)' : 'Street Bench'}
            </div>
            {onSitBench && (
              <button
                type="button"
                onClick={onSitBench}
                className="min-h-[36px] px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer shrink-0"
              >
                {worldTelemetry.sittingOnBench ? (isMobile ? 'Stand' : 'Stand Up (E)') : isMobile ? 'Sit' : 'Sit & Rest (E)'}
              </button>
            )}
          </div>
        )}

        {nearBusStop && !nearBusiness && !nearHouse && onOpenWorldSim && (
          <div className="pointer-events-auto bg-[#0B0E14]/94 border border-cyan-400/40 rounded-lg px-3.5 py-2 flex items-center gap-2.5 max-w-[92vw]">
            <Bus className="w-4 h-4 text-cyan-400 shrink-0" />
            <div className="text-xs text-slate-200 truncate">
              <span className="font-semibold text-white">{nearBusStop.name}</span>
              <span className="text-slate-400 hidden sm:inline"> · Valley Transit Shelter</span>
            </div>
            <button
              type="button"
              onClick={() => onOpenWorldSim('transit')}
              className="min-h-[36px] px-3 py-1.5 rounded bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold cursor-pointer shrink-0"
            >
              Ride Coach
            </button>
          </div>
        )}

        {isWalking && worldTelemetry.nearStreetCarName && !nearHouse && !worldTelemetry.nearCar && (
          <div className="pointer-events-auto bg-[#0B0E14]/94 border border-emerald-400/35 rounded-lg px-3.5 py-2 flex items-center gap-2.5 max-w-[92vw]">
            <Car className="w-4 h-4 text-emerald-400 shrink-0" />
            <div className="text-xs text-slate-200 truncate">
              <span className="font-semibold text-white">{worldTelemetry.nearStreetCarName}</span>
            </div>
            <button
              type="button"
              onClick={onToggleWalkOrHouse}
              className="min-h-[36px] px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer shrink-0"
            >
              {isMobile ? 'Take Car' : 'Take Car (F)'}
            </button>
          </div>
        )}
      </div>

      {/* Bottom Row: Mobile Ergonomic Touch Pad OR Desktop Touch + Telemetry Cluster */}
      {isMobile ? (
        showTouchControls ? (
          <div className="w-full pb-1">
            <MobileTouchPad
              mode={isWalking ? 'freeroam_walk' : 'freeroam_drive'}
              transmission={transmission}
              canExitCar={canExitCar}
              nearHouse={Boolean(nearHouse)}
              nearBusiness={Boolean(nearBusiness)}
              nearStreetCar={Boolean(worldTelemetry.nearStreetCarName)}
              nearBench={Boolean(worldTelemetry.nearBench)}
              crouching={Boolean(worldTelemetry.crouching)}
              sittingOnBench={Boolean(worldTelemetry.sittingOnBench)}
              scale={mobileControlScale}
              joystickSensitivity={joystickSensitivity}
              cameraSensitivity={cameraSensitivity}
              analogSteer={touchSteeringAssist}
              tiltEnabled={tiltSteeringEnabled}
              tiltSensitivity={tiltSensitivity}
              tiltInvert={tiltInvert}
              onToggleTilt={setTiltSteeringEnabled}
              onCameraDrag={onCameraDrag}
              onTouchInput={onTouchInput}
              onManualShift={onManualShift}
              onToggleWalkOrHouse={onToggleWalkOrHouse}
              onInteractBusiness={onInteractBusiness}
              onFight={onFight}
              onJump={onJump}
              onToggleCrouch={onToggleCrouch}
              onSitBench={onSitBench}
            />
          </div>
        ) : (
          <div className="h-2" />
        )
      ) : (
        <div className="flex items-end justify-between gap-4">
          {showTouchControls ? (
            <div className="flex-1">
              <MobileTouchPad
                mode={isWalking ? 'freeroam_walk' : 'freeroam_drive'}
                transmission={transmission}
                canExitCar={canExitCar}
                nearHouse={Boolean(nearHouse)}
                nearBusiness={Boolean(nearBusiness)}
                nearStreetCar={Boolean(worldTelemetry.nearStreetCarName)}
                nearBench={Boolean(worldTelemetry.nearBench)}
                crouching={Boolean(worldTelemetry.crouching)}
                sittingOnBench={Boolean(worldTelemetry.sittingOnBench)}
                scale={mobileControlScale}
                joystickSensitivity={joystickSensitivity}
                cameraSensitivity={cameraSensitivity}
                analogSteer={touchSteeringAssist}
                tiltEnabled={tiltSteeringEnabled}
                tiltSensitivity={tiltSensitivity}
                tiltInvert={tiltInvert}
                onToggleTilt={setTiltSteeringEnabled}
                onCameraDrag={onCameraDrag}
                onTouchInput={onTouchInput}
                onManualShift={onManualShift}
                onToggleWalkOrHouse={onToggleWalkOrHouse}
                onInteractBusiness={onInteractBusiness}
                onFight={onFight}
                onJump={onJump}
                onToggleCrouch={onToggleCrouch}
                onSitBench={onSitBench}
              />
            </div>
          ) : (
            <div />
          )}

          {isWalking ? (
            <div className="bg-[#0B0E14]/90 border border-white/10 rounded-xl px-4 py-3 min-w-[270px] space-y-1.5 shrink-0">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-white">
                  On Foot · {walkingViewMode === 'first' ? 'In-Person View' : '3rd-Person'}
                  {worldTelemetry.crouching ? ' · Crouch' : worldTelemetry.sittingOnBench ? ' · Resting' : ''}
                </span>
                <button
                  type="button"
                  onClick={onFight}
                  className="pointer-events-auto inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FF3B30] hover:bg-[#E02E24] text-white text-[11px] font-semibold cursor-pointer"
                >
                  <Swords className="w-3 h-3" />
                  Fight
                </button>
              </div>
              <div className="text-xs text-slate-400">
                WASD Move · Space Jump · V Crouch · E Talk/Bench · Click/K Fight · C View
              </div>
              <div className="text-xs text-slate-300">
                {walkBoostActive
                  ? 'Espresso Sprint Boost Active'
                  : nearBusiness
                    ? `Press E to talk at ${nearBusiness.name}`
                    : worldTelemetry.nearBench
                      ? 'Press E to sit on bench & heal'
                      : nearHouse
                        ? `Press F to enter ${nearHouse.name}`
                        : worldTelemetry.nearCar
                          ? 'Press F to get back in your car'
                          : worldTelemetry.nearStreetCarName
                            ? `Press F to take ${worldTelemetry.nearStreetCarName}`
                            : 'Fight brawlers, wreck cars or steal rides'}
              </div>
            </div>
          ) : (
            <div className="bg-[#0B0E14]/90 border border-white/10 rounded-xl px-4 py-3 min-w-[225px] shrink-0">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <div className="font-display text-4xl md:text-5xl font-bold text-white tabular-nums leading-none">
                    {telemetry.speedKmh}
                  </div>
                  <div className="text-[11px] font-medium text-slate-400 mt-1 flex items-center gap-1.5">
                    <span>
                      km/h ·{' '}
                      {telemetry.surface === 'offroad'
                        ? 'Off-Road'
                        : telemetry.isDrifting
                          ? 'Drift'
                          : weather === 'rain' || weather === 'thunderstorm'
                            ? 'Wet Road'
                            : weather === 'snow'
                              ? 'Icy Road'
                              : 'Highway'}
                    </span>
                    {worldTelemetry.trafficSignalState && (
                      <span
                        className={`inline-block w-2 h-2 rounded-full ${
                          worldTelemetry.trafficSignalState === 'red'
                            ? 'bg-red-500'
                            : worldTelemetry.trafficSignalState === 'amber'
                              ? 'bg-amber-400'
                              : 'bg-emerald-400'
                        }`}
                        title={`Signal ahead: ${worldTelemetry.trafficSignalState}`}
                      />
                    )}
                  </div>
                </div>

                <div className="text-right">
                  <div className="flex items-center justify-end gap-1.5 text-[11px] font-medium text-slate-400">
                    {worldTelemetry.turnSignal === 'left' && (
                      <span className="text-amber-400 font-bold">◄</span>
                    )}
                    <span>{transmission === 'manual' ? 'Manual' : 'Auto'}</span>
                    {worldTelemetry.turnSignal === 'right' && (
                      <span className="text-amber-400 font-bold">►</span>
                    )}
                  </div>
                  <div
                    className={`font-display text-3xl font-bold tabular-nums leading-none mt-0.5 ${
                      isRedline ? 'text-[#FF3B30]' : 'text-white'
                    }`}
                  >
                    {gearLabel}
                  </div>
                </div>
              </div>

              <div className="mt-3">
                <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                  <span>RPM</span>
                  <span className="font-mono-tabular text-slate-300">{telemetry.rpm}</span>
                </div>
                <div className="h-2 w-full bg-white/10 rounded-sm overflow-hidden">
                  <div
                    className={`h-full transition-all duration-75 ${
                      isRedline ? 'bg-[#FF3B30]' : 'bg-amber-400'
                    }`}
                    style={{ width: `${rpmPct}%` }}
                  />
                </div>
              </div>

              <div className="mt-2.5">
                <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                  <span className="inline-flex items-center gap-1">
                    <Flame
                      className={`w-3 h-3 ${
                        telemetry.isNitroActive ? 'text-cyan-400' : 'text-slate-400'
                      }`}
                    />
                    Nitro
                  </span>
                  <span className="font-mono-tabular text-cyan-300">
                    {Math.round(nitroPct)}%
                  </span>
                </div>
                <div className="h-1.5 w-full bg-white/10 rounded-sm overflow-hidden">
                  <div
                    className="h-full bg-cyan-400 transition-all duration-75"
                    style={{ width: `${nitroPct}%` }}
                  />
                </div>
              </div>

              {(engineTemp > 98 || isOverheated) && (
                <div className="mt-2 flex items-center justify-between text-[11px]">
                  <span className="inline-flex items-center gap-1 text-slate-400">
                    <Thermometer
                      className={`w-3 h-3 ${isOverheated ? 'text-red-400 animate-pulse' : 'text-amber-400'}`}
                    />
                    Engine
                  </span>
                  <span
                    className={`font-mono-tabular font-semibold ${
                      isOverheated ? 'text-red-400' : 'text-amber-300'
                    }`}
                  >
                    {isOverheated ? `OVERHEAT ${engineTemp}°C` : `${engineTemp}°C`}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
