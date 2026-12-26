import { Volume2, VolumeX, Play, Gamepad2, ArrowLeft, CheckCircle2, Trophy, Timer } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import {
  DifficultyLevel,
  GraphicsQuality,
  RaceMode,
  TransmissionMode,
  WeatherType,
} from '../types/game';
import { CIRCUIT_TRACKS, WEATHER_CONFIGS } from '../data/phase3WorldContent';
import {
  countClearedCareerEvents,
  isCareerEventCleared,
  REGIONAL_CAREER_EVENTS,
} from '../data/phase6CareerContent';
import { formatRaceTime } from '../utils/formatTime';

interface SetupOverlayProps {
  onStartRace: () => void;
  onBackToGarage: () => void;
  onChangeGraphics: (q: GraphicsQuality) => void;
}

const QUICK_WEATHER_OPTIONS: WeatherType[] = [
  'sunny',
  'cloudy',
  'rain',
  'thunderstorm',
  'fog',
  'snow',
  'dust-storm',
];

export function SetupOverlay({
  onStartRace,
  onBackToGarage,
  onChangeGraphics,
}: SetupOverlayProps) {
  const {
    raceMode,
    selectedTrackId,
    selectedEventId,
    raceWeather,
    raceTimePreset,
    transmission,
    difficulty,
    totalLaps,
    graphicsQuality,
    muted,
    showTouchControls,
    engineReady,
    save,
    setRaceMode,
    setSelectedTrackId,
    selectCareerEvent,
    setRaceWeather,
    setRaceTimePreset,
    setTransmission,
    setDifficulty,
    setTotalLaps,
    setGraphicsQuality,
    toggleMuted,
    setShowTouchControls,
    getActiveRacer,
    getActiveEffectiveCar,
  } = useGameStore();

  const activeRacer = getActiveRacer();
  const activeCar = getActiveEffectiveCar();
  const selectedCareerEvt =
    REGIONAL_CAREER_EVENTS.find((e) => e.id === selectedEventId) ||
    REGIONAL_CAREER_EVENTS[0];
  const activeTrackInfo =
    CIRCUIT_TRACKS.find(
      (t) => t.id === (raceMode === 'career' ? selectedCareerEvt.trackId : selectedTrackId),
    ) || CIRCUIT_TRACKS[0];
  const clearedCount = countClearedCareerEvents(save.stats.careerMask);

  const activeWeatherLabel =
    raceMode === 'career'
      ? WEATHER_CONFIGS[selectedCareerEvt.weather].label
      : WEATHER_CONFIGS[raceWeather].label;

  const handleQuality = (q: GraphicsQuality) => {
    setGraphicsQuality(q);
    onChangeGraphics(q);
  };

  return (
    <div className="absolute inset-0 z-20 flex flex-col justify-between pointer-events-none pt-safe pb-safe px-safe md:p-7 bg-gradient-to-t md:bg-gradient-to-r from-[#090B0F]/94 via-[#090B0F]/55 to-transparent">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-4 pointer-events-auto">
        <div className="flex items-center gap-2.5 sm:gap-4 min-w-0">
          <button
            type="button"
            onClick={onBackToGarage}
            className="min-h-[40px] px-3 sm:px-3.5 py-2 rounded-lg bg-[#11151C]/90 border border-white/10 text-slate-200 hover:bg-[#191F29] transition-colors flex items-center gap-1.5 text-xs md:text-sm font-medium cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Garage</span>
          </button>

          <div className="min-w-0">
            <h1 className="font-display text-lg sm:text-xl md:text-3xl font-bold tracking-tight text-white truncate">
              {raceMode === 'career' ? selectedCareerEvt.name : activeTrackInfo.name}
            </h1>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] sm:text-xs text-slate-400 mt-0.5">
              <span>{activeTrackInfo.zone}</span>
              <span aria-hidden="true">·</span>
              <span>{activeTrackInfo.lengthLabel}</span>
              <span aria-hidden="true" className="hidden sm:inline">·</span>
              <span className="hidden sm:inline">{activeWeatherLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="text-amber-400 font-mono-tabular">
                {save.tokens.toLocaleString()} CR
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={toggleMuted}
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          className="min-h-[40px] min-w-[40px] flex items-center justify-center gap-2 px-3 sm:px-3.5 py-2 rounded-lg bg-[#11151C]/90 border border-white/10 text-slate-200 hover:bg-[#191F29] transition-colors text-sm font-medium cursor-pointer shrink-0"
        >
          {muted ? (
            <VolumeX className="w-4 h-4 text-slate-400" />
          ) : (
            <Volume2 className="w-4 h-4 text-[#FF3B30]" />
          )}
          <span className="hidden sm:inline">{muted ? 'Muted' : 'Audio On'}</span>
        </button>
      </div>

      {/* Main Left Panel / Mobile Bottom Sheet */}
      <div className="mt-auto md:my-auto max-w-lg w-full max-h-[58dvh] md:max-h-[82dvh] overflow-y-auto mobile-scroll pointer-events-auto bg-[#0D1118]/94 border border-white/10 rounded-t-2xl md:rounded-xl p-4 sm:p-5 space-y-4">
        {/* Car & Driver Summary */}
        <div>
          <div className="text-xs font-medium text-slate-400">
            Driver: {activeRacer.name} ({activeRacer.perk.label})
          </div>
          <div className="flex items-baseline justify-between mt-1">
            <h2 className="font-display text-lg font-bold text-white">
              {activeCar.brand} {activeCar.name}
            </h2>
            <span className="font-display text-sm font-bold text-[#FF3B30] tabular-nums">
              PI {activeCar.pi}
            </span>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-400 mt-0.5 capitalize">
            <span>{activeCar.carClass} Class</span>
            <span aria-hidden="true">·</span>
            <span>{activeCar.topSpeedKmh} km/h</span>
            <span aria-hidden="true">·</span>
            <span>{raceMode === 'time_trial' ? 'Solo Hot-Lap' : '4 Grid Racers'}</span>
          </div>
        </div>

        {/* Mode Segmented Selector */}
        <div className="grid grid-cols-3 gap-1 p-1 bg-[#161C26] rounded-lg border border-white/8">
          {(
            [
              { id: 'career', label: 'Career' },
              { id: 'quick', label: 'Quick Race' },
              { id: 'time_trial', label: 'Time Trial' },
            ] as Array<{ id: RaceMode; label: string }>
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setRaceMode(m.id)}
              className={`py-2 px-2.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                raceMode === m.id
                  ? 'bg-[#FF3B30] text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {/* Career Championship Events List OR Quick / Time Trial Options */}
        {raceMode === 'career' ? (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-white flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5 text-amber-400" />
                <span>Championship Stages</span>
              </span>
              <span className="text-slate-400 font-mono-tabular">
                {clearedCount} / {REGIONAL_CAREER_EVENTS.length} Cleared
              </span>
            </div>

            <div className="space-y-1.5 max-h-48 sm:max-h-56 overflow-y-auto mobile-scroll pr-1">
              {REGIONAL_CAREER_EVENTS.map((evt) => {
                const selected = evt.id === selectedCareerEvt.id;
                const cleared = isCareerEventCleared(save.stats.careerMask, evt.bitIndex);
                const piOk = activeCar.pi >= evt.recommendedPi;
                return (
                  <button
                    key={evt.id}
                    type="button"
                    onClick={() => selectCareerEvent(evt.id)}
                    className={`w-full text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#FF3B30]/14 border-[#FF3B30]'
                        : 'bg-[#141923] border-white/8 hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-semibold text-xs text-white flex items-center gap-1.5">
                        {cleared && (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        )}
                        <span>{evt.name}</span>
                      </div>
                      <span
                        className={`font-mono-tabular text-[11px] font-semibold ${
                          cleared ? 'text-emerald-400' : 'text-amber-400'
                        }`}
                      >
                        {cleared ? 'Cleared' : `+${evt.firstClearBonus} CR`}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-1">
                      <span>{WEATHER_CONFIGS[evt.weather].label}</span>
                      <span aria-hidden="true">·</span>
                      <span>{evt.laps} Laps</span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize">{evt.difficulty}</span>
                      <span aria-hidden="true">·</span>
                      <span className={piOk ? 'text-slate-300' : 'text-amber-400'}>
                        Rec PI {evt.recommendedPi}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {raceMode === 'time_trial' && (
              <div className="p-2.5 rounded-lg bg-[#141A24] border border-white/8 flex items-center justify-between text-xs">
                <span className="text-slate-300 flex items-center gap-1.5">
                  <Timer className="w-3.5 h-3.5 text-amber-400" />
                  <span>Personal Best Lap</span>
                </span>
                <span className="font-mono-tabular font-bold text-amber-400">
                  {formatRaceTime(save.stats.bestLapMs)}
                </span>
              </div>
            )}

            <div className="space-y-1.5">
              <span className="text-sm text-slate-300 font-medium block">Circuit Track</span>
              <div className="grid grid-cols-3 gap-1">
                {CIRCUIT_TRACKS.map((trk) => (
                  <button
                    key={trk.id}
                    type="button"
                    onClick={() => setSelectedTrackId(trk.id)}
                    className={`py-2 px-2 rounded-md text-left transition-colors cursor-pointer border ${
                      selectedTrackId === trk.id
                        ? 'bg-[#FF3B30]/18 border-[#FF3B30] text-white'
                        : 'bg-[#161C26] border-white/5 text-slate-400 hover:text-white'
                    }`}
                  >
                    <div className="text-[11px] font-semibold truncate">{trk.zone}</div>
                    <div className="text-[10px] text-slate-400 font-mono-tabular">
                      {trk.lengthLabel}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
              <span className="text-sm text-slate-300 font-medium">Laps</span>
              <div className="flex items-center gap-1 p-1 bg-[#161C26] rounded-lg border border-white/5">
                {[1, 3, 5].map((laps) => (
                  <button
                    key={laps}
                    type="button"
                    onClick={() => setTotalLaps(laps)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      totalLaps === laps
                        ? 'bg-[#FF3B30] text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {laps} {laps === 1 ? 'Lap' : 'Laps'}
                  </button>
                ))}
              </div>
            </div>

            {raceMode === 'quick' && (
              <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
                <span className="text-sm text-slate-300 font-medium">AI Rivals</span>
                <div className="flex items-center gap-1 p-1 bg-[#161C26] rounded-lg border border-white/5">
                  {(['club', 'pro', 'ace'] as DifficultyLevel[]).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setDifficulty(lvl)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer capitalize whitespace-nowrap ${
                        difficulty === lvl
                          ? 'bg-[#FF3B30] text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
              <span className="text-sm text-slate-300 font-medium">Time of Day</span>
              <div className="flex items-center gap-1 p-1 bg-[#161C26] rounded-lg border border-white/5">
                {(['day', 'sunset', 'night'] as const).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setRaceTimePreset(preset)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer capitalize whitespace-nowrap ${
                      raceTimePreset === preset
                        ? 'bg-[#FF3B30] text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-sm text-slate-300 font-medium block">Weather</span>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-1">
                {QUICK_WEATHER_OPTIONS.map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setRaceWeather(w)}
                    className={`py-2 sm:py-1.5 px-2 rounded-md text-[11px] font-medium transition-colors cursor-pointer truncate ${
                      raceWeather === w
                        ? 'bg-[#FF3B30] text-white'
                        : 'bg-[#161C26] text-slate-400 hover:text-white'
                    }`}
                  >
                    {WEATHER_CONFIGS[w].label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        <div className="h-px bg-white/10" />

        {/* Gearbox, Graphics & Touch */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-4">
            <span className="text-sm text-slate-300 font-medium">Gearbox</span>
            <div className="flex items-center gap-1 p-1 bg-[#161C26] rounded-lg border border-white/5">
              {(['auto', 'manual'] as TransmissionMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setTransmission(mode)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer capitalize whitespace-nowrap ${
                    transmission === mode
                      ? 'bg-[#FF3B30] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {mode === 'auto' ? 'Automatic' : 'Manual'}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-4">
            <span className="text-sm text-slate-300 font-medium">Graphics</span>
            <div className="flex flex-wrap items-center gap-1 p-1 bg-[#161C26] rounded-lg border border-white/5">
              {(['low', 'medium', 'high', 'ultra', 'cinematic'] as GraphicsQuality[]).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => handleQuality(q)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer capitalize whitespace-nowrap ${
                    graphicsQuality === q
                      ? 'bg-[#FF3B30] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-4">
            <span className="text-sm text-slate-300 font-medium">On-Screen Touch Pad</span>
            <button
              type="button"
              onClick={() => setShowTouchControls(!showTouchControls)}
              className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                showTouchControls
                  ? 'bg-[#FF3B30]/20 border-[#FF3B30] text-white'
                  : 'bg-[#161C26] border-white/10 text-slate-400 hover:text-white'
              }`}
            >
              {showTouchControls ? 'Enabled' : 'Off'}
            </button>
          </div>
        </div>

        <button
          type="button"
          disabled={!engineReady}
          onClick={onStartRace}
          className="w-full py-3 px-5 rounded-lg bg-[#FF3B30] hover:bg-[#E02E24] disabled:opacity-50 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <Play className="w-4 h-4 fill-current" />
          <span>
            {!engineReady
              ? 'Loading Circuit...'
              : raceMode === 'career'
                ? `Start Stage (${selectedCareerEvt.laps} Laps)`
                : raceMode === 'time_trial'
                  ? `Start Time Trial (${totalLaps} ${totalLaps === 1 ? 'Lap' : 'Laps'})`
                  : `Start Race (${totalLaps} ${totalLaps === 1 ? 'Lap' : 'Laps'})`}
          </span>
        </button>
      </div>

      {/* Bottom Controls Hint (Desktop) */}
      <div className="hidden md:flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300 pointer-events-none">
        <span className="inline-flex items-center gap-1.5 text-slate-200 font-medium">
          <Gamepad2 className="w-3.5 h-3.5 text-[#FF3B30]" />
          Controls
        </span>
        <span>W/S or Arrows: Drive & Brake</span>
        <span aria-hidden="true">·</span>
        <span>A/D: Steer</span>
        <span aria-hidden="true">·</span>
        <span>Space: Handbrake Drift</span>
        <span aria-hidden="true">·</span>
        <span>Shift / N: Nitro</span>
        <span aria-hidden="true">·</span>
        <span>C: Camera</span>
        <span aria-hidden="true">·</span>
        <span>Q/E: Gears</span>
        <span aria-hidden="true">·</span>
        <span>R: Reset Car</span>
      </div>
    </div>
  );
}
