import { Camera, Pause, RotateCcw, Volume2, VolumeX, Flame, Thermometer } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import { MiniMap } from './MiniMap';
import { MobileTouchPad } from './MobileTouchPad';
import { formatRaceTime } from '../utils/formatTime';
import { ControlInputs } from '../types/game';
import { useViewport } from '../hooks/useViewport';

interface RaceHUDProps {
  onCycleCamera: () => void;
  onPause: () => void;
  onResetCar: () => void;
  onToggleMute: () => void;
  onTouchInput: (partial: Partial<ControlInputs>) => void;
  onCameraDrag?: (dx: number, dy: number) => void;
  onManualShift: (delta: 1 | -1) => void;
}

export function RaceHUD({
  onCycleCamera,
  onPause,
  onResetCar,
  onToggleMute,
  onTouchInput,
  onCameraDrag,
  onManualShift,
}: RaceHUDProps) {
  const {
    playMode,
    raceMode,
    phase,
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
    setTiltSteeringEnabled,
    telemetry,
    trackOutline,
    lapNotification,
    save,
  } = useGameStore();
  const { isMobile } = useViewport();

  const isTimeTrial = playMode === 'race' && raceMode === 'time_trial';
  const gearLabel =
    telemetry.gear === -1 ? 'R' : telemetry.gear === 0 ? 'N' : String(telemetry.gear);
  const rpmPct = Math.min(100, Math.max(0, (telemetry.rpm / telemetry.maxRpm) * 100));
  const nitroPct = Math.min(100, (telemetry.nitro / Math.max(1, telemetry.maxNitro)) * 100);
  const isRedline = telemetry.rpm >= 7300;
  const engineTemp = Math.round(telemetry.engineTemp ?? 85);
  const isOverheated = Boolean(telemetry.overheated);
  const speedRushIntensity = Math.min(
    1,
    Math.max(0, (telemetry.speedKmh - 165) / 110) + (telemetry.isNitroActive ? 0.35 : 0),
  );

  // On narrow screens when touch pad is shown, dock speedometer cleanly at top so bottom thumb zone is unobstructed
  const compactTouchLayout = isMobile || showTouchControls;

  return (
    <div className="absolute inset-0 z-10 pointer-events-none flex flex-col justify-between pt-safe pb-safe px-safe md:p-6">
      {/* Peripheral Speed-Rush Vignette above 165 km/h or Nitro */}
      {speedRushIntensity > 0.02 && (
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none transition-opacity duration-150"
          style={{
            opacity: speedRushIntensity * 0.55,
            background: telemetry.isNitroActive
              ? 'radial-gradient(circle at 50% 50%, transparent 56%, rgba(6, 182, 212, 0.22) 86%, rgba(255, 59, 48, 0.35) 100%)'
              : 'radial-gradient(circle at 50% 50%, transparent 60%, rgba(15, 23, 42, 0.45) 90%, rgba(255, 59, 48, 0.22) 100%)',
          }}
        />
      )}

      {/* Top Row: Position/Lap/Timers (Left) + Action Icons & MiniMap (Right) */}
      <div className="flex items-start justify-between gap-2 sm:gap-4 relative z-10">
        <div className="flex flex-col gap-1.5">
          {/* Top-Left Telemetry */}
          <div className="bg-[#0B0E14]/88 border border-white/10 rounded-lg px-3 py-2 sm:px-4 sm:py-3 flex items-center gap-3 sm:gap-5">
            {isTimeTrial ? (
              <div>
                <div className="text-[10px] sm:text-[11px] font-medium text-slate-400">Session</div>
                <div className="font-display text-base sm:text-2xl font-bold text-[#FF3B30] leading-tight">
                  Time Trial
                </div>
              </div>
            ) : (
              <div>
                <div className="text-[10px] sm:text-[11px] font-medium text-slate-400">Pos</div>
                <div className="font-display text-xl sm:text-3xl font-bold text-white tabular-nums leading-tight">
                  <span className="text-[#FF3B30]">{telemetry.position}</span>
                  <span className="text-slate-500 text-sm sm:text-lg">/{telemetry.totalRacers}</span>
                </div>
              </div>
            )}

            <div className="h-7 sm:h-9 w-px bg-white/10" />

            <div>
              <div className="text-[10px] sm:text-[11px] font-medium text-slate-400">Lap</div>
              <div className="font-display text-xl sm:text-3xl font-bold text-white tabular-nums leading-tight">
                {telemetry.lap}
                <span className="text-slate-500 text-sm sm:text-lg">/{telemetry.totalLaps}</span>
              </div>
            </div>

            {isMobile && (
              <>
                <div className="h-7 w-px bg-white/10" />
                <div>
                  <div className="text-[10px] font-medium text-slate-400">Time</div>
                  <div className="font-mono-tabular text-xs font-bold text-white leading-tight">
                    {formatRaceTime(telemetry.currentLapMs)}
                  </div>
                </div>
              </>
            )}

            <div className="h-9 w-px bg-white/10 hidden sm:block" />

            <div className="hidden sm:grid grid-cols-2 gap-x-5 gap-y-0.5 text-xs">
              <span className="text-slate-400">Current Lap</span>
              <span className="font-mono-tabular text-white font-medium text-right">
                {formatRaceTime(telemetry.currentLapMs)}
              </span>
              <span className="text-slate-400">
                {isTimeTrial ? 'Record Lap' : 'Best Lap'}
              </span>
              <span className="font-mono-tabular text-amber-400 font-medium text-right">
                {formatRaceTime(telemetry.bestLapMs ?? (isTimeTrial ? save.stats.bestLapMs : null))}
              </span>
              {typeof telemetry.lapDeltaMs === 'number' && (
                <>
                  <span className="text-slate-400">Split Delta</span>
                  <span
                    className={`font-mono-tabular font-semibold text-right ${
                      telemetry.lapDeltaMs <= 0 ? 'text-emerald-400' : 'text-amber-400'
                    }`}
                  >
                    {telemetry.lapDeltaMs <= 0 ? '' : '+'}
                    {(telemetry.lapDeltaMs / 1000).toFixed(2)}s
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Mobile Compact Speed/Gear/Nitro Strip tucked cleanly under top-left telemetry */}
          {isMobile && (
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
              {isOverheated && (
                <span className="px-1.5 py-0.5 rounded bg-red-500/20 border border-red-400/50 text-red-300 font-semibold text-[10px] animate-pulse">
                  {engineTemp}°C
                </span>
              )}
            </div>
          )}
        </div>

        {/* Top-Right MiniMap + Action Icons */}
        <div className="flex flex-col items-end gap-2">
          <div className="flex items-center gap-1.5 pointer-events-auto">
            <button
              type="button"
              onClick={onCycleCamera}
              title="Cycle Camera (C)"
              className="min-h-[40px] min-w-[40px] px-2.5 py-2 rounded-lg bg-[#0B0E14]/88 border border-white/10 text-slate-200 hover:bg-[#191F29] transition-colors flex items-center justify-center gap-1.5 text-xs font-medium cursor-pointer"
            >
              <Camera className="w-4 h-4 text-[#FF3B30]" />
              <span className="capitalize hidden sm:inline">{cameraMode}</span>
            </button>

            <button
              type="button"
              onClick={onResetCar}
              title="Reset Car to Track (R)"
              className="min-h-[40px] min-w-[40px] p-2 rounded-lg bg-[#0B0E14]/88 border border-white/10 text-slate-200 hover:bg-[#191F29] transition-colors flex items-center justify-center cursor-pointer"
              aria-label="Reset Car to Track"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              title="Toggle Audio (M)"
              className="min-h-[40px] min-w-[40px] p-2 rounded-lg bg-[#0B0E14]/88 border border-white/10 text-slate-200 hover:bg-[#191F29] transition-colors flex items-center justify-center cursor-pointer"
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            >
              {muted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onPause}
              title="Pause Race (Esc)"
              className="min-h-[40px] min-w-[40px] p-2 rounded-lg bg-[#0B0E14]/88 border border-white/10 text-slate-200 hover:bg-[#191F29] transition-colors flex items-center justify-center cursor-pointer"
              aria-label="Pause Race"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>

          <MiniMap outline={trackOutline} dots={telemetry.mapDots} compact={isMobile} />
        </div>
      </div>

      {/* Center Banners: Countdown / Lap Split / Wrong Way */}
      <div className="flex flex-col items-center justify-center gap-3 my-auto">
        {phase === 'countdown' && (
          <div className="bg-[#0B0E14]/92 border border-white/15 rounded-xl px-8 py-5 text-center">
            <div className="text-xs font-medium text-slate-400 mb-1">Starting Grid</div>
            <div className="font-display text-6xl md:text-7xl font-bold text-[#FF3B30] tabular-nums">
              {telemetry.countdownValue > 0 ? telemetry.countdownValue : 'GO'}
            </div>
          </div>
        )}

        {phase === 'racing' && telemetry.wrongWay && (
          <div className="bg-[#FF3B30] text-white px-5 py-2 rounded-lg font-display text-base sm:text-lg font-bold tracking-wide">
            Wrong Way — Turn Around
          </div>
        )}

        {phase === 'racing' && lapNotification && (
          <div className="bg-[#0B0E14]/92 border border-white/15 rounded-lg px-5 py-2.5 text-center">
            <div className="text-xs text-slate-400">Lap {lapNotification.lap - 1} Completed</div>
            <div className="font-mono-tabular text-lg font-bold text-white">
              {formatRaceTime(lapNotification.timeMs)}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Row: Ergonomic Mobile Touch Pad OR Desktop Speedometer Cluster */}
      {isMobile ? (
        compactTouchLayout && showTouchControls ? (
          <div className="w-full pb-1">
            <MobileTouchPad
              mode="race"
              transmission={transmission}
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
                mode="race"
                transmission={transmission}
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
              />
            </div>
          ) : (
            <div />
          )}

          {/* Desktop Speedometer, Tachometer, Gear & Nitro */}
          <div className="bg-[#0B0E14]/90 border border-white/10 rounded-xl px-4 py-3 min-w-[215px] shrink-0">
            <div className="flex items-end justify-between gap-4">
              <div>
                <div className="font-display text-4xl md:text-5xl font-bold text-white tabular-nums leading-none">
                  {telemetry.speedKmh}
                </div>
                <div className="text-[11px] font-medium text-slate-400 mt-1 flex items-center gap-1.5">
                  <span>
                    km/h · {telemetry.surface === 'offroad' ? 'Off-Track' : telemetry.isDrifting ? 'Drift' : 'Grip'}
                  </span>
                  {telemetry.isSlipstreaming && (
                    <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 border border-cyan-400/50 text-cyan-300 font-semibold text-[10px]">
                      DRAFT
                    </span>
                  )}
                </div>
              </div>

              <div className="text-right">
                <div className="text-[11px] font-medium text-slate-400">
                  {transmission === 'manual' ? 'Manual' : 'Auto'}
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
                  <Flame className={`w-3 h-3 ${telemetry.isNitroActive ? 'text-cyan-400' : 'text-slate-400'}`} />
                  Nitro
                </span>
                <span className="font-mono-tabular text-cyan-300">{Math.round(nitroPct)}%</span>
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
        </div>
      )}
    </div>
  );
}
