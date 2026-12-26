import { useGameStore } from '../store/useGameStore';
import { detectHardwareTier } from '../game/performance/MobilePerformanceManager';
import { CameraMode, GraphicsQuality, TransmissionMode } from '../types/game';
import { requestTiltPermission } from '../hooks/useTiltSteering';

interface PauseOverlayProps {
  onResume: () => void;
  onRestart: () => void;
  onExitToSetup: () => void;
  onChangeGraphics: (q: GraphicsQuality) => void;
}

export function PauseOverlay({
  onResume,
  onRestart,
  onExitToSetup,
  onChangeGraphics,
}: PauseOverlayProps) {
  const {
    playMode,
    cameraMode,
    transmission,
    graphicsQuality,
    autoGraphics,
    muted,
    audioVolume,
    showTouchControls,
    steeringSensitivity,
    mobileControlScale,
    joystickSensitivity,
    cameraSensitivity,
    touchSteeringAssist,
    tiltSteeringEnabled,
    tiltSensitivity,
    tiltInvert,
    setCameraMode,
    setTransmission,
    setGraphicsQuality,
    setAutoGraphics,
    toggleMuted,
    setAudioVolume,
    setShowTouchControls,
    setSteeringSensitivity,
    setMobileControlScale,
    setJoystickSensitivity,
    setCameraSensitivity,
    setTouchSteeringAssist,
    setTiltSteeringEnabled,
    setTiltSensitivity,
    setTiltInvert,
  } = useGameStore();

  const isFreeRoam = playMode === 'freeroam';
  const isMultiplayer = playMode === 'multiplayer';
  const detectedTier = detectHardwareTier(false);

  const handleQuality = (q: GraphicsQuality) => {
    setGraphicsQuality(q);
    onChangeGraphics(q);
  };

  return (
    <div className="absolute inset-0 z-30 bg-[#090B0F]/82 flex items-center justify-center pt-safe pb-safe px-safe sm:p-4">
      <div className="w-full max-w-md max-h-[92dvh] overflow-y-auto mobile-scroll bg-[#11151C] border border-white/12 rounded-xl p-5 sm:p-6 space-y-5">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">
            {isFreeRoam ? 'Free Roam Paused' : 'Race Paused'}
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            {isFreeRoam
              ? 'Adjust driving settings or resume exploring Redline Valley.'
              : 'Adjust driving settings or resume on track.'}
          </p>
        </div>

        <div className="space-y-3">
          {/* Camera Mode */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm text-slate-300">Camera</span>
            <div className="flex flex-wrap gap-1 p-1 bg-[#181E29] rounded-lg">
              {(['chase', 'bonnet', 'cockpit', 'cinematic'] as CameraMode[]).map((cam) => (
                <button
                  key={cam}
                  type="button"
                  onClick={() => setCameraMode(cam)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md capitalize cursor-pointer ${
                    cameraMode === cam ? 'bg-[#FF3B30] text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {cam}
                </button>
              ))}
            </div>
          </div>

          {/* Transmission */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm text-slate-300">Gearbox</span>
            <div className="flex gap-1 p-1 bg-[#181E29] rounded-lg">
              {(['auto', 'manual'] as TransmissionMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setTransmission(mode)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize cursor-pointer ${
                    transmission === mode ? 'bg-[#FF3B30] text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {mode === 'auto' ? 'Automatic' : 'Manual'}
                </button>
              ))}
            </div>
          </div>

          {/* Graphics */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm text-slate-300">
                Graphics{' '}
                <span className="text-[10px] uppercase text-slate-400">
                  ({detectedTier} tier)
                </span>
              </span>
              <div className="flex flex-wrap gap-1 p-1 bg-[#181E29] rounded-lg">
                <button
                  type="button"
                  onClick={() => setAutoGraphics(true)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                    autoGraphics ? 'bg-[#FF3B30] text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Auto
                </button>
                {(['low', 'medium', 'high', 'ultra', 'cinematic'] as GraphicsQuality[]).map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => handleQuality(q)}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-md capitalize cursor-pointer ${
                      !autoGraphics && graphicsQuality === q
                        ? 'bg-[#FF3B30] text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Audio & Volume */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm text-slate-300">Audio</span>
              <div className="flex items-center gap-2">
                <span className="font-mono-tabular text-xs text-slate-400">
                  {Math.round(audioVolume * 100)}%
                </span>
                <button
                  type="button"
                  onClick={toggleMuted}
                  className="min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-md bg-[#181E29] text-slate-200 hover:bg-[#222938] cursor-pointer"
                >
                  {muted ? 'Muted' : 'Sound On'}
                </button>
              </div>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : audioVolume}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (muted && v > 0) toggleMuted();
                setAudioVolume(v);
              }}
              className="w-full accent-[#FF3B30] cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-sm text-slate-300">Touch Controls</span>
            <button
              type="button"
              onClick={() => setShowTouchControls(!showTouchControls)}
              className="min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-md bg-[#181E29] text-slate-200 hover:bg-[#222938] cursor-pointer"
            >
              {showTouchControls ? 'Shown' : 'Hidden'}
            </button>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-sm text-slate-300">Touch Steering Assist</span>
            <button
              type="button"
              onClick={() => setTouchSteeringAssist(!touchSteeringAssist)}
              className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                touchSteeringAssist
                  ? 'bg-[#FF3B30] text-white'
                  : 'bg-[#181E29] text-slate-300 hover:bg-[#222938]'
              }`}
            >
              {touchSteeringAssist ? 'Analog + Assist' : 'Classic Steer'}
            </button>
          </div>

          <div className="space-y-2 rounded-lg bg-[#161C26] border border-white/8 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm text-slate-200">Phone Tilt Steering</span>
              <button
                type="button"
                onClick={() => {
                  if (tiltSteeringEnabled) {
                    setTiltSteeringEnabled(false);
                    return;
                  }
                  void requestTiltPermission().then((perm) => {
                    if (perm !== 'denied') setTiltSteeringEnabled(true);
                  });
                }}
                className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                  tiltSteeringEnabled
                    ? 'bg-emerald-500 text-black font-semibold'
                    : 'bg-[#1F2633] text-slate-300 hover:bg-[#283142]'
                }`}
              >
                {tiltSteeringEnabled ? 'Tilt + Touch On' : 'Off (Touch Only)'}
              </button>
            </div>
            {tiltSteeringEnabled && (
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">Tilt Sensitivity</span>
                  <span className="font-mono-tabular text-amber-400 font-semibold">
                    {tiltSensitivity.toFixed(1)}x
                  </span>
                </div>
                <input
                  type="range"
                  min={0.6}
                  max={1.8}
                  step={0.1}
                  value={tiltSensitivity}
                  onChange={(e) => setTiltSensitivity(parseFloat(e.target.value))}
                  className="w-full accent-[#FF3B30] cursor-pointer"
                />
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">Invert Tilt Direction</span>
                  <button
                    type="button"
                    onClick={() => setTiltInvert(!tiltInvert)}
                    className={`min-h-[32px] px-2.5 py-1 rounded text-xs font-medium cursor-pointer ${
                      tiltInvert ? 'bg-[#FF3B30] text-white' : 'bg-[#1F2633] text-slate-300'
                    }`}
                  >
                    {tiltInvert ? 'Inverted' : 'Normal'}
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="pt-1 space-y-1.5">
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-300">Steering Sensitivity</span>
              <span className="font-mono-tabular text-xs font-semibold text-amber-400">
                {steeringSensitivity.toFixed(2)}x
              </span>
            </div>
            <input
              type="range"
              min={0.3}
              max={1.5}
              step={0.05}
              value={steeringSensitivity}
              onChange={(e) => setSteeringSensitivity(parseFloat(e.target.value))}
              className="w-full accent-[#FF3B30] cursor-pointer"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300">Pad Size</span>
                <span className="font-mono-tabular text-amber-400">
                  {Math.round(mobileControlScale * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.75}
                max={1.35}
                step={0.05}
                value={mobileControlScale}
                onChange={(e) => setMobileControlScale(parseFloat(e.target.value))}
                className="w-full accent-[#FF3B30] cursor-pointer"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300">Stick Sens</span>
                <span className="font-mono-tabular text-amber-400">
                  {joystickSensitivity.toFixed(1)}x
                </span>
              </div>
              <input
                type="range"
                min={0.5}
                max={1.8}
                step={0.1}
                value={joystickSensitivity}
                onChange={(e) => setJoystickSensitivity(parseFloat(e.target.value))}
                className="w-full accent-[#FF3B30] cursor-pointer"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300">Cam Look</span>
                <span className="font-mono-tabular text-amber-400">
                  {cameraSensitivity.toFixed(1)}x
                </span>
              </div>
              <input
                type="range"
                min={0.4}
                max={2.0}
                step={0.1}
                value={cameraSensitivity}
                onChange={(e) => setCameraSensitivity(parseFloat(e.target.value))}
                className="w-full accent-[#FF3B30] cursor-pointer"
              />
            </div>
          </div>

          <div className="rounded-lg bg-[#161C26] border border-white/8 px-3 py-2.5 text-[11px] text-slate-400 space-y-1">
            <div className="font-semibold text-slate-300">Controls</div>
            <div>Drive: WASD · Space Drift · Shift N2O · H Horn · L Lights · Z/X Signals</div>
            <div>Explore: F Enter/Exit · E Interact · Space Jump · Click/K Fight · Tab Map</div>
          </div>
        </div>

        <div className="pt-2 flex flex-col gap-2">
          <button
            type="button"
            onClick={onResume}
            className="min-h-[44px] w-full py-2.5 px-4 rounded-lg bg-[#FF3B30] hover:bg-[#E02E24] text-white font-semibold text-sm cursor-pointer"
          >
            {isFreeRoam ? 'Resume Driving' : 'Resume Race'}
          </button>
          <div className={isMultiplayer ? 'grid grid-cols-1' : 'grid grid-cols-2 gap-2'}>
            {!isMultiplayer && (
              <button
                type="button"
                onClick={onRestart}
                className="min-h-[44px] py-2.5 px-4 rounded-lg bg-[#1A202B] hover:bg-[#232B39] text-slate-200 font-medium text-sm cursor-pointer"
              >
                {isFreeRoam ? 'Respawn Home' : 'Restart'}
              </button>
            )}
            <button
              type="button"
              onClick={onExitToSetup}
              className="min-h-[44px] py-2.5 px-4 rounded-lg bg-[#1A202B] hover:bg-[#232B39] text-slate-200 font-medium text-sm cursor-pointer"
            >
              {isMultiplayer ? 'Leave Online Race' : 'Back to Garage'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
