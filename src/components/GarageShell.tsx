import { useEffect, useState } from 'react';
import {
  Volume2,
  VolumeX,
  Play,
  Check,
  ArrowUpRight,
  RotateCcw,
  Compass,
  Trophy,
  Users,
  SlidersHorizontal,
  LogIn,
  LogOut,
  Cloud,
  RefreshCw,
  Copy,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import { requestTiltPermission } from '../hooks/useTiltSteering';
import { detectHardwareTier } from '../game/performance/MobilePerformanceManager';
import {
  DECAL_OPTIONS,
  PAINT_SWATCHES,
  PHASE2_CARS,
  PHASE2_RACERS,
  RIM_COLORS,
  RIM_OPTIONS,
  SPOILER_OPTIONS,
  UPGRADE_METADATA,
} from '../data/phase2Content';
import {
  CameraMode,
  CarClass,
  GarageTab,
  GraphicsQuality,
  TransmissionMode,
} from '../types/game';
import { computeEffectiveCarSpec, getCarSavedState } from '../utils/saveStorage';
import { formatRaceTime } from '../utils/formatTime';
import {
  fetchGlobalLeaderboard,
  publishLeaderboardScore,
  pushCloudSave,
  refreshAuthUser,
  registerWithEmail,
  resendVerificationEmail,
  sendPasswordReset,
  signInWithEmail,
  signInWithGoogle,
  signOutAccount,
} from '../firebase/firebaseClient';
import { multiplayerClient } from '../network/multiplayerClient';
import { StorePanel } from './StorePanel';
import { ProfilePanel } from './ProfilePanel';
import { PWAInstallButton } from './PWAInstallButton';
import { getRankedBracketForPi } from '../data/phase5StoreContent';

interface GarageShellProps {
  onEnterRaceSetup: () => void;
  onStartFreeRoam: () => void;
  onPreviewCar: (carId: string | null) => void;
  onChangeGraphics: (q: GraphicsQuality) => void;
}

const TABS: Array<{ id: GarageTab; label: string }> = [
  { id: 'garage', label: 'Garage' },
  { id: 'racers', label: 'Racers' },
  { id: 'cars', label: 'Cars' },
  { id: 'upgrades', label: 'Upgrades' },
  { id: 'customise', label: 'Customise' },
  { id: 'store', label: 'Store' },
  { id: 'multiplayer', label: 'Online' },
  { id: 'leaderboard', label: 'Ranks' },
  { id: 'profile', label: 'Profile' },
  { id: 'settings', label: 'Settings' },
];

export function GarageShell({
  onEnterRaceSetup,
  onStartFreeRoam,
  onPreviewCar,
  onChangeGraphics,
}: GarageShellProps) {
  const {
    garageTab,
    garagePanelOpen,
    muted,
    save,
    cameraMode,
    transmission,
    graphicsQuality,
    autoGraphics,
    showTouchControls,
    steeringSensitivity,
    mobileControlScale,
    joystickSensitivity,
    cameraSensitivity,
    touchSteeringAssist,
    tiltSteeringEnabled,
    tiltSensitivity,
    tiltInvert,
    authUser,
    cloudStatus,
    cloudError,
    leaderboard,
    leaderboardLoading,
    mpConnected,
    mpClientId,
    mpRoom,
    mpError,
    setGarageTab,
    setGaragePanelOpen,
    toggleGaragePanel,
    toggleMuted,
    setCameraMode,
    setTransmission,
    setGraphicsQuality,
    setAutoGraphics,
    setShowTouchControls,
    setSteeringSensitivity,
    setMobileControlScale,
    setJoystickSensitivity,
    setCameraSensitivity,
    setTouchSteeringAssist,
    setTiltSteeringEnabled,
    setTiltSensitivity,
    setTiltInvert,
    setCloudStatus,
    setCloudError,
    setLeaderboard,
    setLeaderboardLoading,
    selectRacer,
    selectCar,
    buyCar,
    buyUpgrade,
    updateCustomisation,
    resetSaveData,
    getActiveRacer,
    getActiveEffectiveCar,
    getSettingsSnapshot,
  } = useGameStore();

  const [carClassFilter, setCarClassFilter] = useState<'all' | CarClass>('all');
  const [previewingCarId, setPreviewingCarId] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authFeedback, setAuthFeedback] = useState<string | null>(null);
  const [emailAuthMode, setEmailAuthMode] = useState<'signin' | 'signup'>('signin');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [displayNameInput, setDisplayNameInput] = useState('');

  // Multiplayer Lobby local inputs
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [roomLaps, setRoomLaps] = useState(3);
  const [roomIsPublic, setRoomIsPublic] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [publicRooms, setPublicRooms] = useState<
    Array<{
      code: string;
      isRanked?: boolean;
      rankedBracket?: string;
      players: number;
      maxPlayers: number;
      totalLaps: number;
    }>
  >([]);

  const activeRacer = getActiveRacer();
  const activeCar = getActiveEffectiveCar();
  const activeCarSaved = getCarSavedState(save, activeCar.id);
  const activeRankedBracket = getRankedBracketForPi(activeCar.pi);

  const playerDisplayName = authUser?.displayName || `${activeRacer.nickname} (Guest)`;

  const buildPlayerMetaPayload = () => ({
    displayName: playerDisplayName.slice(0, 28),
    carId: activeCar.id,
    carName: `${activeCar.brand} ${activeCar.name}`.slice(0, 48),
    primaryColor: activeCar.customisation.primaryColor,
    accentColor: activeCar.customisation.accentColor,
    caliperColor: activeCar.customisation.caliperColor,
    bodyStyle: activeCar.bodyStyle,
    pi: activeCar.pi,
  });

  const refreshLeaderboard = async () => {
    setLeaderboardLoading(true);
    try {
      const rows = await fetchGlobalLeaderboard();
      setLeaderboard(rows);
    } catch (err) {
      setAuthFeedback(err instanceof Error ? err.message : 'Unable to load leaderboard.');
    } finally {
      setLeaderboardLoading(false);
    }
  };

  const refreshPublicRooms = async () => {
    try {
      const res = await fetch('/api/rooms');
      if (res.ok) {
        const json = (await res.json()) as {
          rooms?: Array<{ code: string; players: number; maxPlayers: number; totalLaps: number }>;
        };
        setPublicRooms(json.rooms || []);
      }
    } catch {
      // Ignore network poll error
    }
  };

  useEffect(() => {
    if (garageTab === 'leaderboard') {
      void refreshLeaderboard();
    } else if (garageTab === 'multiplayer') {
      multiplayerClient.connect();
      void refreshPublicRooms();
    }
  }, [garageTab]);

  // Keep car meta synced in lobby if player swaps cars before race starts
  useEffect(() => {
    if (mpRoom && mpRoom.status === 'lobby') {
      multiplayerClient.send({
        type: 'update_car',
        player: buildPlayerMetaPayload(),
      });
    }
  }, [activeCar.id, activeCar.pi, activeCar.customisation.primaryColor, playerDisplayName]);

  const handleGoogleSignIn = async () => {
    setAuthBusy(true);
    setAuthFeedback(null);
    setCloudError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled or failed.';
      setAuthFeedback(msg);
    } finally {
      setAuthBusy(false);
    }
  };

  const formatAuthError = (err: unknown): string => {
    const raw = err instanceof Error ? err.message : 'Authentication failed.';
    if (raw.includes('auth/operation-not-allowed')) {
      return 'Email/Password sign-in must be enabled in Firebase Console -> Authentication -> Sign-in method.';
    }
    if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password')) {
      return 'Invalid email or password.';
    }
    if (raw.includes('auth/email-already-in-use')) {
      return 'An account already exists with that email. Switch to Sign In.';
    }
    if (raw.includes('auth/weak-password')) {
      return 'Password must be at least 6 characters.';
    }
    return raw;
  };

  const handleEmailAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailInput.trim() || !passwordInput) {
      setAuthFeedback('Enter both email and password.');
      return;
    }
    setAuthBusy(true);
    setAuthFeedback(null);
    setCloudError(null);
    try {
      if (emailAuthMode === 'signup') {
        await registerWithEmail(emailInput, passwordInput, displayNameInput);
        setAuthFeedback('Account created! Check your inbox for the verification link to unlock cloud sync.');
      } else {
        await signInWithEmail(emailInput, passwordInput);
      }
      setPasswordInput('');
    } catch (err) {
      setAuthFeedback(formatAuthError(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handlePasswordReset = async () => {
    if (!emailInput.trim()) {
      setAuthFeedback('Enter your email address first to receive a password reset link.');
      return;
    }
    setAuthBusy(true);
    setAuthFeedback(null);
    try {
      await sendPasswordReset(emailInput);
      setAuthFeedback('Password reset email sent. Check your inbox.');
    } catch (err) {
      setAuthFeedback(formatAuthError(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRefreshVerification = async () => {
    setAuthBusy(true);
    setAuthFeedback(null);
    try {
      const updated = await refreshAuthUser();
      if (updated) {
        useGameStore.getState().setAuthState(updated, true);
        if (updated.emailVerified) {
          setCloudError(null);
          await handleManualCloudSync();
          setAuthFeedback('Email verified — cloud sync active!');
        } else {
          setAuthFeedback('Email is not verified yet. Open the link sent to your inbox, then click Refresh.');
        }
      }
    } catch (err) {
      setAuthFeedback(formatAuthError(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleManualCloudSync = async () => {
    if (!authUser) return;
    if (!authUser.emailVerified) {
      setCloudError('Verify your email first to sync cloud saves and post leaderboard times.');
      return;
    }
    setCloudStatus('syncing');
    setCloudError(null);
    try {
      await pushCloudSave(authUser, save, getSettingsSnapshot());
      if (save.stats.bestLapMs !== null && save.stats.bestLapMs >= 10000) {
        await publishLeaderboardScore(
          authUser,
          activeRacer.id,
          activeCar,
          save.stats.bestLapMs,
          save.stats.wins,
          save.stats.racesCompleted,
        );
      }
      setCloudStatus('synced');
    } catch (err) {
      setCloudStatus('error');
      setCloudError(err instanceof Error ? err.message : 'Cloud sync failed.');
    }
  };

  const switchTab = (tab: GarageTab) => {
    setPreviewingCarId(null);
    onPreviewCar(null);
    setConfirmReset(false);
    if (tab === garageTab) {
      toggleGaragePanel();
    } else {
      setGarageTab(tab);
      setGaragePanelOpen(true);
    }
  };

  const filteredCars =
    carClassFilter === 'all'
      ? PHASE2_CARS
      : PHASE2_CARS.filter((c) => c.carClass === carClassFilter);

  const previewCar =
    (previewingCarId && PHASE2_CARS.find((c) => c.id === previewingCarId)) || activeCar;

  const isHost = Boolean(mpRoom && mpClientId && mpRoom.hostClientId === mpClientId);
  const myRoomPlayer = mpRoom?.players.find((p) => p.clientId === mpClientId);

  return (
    <div className="absolute inset-0 z-20 flex flex-col justify-between pointer-events-none">
      {/* 3-Zone Top Bar (wraps into 2 clean rows on mobile/tablet) */}
      <header className="pointer-events-auto flex flex-wrap lg:flex-nowrap items-center justify-between gap-2 sm:gap-3 lg:gap-4 px-safe lg:px-7 pt-safe pb-2.5 lg:py-3.5 bg-[#090B0F]/92 border-b border-white/10">
        {/* Zone 1: Single-element wordmark */}
        <span className="font-display text-base sm:text-lg md:text-2xl font-bold tracking-tight text-white whitespace-nowrap shrink-0">
          Redline Valley
        </span>

        {/* Zone 2: Nav tabs (second row on < lg so top actions never crush) */}
        <nav className="order-3 lg:order-2 w-full lg:w-auto flex items-center gap-1 overflow-x-auto mobile-scroll-x pt-1.5 lg:pt-0 border-t border-white/6 lg:border-t-0">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => switchTab(t.id)}
              className={`min-h-[38px] lg:min-h-0 px-3 py-1.5 text-xs md:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                garageTab === t.id && garagePanelOpen
                  ? 'bg-white/14 text-white'
                  : garageTab === t.id
                    ? 'bg-white/6 text-slate-300 border border-white/10'
                    : 'text-slate-400 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>

        {/* Zone 3: Panel On/Off + Install App + Account + Token Balance + Mute + Free Roam + Go Race */}
        <div className="order-2 lg:order-3 flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            aria-pressed={garagePanelOpen}
            onClick={toggleGaragePanel}
            title={garagePanelOpen ? 'Hide Garage Panel (Off)' : 'Show Garage Panel (On)'}
            className={`min-h-[38px] sm:min-h-[36px] flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              garagePanelOpen
                ? 'bg-[#FF3B30]/18 border-[#FF3B30]/60 text-white hover:bg-[#FF3B30]/28'
                : 'bg-[#141923] border-white/12 text-slate-300 hover:bg-[#1C2230] hover:text-white'
            }`}
          >
            {garagePanelOpen ? (
              <PanelLeftClose className="w-3.5 h-3.5 text-[#FF3B30]" />
            ) : (
              <PanelLeftOpen className="w-3.5 h-3.5 text-slate-400" />
            )}
            <span className="hidden sm:inline">{garagePanelOpen ? 'Garage: On' : 'Garage: Off'}</span>
            <span className="sm:hidden">{garagePanelOpen ? 'Panel On' : 'Panel Off'}</span>
          </button>

          <div className="hidden xl:block">
            <PWAInstallButton compact />
          </div>
          {authUser ? (
            <button
              type="button"
              onClick={() => switchTab('profile')}
              title={`Signed in as ${authUser.email} (${cloudStatus})`}
              className="hidden lg:flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#141923] border border-white/10 text-xs text-slate-200 hover:bg-[#1C2230] cursor-pointer"
            >
              <Cloud
                className={`w-3.5 h-3.5 ${
                  cloudStatus === 'synced'
                    ? 'text-emerald-400'
                    : cloudStatus === 'error'
                      ? 'text-red-400'
                      : 'text-amber-400'
                }`}
              />
              <span className="max-w-[110px] truncate">{authUser.displayName}</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={authBusy}
              onClick={handleGoogleSignIn}
              className="hidden lg:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#141923] border border-white/12 text-xs font-medium text-slate-200 hover:bg-[#1C2230] cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5 text-[#FF3B30]" />
              <span>{authBusy ? 'Signing In...' : 'Google Sign-In'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => switchTab('store')}
            className="text-right hover:opacity-85 cursor-pointer px-1.5 py-1 rounded-md bg-[#141923]/80 sm:bg-transparent border border-white/8 sm:border-0"
            title="Open Token Store & Daily Missions"
          >
            <div className="text-[11px] text-slate-400 leading-none hidden sm:block">Tokens</div>
            <div className="font-mono-tabular text-[11px] sm:text-sm font-bold text-amber-400 sm:mt-0.5">
              {save.tokens.toLocaleString()} CR
            </div>
          </button>

          <button
            type="button"
            onClick={toggleMuted}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="min-w-[38px] min-h-[38px] sm:min-w-0 sm:min-h-0 p-2 rounded-lg bg-[#141923] border border-white/10 text-slate-200 hover:bg-[#1C2230] flex items-center justify-center transition-colors cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onStartFreeRoam}
            className="min-h-[38px] sm:min-h-0 px-2.5 sm:px-3 py-2 rounded-lg bg-[#161C26] hover:bg-[#1F2736] border border-white/15 text-white font-semibold text-xs md:text-sm flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Compass className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden sm:inline">Free Roam</span>
          </button>

          <button
            type="button"
            onClick={onEnterRaceSetup}
            className="min-h-[38px] sm:min-h-0 px-3 sm:px-3.5 py-2 rounded-lg bg-[#FF3B30] hover:bg-[#E02E24] text-white font-semibold text-xs md:text-sm flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Go Race</span>
          </button>
        </div>
      </header>

      {/* Main Content Area: Bottom-Sheet on Mobile (Upper 3D Showcase Clear) + Left Panel on Desktop */}
      <div className="flex-1 flex flex-col justify-end md:flex-row items-stretch md:justify-between px-safe pb-safe pt-2 md:p-6 overflow-hidden">
        {garagePanelOpen ? (
        <aside className="pointer-events-auto mt-auto md:mt-0 w-full md:w-[450px] max-h-[54dvh] md:max-h-full overflow-y-auto mobile-scroll bg-[#0C1018]/92 border border-white/10 rounded-t-2xl md:rounded-xl p-4 sm:p-5 space-y-4 sm:space-y-5">
          {/* GARAGE OVERVIEW */}
          {garageTab === 'garage' && (
            <>
              <div className="flex items-center justify-between gap-3 p-3 rounded-lg bg-[#131924] border border-white/8">
                <div className="min-w-0">
                  <div className="text-[11px] text-slate-400">
                    {authUser ? `Account · ${cloudStatus}` : 'Guest Mode (Local Save)'}
                  </div>
                  <div className="text-sm font-semibold text-white truncate">
                    {authUser ? authUser.displayName : 'Play Offline or Sign In'}
                  </div>
                </div>
                {authUser ? (
                  <button
                    type="button"
                    onClick={handleManualCloudSync}
                    className="px-2.5 py-1.5 rounded-md bg-white/10 hover:bg-white/20 text-xs font-medium text-white flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <Cloud className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Sync</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={handleGoogleSignIn}
                    className="px-2.5 py-1.5 rounded-md bg-[#FF3B30] hover:bg-[#E02E24] text-xs font-semibold text-white flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Google Login</span>
                  </button>
                )}
              </div>

              <div>
                <div className="text-xs text-slate-400">Active Racer</div>
                <div className="flex items-baseline justify-between mt-1">
                  <h2 className="font-display text-xl font-bold text-white">
                    {activeRacer.name}
                  </h2>
                  <span className="text-xs font-medium text-amber-400">
                    {activeRacer.perk.label}
                  </span>
                </div>
                <div className="text-xs text-slate-400 mt-1">
                  {activeRacer.homeType} · {activeRacer.locality}
                </div>
              </div>

              <div className="h-px bg-white/10" />

              <div>
                <div className="flex items-baseline justify-between">
                  <div>
                    <div className="text-xs text-slate-400">Active Machine</div>
                    <h3 className="font-display text-xl font-bold text-white mt-0.5">
                      {activeCar.brand} {activeCar.name}
                    </h3>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] text-slate-400">Rating</div>
                    <div className="font-display text-xl font-bold text-[#FF3B30] tabular-nums">
                      PI {activeCar.pi}
                    </div>
                  </div>
                </div>
                <div className="text-xs text-slate-400 capitalize mt-1">
                  {activeCar.carClass} Class · {activeCar.massKg} kg · Plate {activeCar.customisation.plateText}
                </div>

                {/* Spec Bars */}
                <div className="mt-4 space-y-2.5 text-xs">
                  <StatBar label="Top Speed" value={`${activeCar.topSpeedKmh} km/h`} pct={(activeCar.topSpeedKmh / 330) * 100} />
                  <StatBar label="Power" value={`${Math.round(activeCar.enginePower * 100)}`} pct={(activeCar.enginePower / 1.55) * 100} />
                  <StatBar label="Grip" value={`${Math.round(activeCar.gripFactor * 100)}`} pct={(activeCar.gripFactor / 1.45) * 100} />
                  <StatBar label="Nitro Cap" value={`${activeCar.nitroCapacity}`} pct={(activeCar.nitroCapacity / 170) * 100} />
                </div>
              </div>

              <div className="h-px bg-white/10" />

              {/* Career Stats */}
              <div>
                <div className="text-xs text-slate-400 mb-2.5">Career Summary</div>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="bg-[#131924] border border-white/8 rounded-lg p-3">
                    <div className="text-slate-400">Races / Wins</div>
                    <div className="font-mono-tabular text-base font-bold text-white mt-0.5">
                      {save.stats.racesCompleted} / {save.stats.wins}
                    </div>
                  </div>
                  <div className="bg-[#131924] border border-white/8 rounded-lg p-3">
                    <div className="text-slate-400">Best Canyon Lap</div>
                    <div className="font-mono-tabular text-base font-bold text-amber-400 mt-0.5">
                      {formatRaceTime(save.stats.bestLapMs)}
                    </div>
                  </div>
                  <div className="bg-[#131924] border border-white/8 rounded-lg p-3">
                    <div className="text-slate-400">Cars Owned</div>
                    <div className="font-mono-tabular text-base font-bold text-white mt-0.5">
                      {save.ownedCarIds.length} / {PHASE2_CARS.length}
                    </div>
                  </div>
                  <div className="bg-[#131924] border border-white/8 rounded-lg p-3">
                    <div className="text-slate-400">World Tokens</div>
                    <div className="font-mono-tabular text-base font-bold text-white mt-0.5">
                      {save.collectedTokenIds.length} / 21
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => switchTab('multiplayer')}
                  className="py-2 px-3 rounded-lg bg-[#161C26] hover:bg-[#1E2634] border border-white/10 text-xs font-medium text-white flex items-center justify-center gap-1 cursor-pointer"
                >
                  <span>Online Rooms</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => switchTab('settings')}
                  className="py-2 px-3 rounded-lg bg-[#161C26] hover:bg-[#1E2634] border border-white/10 text-xs font-medium text-white flex items-center justify-center gap-1 cursor-pointer"
                >
                  <span>Sensitivity & Settings</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </>
          )}

          {/* RACERS TAB (6 Characters) */}
          {garageTab === 'racers' && (
            <div className="space-y-3">
              <div>
                <h2 className="font-display text-lg font-bold text-white">Select Racer</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Each driver brings a distinct home base and an active performance perk.
                </p>
              </div>

              <div className="space-y-2.5">
                {PHASE2_RACERS.map((racer) => {
                  const selected = save.selectedRacerId === racer.id;
                  return (
                    <button
                      key={racer.id}
                      type="button"
                      onClick={() => selectRacer(racer.id)}
                      className={`w-full text-left p-3.5 rounded-lg border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#FF3B30]/14 border-[#FF3B30]'
                          : 'bg-[#121721] border-white/8 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="w-3 h-3 rounded-xs shrink-0"
                            style={{ backgroundColor: racer.accentColor }}
                          />
                          <span className="font-display font-bold text-sm text-white">
                            {racer.name}
                          </span>
                          <span className="text-xs text-slate-400">“{racer.nickname}”</span>
                        </div>
                        {selected && <Check className="w-4 h-4 text-[#FF3B30] shrink-0" />}
                      </div>

                      <div className="text-xs text-amber-400 font-medium mt-1.5">
                        Perk: {racer.perk.label}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1">
                        {racer.homeType} · {racer.locality}
                      </div>
                      <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                        {racer.backstory}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* DEALERSHIP / CARS TAB (10 Cars) */}
          {garageTab === 'cars' && (
            <div className="space-y-3.5">
              <div>
                <h2 className="font-display text-lg font-bold text-white">Dealership</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Click any machine to inspect it on the 3D turntable.
                </p>
              </div>

              <div className="flex items-center gap-1 p-1 bg-[#141A24] rounded-lg border border-white/5 overflow-x-auto mobile-scroll-x">
                {(['all', 'street', 'sport', 'offroad', 'super'] as const).map((cls) => (
                  <button
                    key={cls}
                    type="button"
                    onClick={() => setCarClassFilter(cls)}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-md capitalize whitespace-nowrap cursor-pointer ${
                      carClassFilter === cls
                        ? 'bg-[#FF3B30] text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {cls === 'offroad' ? 'Off-Road' : cls}
                  </button>
                ))}
              </div>

              <div className="space-y-2.5">
                {filteredCars.map((car) => {
                  const owned = save.ownedCarIds.includes(car.id);
                  const equipped = save.selectedCarId === car.id;
                  const previewing = previewCar.id === car.id;
                  const canAfford = save.tokens >= car.priceTokens;
                  const carSaved = getCarSavedState(save, car.id);
                  const eff = computeEffectiveCarSpec(car, carSaved.upgrades, activeRacer, carSaved);

                  return (
                    <div
                      key={car.id}
                      onClick={() => {
                        setPreviewingCarId(car.id);
                        onPreviewCar(car.id);
                      }}
                      className={`p-3.5 rounded-lg border transition-colors cursor-pointer ${
                        equipped
                          ? 'bg-[#FF3B30]/14 border-[#FF3B30]'
                          : previewing
                            ? 'bg-[#18202E] border-white/30'
                            : 'bg-[#121721] border-white/8 hover:border-white/20'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="text-[11px] text-slate-400 capitalize">
                            {car.brand} · {car.carClass === 'offroad' ? 'Off-Road' : car.carClass}
                          </div>
                          <div className="font-display font-bold text-base text-white">
                            {car.name}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-display text-sm font-bold text-white tabular-nums">
                            PI {eff.pi}
                          </div>
                          <div className="font-mono-tabular text-[11px] text-slate-400">
                            {eff.topSpeedKmh} km/h
                          </div>
                        </div>
                      </div>

                      <div className="mt-3 flex items-center justify-between gap-2">
                        <span className="text-xs text-slate-400">
                          {owned ? 'In Garage' : `${car.priceTokens.toLocaleString()} CR`}
                        </span>

                        {equipped ? (
                          <span className="text-xs font-semibold text-[#FF3B30]">Equipped</span>
                        ) : owned ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              selectCar(car.id);
                              setPreviewingCarId(null);
                              onPreviewCar(null);
                            }}
                            className="px-3 py-1.5 rounded-md bg-white/10 hover:bg-white/20 text-xs font-semibold text-white cursor-pointer"
                          >
                            Select Car
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!canAfford}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (buyCar(car.id)) {
                                setPreviewingCarId(null);
                                onPreviewCar(null);
                              }
                            }}
                            className="px-3 py-1.5 rounded-md bg-[#FF3B30] hover:bg-[#E02E24] disabled:bg-white/10 disabled:text-slate-500 text-xs font-semibold text-white cursor-pointer"
                          >
                            {canAfford ? `Buy (${car.priceTokens} CR)` : 'Need Tokens'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* UPGRADES TAB */}
          {garageTab === 'upgrades' && (
            <div className="space-y-4">
              <div className="flex items-baseline justify-between">
                <div>
                  <h2 className="font-display text-lg font-bold text-white">
                    {activeCar.name} Upgrades
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    5 performance stages per system
                  </p>
                </div>
                <span className="font-display text-lg font-bold text-[#FF3B30] tabular-nums">
                  PI {activeCar.pi}
                </span>
              </div>

              <div className="space-y-3">
                {UPGRADE_METADATA.map((item) => {
                  const lvl = activeCarSaved.upgrades[item.key];
                  const isMax = lvl >= 5;
                  const nextCost = isMax ? 0 : item.costs[lvl];
                  const canAfford = save.tokens >= nextCost;

                  return (
                    <div
                      key={item.key}
                      className="p-3.5 rounded-lg bg-[#121721] border border-white/8 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-semibold text-white">{item.label}</div>
                          <div className="text-[11px] text-slate-400">{item.effect}</div>
                        </div>
                        <span className="font-mono-tabular text-xs font-bold text-slate-200">
                          Lv {lvl}/5
                        </span>
                      </div>

                      <div className="grid grid-cols-5 gap-1.5">
                        {[1, 2, 3, 4, 5].map((stage) => (
                          <div
                            key={stage}
                            className={`h-1.5 rounded-xs ${
                              stage <= lvl ? 'bg-[#FF3B30]' : 'bg-white/10'
                            }`}
                          />
                        ))}
                      </div>

                      <div className="flex justify-end">
                        {isMax ? (
                          <span className="text-xs font-semibold text-emerald-400">Maxed</span>
                        ) : (
                          <button
                            type="button"
                            disabled={!canAfford}
                            onClick={() => buyUpgrade(item.key)}
                            className="px-3 py-1.5 rounded-md bg-[#FF3B30] hover:bg-[#E02E24] disabled:bg-white/10 disabled:text-slate-500 text-xs font-semibold text-white cursor-pointer"
                          >
                            {canAfford
                              ? `Install Lv ${lvl + 1} (${nextCost} CR)`
                              : `Need ${nextCost} CR`}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* CUSTOMISE TAB */}
          {garageTab === 'customise' && (
            <div className="space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-white">
                  Visual Customisation
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Changes apply live to {activeCar.name}.
                </p>
              </div>

              <div>
                <div className="text-xs font-medium text-slate-300 mb-2">Body Paint</div>
                <div className="grid grid-cols-5 gap-2">
                  {PAINT_SWATCHES.map((sw) => {
                    const active = activeCarSaved.customisation.primaryColor === sw.hex;
                    return (
                      <button
                        key={sw.hex}
                        type="button"
                        title={sw.name}
                        onClick={() => updateCustomisation({ primaryColor: sw.hex })}
                        className={`h-9 rounded-md border-2 transition-transform cursor-pointer ${
                          active ? 'border-white scale-105' : 'border-white/15'
                        }`}
                        style={{ backgroundColor: sw.hex }}
                      />
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-slate-300 mb-2">Wheel Rims</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {RIM_OPTIONS.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => updateCustomisation({ rimStyle: r.id })}
                      className={`px-3 py-2 rounded-md text-xs font-medium border text-left cursor-pointer ${
                        activeCarSaved.customisation.rimStyle === r.id
                          ? 'bg-[#FF3B30]/18 border-[#FF3B30] text-white'
                          : 'bg-[#121721] border-white/10 text-slate-300 hover:text-white'
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2 mt-2.5">
                  {RIM_COLORS.map((rc) => (
                    <button
                      key={rc.hex}
                      type="button"
                      title={rc.name}
                      onClick={() => updateCustomisation({ rimColor: rc.hex })}
                      className={`w-7 h-7 rounded-full border-2 cursor-pointer ${
                        activeCarSaved.customisation.rimColor === rc.hex
                          ? 'border-white'
                          : 'border-white/20'
                      }`}
                      style={{ backgroundColor: rc.hex }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-slate-300 mb-2">Livery Decal</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {DECAL_OPTIONS.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => updateCustomisation({ decal: d.id })}
                      className={`px-3 py-2 rounded-md text-xs font-medium border text-left cursor-pointer ${
                        activeCarSaved.customisation.decal === d.id
                          ? 'bg-[#FF3B30]/18 border-[#FF3B30] text-white'
                          : 'bg-[#121721] border-white/10 text-slate-300 hover:text-white'
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-slate-300 mb-2">Rear Aero Spoiler</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {SPOILER_OPTIONS.map((sp) => (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => updateCustomisation({ spoiler: sp.id })}
                      className={`px-2.5 py-2 rounded-md text-xs font-medium border text-center cursor-pointer ${
                        activeCarSaved.customisation.spoiler === sp.id
                          ? 'bg-[#FF3B30]/18 border-[#FF3B30] text-white'
                          : 'bg-[#121721] border-white/10 text-slate-300 hover:text-white'
                      }`}
                    >
                      {sp.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Number Plate (max 7 chars)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={7}
                    value={activeCarSaved.customisation.plateText}
                    onChange={(e) =>
                      updateCustomisation({ plateText: e.target.value.toUpperCase() })
                    }
                    className="flex-1 px-3 py-2 rounded-md bg-[#121721] border border-white/15 text-base sm:text-sm font-mono-tabular text-white uppercase focus:outline-none focus:border-[#FF3B30]"
                    placeholder="RV-01"
                  />
                  <button
                    type="button"
                    onClick={() => updateCustomisation({ plateText: 'RV-01', decal: 'none' })}
                    title="Reset plate and decal"
                    className="px-3 py-2 rounded-md bg-[#161C26] border border-white/10 text-slate-300 hover:text-white cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* STORE & DAILY MISSIONS TAB */}
          {garageTab === 'store' && <StorePanel onNavigateTab={switchTab} />}

          {/* PROFILE & TROPHIES TAB */}
          {garageTab === 'profile' && <ProfilePanel />}

          {/* MULTIPLAYER LOBBY TAB (Up to 8 Players) */}
          {garageTab === 'multiplayer' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
                    <Users className="w-4 h-4 text-[#FF3B30]" />
                    <span>Online Multiplayer</span>
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {mpConnected ? 'Connected to race server (up to 8 players)' : 'Connecting to WebSocket server...'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={refreshPublicRooms}
                  className="p-2 rounded-md bg-[#151C28] border border-white/10 text-slate-300 hover:text-white cursor-pointer"
                  title="Refresh public lobbies"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>

              {mpError && (
                <div className="p-2.5 rounded-lg bg-red-500/15 border border-red-400/40 text-xs text-red-200">
                  {mpError}
                </div>
              )}

              {!mpRoom ? (
                <>
                  <div className="grid grid-cols-1 gap-2">
                    <button
                      type="button"
                      disabled={!mpConnected}
                      onClick={() =>
                        multiplayerClient.send({
                          type: 'ranked_match',
                          totalLaps: roomLaps,
                          player: buildPlayerMetaPayload(),
                        })
                      }
                      className="w-full py-2.5 px-4 rounded-lg bg-[#FF3B30] hover:bg-[#E02E24] disabled:opacity-50 text-white font-semibold text-sm text-left flex items-center justify-between cursor-pointer"
                    >
                      <span>Ranked Match (PI-Matched)</span>
                      <span className="text-[11px] font-mono-tabular opacity-90 uppercase">
                        {activeRankedBracket.id} · PI {activeCar.pi}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={!mpConnected}
                      onClick={() =>
                        multiplayerClient.send({
                          type: 'quick_match',
                          totalLaps: roomLaps,
                          player: buildPlayerMetaPayload(),
                        })
                      }
                      className="w-full py-2 px-4 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-50 text-white font-semibold text-xs cursor-pointer"
                    >
                      Casual Quick Match (Any Car Class)
                    </button>
                  </div>

                  <div className="p-3.5 rounded-lg bg-[#121721] border border-white/8 space-y-3">
                    <div className="text-xs font-semibold text-slate-300">Create Room</div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-400">Laps</span>
                      <div className="flex gap-1">
                        {[1, 3, 5].map((l) => (
                          <button
                            key={l}
                            type="button"
                            onClick={() => setRoomLaps(l)}
                            className={`px-2.5 py-1 rounded cursor-pointer ${
                              roomLaps === l ? 'bg-[#FF3B30] text-white' : 'bg-[#1A212E] text-slate-300'
                            }`}
                          >
                            {l}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-400">Visibility</span>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => setRoomIsPublic(false)}
                          className={`px-2.5 py-1 rounded cursor-pointer ${
                            !roomIsPublic ? 'bg-[#FF3B30] text-white' : 'bg-[#1A212E] text-slate-300'
                          }`}
                        >
                          Private Code
                        </button>
                        <button
                          type="button"
                          onClick={() => setRoomIsPublic(true)}
                          className={`px-2.5 py-1 rounded cursor-pointer ${
                            roomIsPublic ? 'bg-[#FF3B30] text-white' : 'bg-[#1A212E] text-slate-300'
                          }`}
                        >
                          Public
                        </button>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!mpConnected}
                      onClick={() =>
                        multiplayerClient.send({
                          type: 'create_room',
                          isPublic: roomIsPublic,
                          totalLaps: roomLaps,
                          player: buildPlayerMetaPayload(),
                        })
                      }
                      className="w-full py-2 rounded-md bg-white/10 hover:bg-white/20 disabled:opacity-50 text-xs font-semibold text-white cursor-pointer"
                    >
                      Create {roomIsPublic ? 'Public' : 'Private'} Room
                    </button>
                  </div>

                  <div className="p-3.5 rounded-lg bg-[#121721] border border-white/8 space-y-2.5">
                    <div className="text-xs font-semibold text-slate-300">Join with Room Code</div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        maxLength={6}
                        value={joinCodeInput}
                        onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                        placeholder="6-CHAR CODE"
                        className="flex-1 px-3 py-2 rounded-md bg-[#0C1018] border border-white/15 text-base sm:text-sm font-mono-tabular text-white uppercase focus:outline-none focus:border-[#FF3B30]"
                      />
                      <button
                        type="button"
                        disabled={!mpConnected || joinCodeInput.trim().length < 4}
                        onClick={() =>
                          multiplayerClient.send({
                            type: 'join_room',
                            code: joinCodeInput.trim(),
                            player: buildPlayerMetaPayload(),
                          })
                        }
                        className="px-4 py-2 rounded-md bg-[#FF3B30] hover:bg-[#E02E24] disabled:opacity-50 text-xs font-semibold text-white cursor-pointer"
                      >
                        Join
                      </button>
                    </div>
                  </div>

                  {publicRooms.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-xs font-semibold text-slate-400">Open Public Lobbies</div>
                      {publicRooms.map((rm) => (
                        <div
                          key={rm.code}
                          className="p-2.5 rounded-lg bg-[#121721] border border-white/8 flex items-center justify-between text-xs"
                        >
                          <div>
                            <span className="font-mono-tabular font-bold text-white">{rm.code}</span>
                            <span className="text-slate-400 ml-2">
                              {rm.players}/{rm.maxPlayers} racers · {rm.totalLaps} laps
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              multiplayerClient.send({
                                type: 'join_room',
                                code: rm.code,
                                player: buildPlayerMetaPayload(),
                              })
                            }
                            className="px-3 py-1 rounded bg-white/10 hover:bg-[#FF3B30] text-white font-medium cursor-pointer"
                          >
                            Join
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                /* Inside Live Room Lobby */
                <div className="space-y-3.5">
                  <div className="p-3.5 rounded-lg bg-[#131A26] border border-[#FF3B30]/40 flex items-center justify-between">
                    <div>
                      <div className="text-[11px] text-slate-400">
                        {mpRoom.isRanked
                          ? `Ranked ${mpRoom.rankedBracket?.toUpperCase() || ''} Bracket`
                          : mpRoom.isPublic
                            ? 'Public Room'
                            : 'Private Room'}{' '}
                        · {mpRoom.totalLaps} Laps
                      </div>
                      <div className="font-mono-tabular text-xl font-bold text-white tracking-wider">
                        {mpRoom.code}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(mpRoom.code);
                        setCopiedCode(true);
                        window.setTimeout(() => setCopiedCode(false), 1800);
                      }}
                      className="px-3 py-1.5 rounded-md bg-white/10 hover:bg-white/20 text-xs font-medium text-white flex items-center gap-1.5 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>{copiedCode ? 'Copied' : 'Copy Code'}</span>
                    </button>
                  </div>

                  <div className="text-xs font-semibold text-slate-300">
                    Grid Roster ({mpRoom.players.length} / 8)
                  </div>
                  <div className="space-y-1.5">
                    {mpRoom.players.map((p) => (
                      <div
                        key={p.clientId}
                        className="p-2.5 rounded-lg bg-[#121721] border border-white/8 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-3 h-3 rounded-xs shrink-0"
                            style={{ backgroundColor: p.primaryColor }}
                          />
                          <div className="min-w-0">
                            <div className="font-semibold text-white truncate">
                              {p.displayName} {p.isHost ? '(Host)' : ''}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate">
                              {p.carName} · PI {p.pi}
                            </div>
                          </div>
                        </div>
                        <span
                          className={`font-semibold shrink-0 ${
                            p.ready ? 'text-emerald-400' : 'text-amber-400'
                          }`}
                        >
                          {p.ready ? 'Ready' : 'Waiting'}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    {!isHost ? (
                      <button
                        type="button"
                        onClick={() => multiplayerClient.send({ type: 'toggle_ready' })}
                        className={`py-2.5 px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                          myRoomPlayer?.ready
                            ? 'bg-emerald-600 text-white'
                            : 'bg-[#FF3B30] hover:bg-[#E02E24] text-white'
                        }`}
                      >
                        {myRoomPlayer?.ready ? 'Ready (Click to Unready)' : 'Ready Up'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => multiplayerClient.send({ type: 'start_race' })}
                        className="py-2.5 px-3 rounded-lg bg-[#FF3B30] hover:bg-[#E02E24] text-white text-xs font-semibold cursor-pointer"
                      >
                        Start Online Race
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => multiplayerClient.send({ type: 'leave_room' })}
                      className="py-2.5 px-3 rounded-lg bg-[#1A212E] hover:bg-[#242E3F] text-slate-200 text-xs font-semibold cursor-pointer"
                    >
                      Leave Room
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* GLOBAL LEADERBOARD TAB */}
          {garageTab === 'leaderboard' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
                    <Trophy className="w-4 h-4 text-amber-400" />
                    <span>Global Leaderboards</span>
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Fastest Redline Canyon Circuit lap times
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void refreshLeaderboard()}
                  className="p-2 rounded-md bg-[#151C28] border border-white/10 text-slate-300 hover:text-white cursor-pointer"
                  title="Refresh leaderboard"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${leaderboardLoading ? 'animate-spin' : ''}`} />
                </button>
              </div>

              {!authUser ? (
                <div className="p-3 rounded-lg bg-[#131924] border border-white/10 flex items-center justify-between gap-3">
                  <div className="text-xs text-slate-300">
                    Sign in with Google or Email to submit your best lap times globally.
                  </div>
                  <button
                    type="button"
                    onClick={() => switchTab('settings')}
                    className="px-3 py-1.5 rounded-md bg-[#FF3B30] hover:bg-[#E02E24] text-xs font-semibold text-white shrink-0 cursor-pointer"
                  >
                    Account
                  </button>
                </div>
              ) : (
                <div className="p-3 rounded-lg bg-[#131924] border border-white/10 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="text-slate-400">Your Personal Best Lap</div>
                    <div className="font-mono-tabular text-sm font-bold text-amber-400">
                      {formatRaceTime(save.stats.bestLapMs)}
                    </div>
                  </div>
                  {save.stats.bestLapMs !== null && save.stats.bestLapMs >= 10000 && (
                    <button
                      type="button"
                      onClick={() => void handleManualCloudSync()}
                      className="px-3 py-1.5 rounded-md bg-white/10 hover:bg-white/20 text-white font-semibold cursor-pointer"
                    >
                      Post Score
                    </button>
                  )}
                </div>
              )}

              {leaderboardLoading ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  Loading global standings...
                </div>
              ) : leaderboard.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  No lap records submitted yet. Finish a race to claim #1.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {leaderboard.map((row, i) => {
                    const isMe = authUser?.uid === row.uid;
                    return (
                      <div
                        key={row.uid}
                        className={`p-2.5 rounded-lg border flex items-center justify-between gap-2 text-xs ${
                          isMe
                            ? 'bg-[#FF3B30]/14 border-[#FF3B30]'
                            : 'bg-[#121721] border-white/8'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`font-display font-bold w-5 text-center tabular-nums ${
                              i === 0 ? 'text-amber-400' : 'text-slate-400'
                            }`}
                          >
                            {i + 1}
                          </span>
                          <div className="min-w-0">
                            <div className="font-semibold text-white truncate">
                              {row.displayName}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate">
                              {row.carName} · PI {row.pi} · {row.wins}W
                            </div>
                          </div>
                        </div>
                        <span className="font-mono-tabular font-bold text-white shrink-0">
                          {formatRaceTime(row.bestLapMs)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* SETTINGS TAB (Steering Sensitivity, Controls, Graphics, Account) */}
          {garageTab === 'settings' && (
            <div className="space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
                  <SlidersHorizontal className="w-4 h-4 text-[#FF3B30]" />
                  <span>Settings & Account</span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Tune steering response, graphics, audio, and cloud save sync.
                </p>
              </div>

              {/* Steering Sensitivity */}
              <div className="p-3.5 rounded-lg bg-[#121721] border border-white/8 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-semibold text-white">Steering Sensitivity</div>
                    <div className="text-[11px] text-slate-400">
                      Lower values smooth out keyboard & touch turns
                    </div>
                  </div>
                  <span className="font-mono-tabular text-sm font-bold text-amber-400">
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
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { label: 'Smooth (0.45x)', val: 0.45 },
                    { label: 'Balanced (0.65x)', val: 0.65 },
                    { label: 'Sharp (1.00x)', val: 1.0 },
                  ].map((preset) => (
                    <button
                      key={preset.val}
                      type="button"
                      onClick={() => setSteeringSensitivity(preset.val)}
                      className={`py-1.5 px-2 rounded text-[11px] font-medium cursor-pointer ${
                        Math.abs(steeringSensitivity - preset.val) < 0.03
                          ? 'bg-[#FF3B30] text-white'
                          : 'bg-[#1A212E] text-slate-300 hover:text-white'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Driving & Display */}
              <div className="p-3.5 rounded-lg bg-[#121721] border border-white/8 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-slate-300 font-medium">Default Camera</span>
                  <div className="flex gap-1 p-1 bg-[#181F2B] rounded-md">
                    {(['chase', 'bonnet', 'cockpit'] as CameraMode[]).map((cam) => (
                      <button
                        key={cam}
                        type="button"
                        onClick={() => setCameraMode(cam)}
                        className={`px-2.5 py-1.5 rounded capitalize cursor-pointer ${
                          cameraMode === cam ? 'bg-[#FF3B30] text-white' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {cam}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-slate-300 font-medium">Gearbox</span>
                  <div className="flex gap-1 p-1 bg-[#181F2B] rounded-md">
                    {(['auto', 'manual'] as TransmissionMode[]).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setTransmission(mode)}
                        className={`px-2.5 py-1.5 rounded capitalize cursor-pointer ${
                          transmission === mode ? 'bg-[#FF3B30] text-white' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-slate-300 font-medium">Graphics Quality</span>
                    <div className="text-[10px] text-slate-500 uppercase">
                      Detected tier: {detectHardwareTier(false)}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1 p-1 bg-[#181F2B] rounded-md">
                    <button
                      type="button"
                      onClick={() => setAutoGraphics(true)}
                      className={`px-2 py-1.5 rounded cursor-pointer ${
                        autoGraphics ? 'bg-[#FF3B30] text-white' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Auto
                    </button>
                    {(['low', 'medium', 'high', 'ultra', 'cinematic'] as GraphicsQuality[]).map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => {
                          setGraphicsQuality(q);
                          onChangeGraphics(q);
                        }}
                        className={`px-2 py-1.5 rounded capitalize cursor-pointer ${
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

                <div className="flex items-center justify-between">
                  <span className="text-slate-300 font-medium">Audio</span>
                  <button
                    type="button"
                    onClick={toggleMuted}
                    className="min-h-[36px] px-3 py-1.5 rounded bg-[#181F2B] text-slate-200 hover:bg-[#222B3B] cursor-pointer"
                  >
                    {muted ? 'Muted' : 'Sound On'}
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-300 font-medium">On-Screen Touch Pad</span>
                  <button
                    type="button"
                    onClick={() => setShowTouchControls(!showTouchControls)}
                    className="min-h-[36px] px-3 py-1.5 rounded bg-[#181F2B] text-slate-200 hover:bg-[#222B3B] cursor-pointer"
                  >
                    {showTouchControls ? 'Shown' : 'Hidden'}
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-300 font-medium">Touch Steering Mode</span>
                  <button
                    type="button"
                    onClick={() => setTouchSteeringAssist(!touchSteeringAssist)}
                    className={`min-h-[36px] px-3 py-1.5 rounded cursor-pointer ${
                      touchSteeringAssist
                        ? 'bg-[#FF3B30] text-white'
                        : 'bg-[#181F2B] text-slate-300 hover:bg-[#222B3B]'
                    }`}
                  >
                    {touchSteeringAssist ? 'Analog + Assist' : 'Classic Rocker'}
                  </button>
                </div>

                <div className="pt-2 space-y-2 border-t border-white/8">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-300 font-medium">Phone Tilt Steering</span>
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
                      className={`min-h-[36px] px-3 py-1.5 rounded cursor-pointer ${
                        tiltSteeringEnabled
                          ? 'bg-emerald-500 text-black font-semibold'
                          : 'bg-[#181F2B] text-slate-300 hover:bg-[#222B3B]'
                      }`}
                    >
                      {tiltSteeringEnabled ? 'Tilt + Touch On' : 'Off'}
                    </button>
                  </div>

                  {tiltSteeringEnabled && (
                    <>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-300 font-medium">Tilt Sensitivity</span>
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
                      <div className="flex items-center justify-between">
                        <span className="text-slate-300 font-medium">Invert Tilt Axis</span>
                        <button
                          type="button"
                          onClick={() => setTiltInvert(!tiltInvert)}
                          className={`min-h-[34px] px-3 py-1 rounded cursor-pointer ${
                            tiltInvert
                              ? 'bg-[#FF3B30] text-white'
                              : 'bg-[#181F2B] text-slate-300 hover:bg-[#222B3B]'
                          }`}
                        >
                          {tiltInvert ? 'Inverted' : 'Normal'}
                        </button>
                      </div>
                    </>
                  )}
                </div>

                <div className="pt-1 space-y-2 border-t border-white/8">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-300 font-medium">Mobile Touch Scale</span>
                    <span className="font-mono-tabular text-amber-400 font-semibold">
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

                  <div className="flex items-center justify-between">
                    <span className="text-slate-300 font-medium">Joystick / Analog Sensitivity</span>
                    <span className="font-mono-tabular text-amber-400 font-semibold">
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

                  <div className="flex items-center justify-between">
                    <span className="text-slate-300 font-medium">Camera Look Sensitivity</span>
                    <span className="font-mono-tabular text-amber-400 font-semibold">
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

              {/* Account & Cloud Save */}
              <div className="p-3.5 rounded-lg bg-[#121721] border border-white/8 space-y-2.5 text-xs">
                <div className="font-semibold text-white">Account & Cloud Save</div>
                {authUser ? (
                  <>
                    <div className="text-slate-300">
                      Signed in as <span className="font-semibold text-white">{authUser.displayName}</span> ({authUser.email})
                    </div>
                    <div className="text-slate-400">
                      Cloud status: {authUser.emailVerified ? cloudStatus : 'Email verification required'}
                    </div>
                    {!authUser.emailVerified && (
                      <div className="p-2.5 rounded-md bg-amber-500/12 border border-amber-400/35 text-amber-200 space-y-2">
                        <div>
                          Verify your email address using the link sent to {authUser.email} to enable cross-device saves and global leaderboards.
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={authBusy}
                            onClick={() => void handleRefreshVerification()}
                            className="px-2.5 py-1.5 rounded bg-amber-500 text-black font-semibold cursor-pointer"
                          >
                            I Verified — Refresh
                          </button>
                          <button
                            type="button"
                            disabled={authBusy}
                            onClick={async () => {
                              try {
                                await resendVerificationEmail();
                                setAuthFeedback('Verification email re-sent.');
                              } catch (err) {
                                setAuthFeedback(formatAuthError(err));
                              }
                            }}
                            className="px-2.5 py-1.5 rounded bg-white/10 hover:bg-white/20 text-white font-medium cursor-pointer"
                          >
                            Resend Email
                          </button>
                        </div>
                      </div>
                    )}
                    {authFeedback && <div className="text-emerald-300">{authFeedback}</div>}
                    {cloudError && <div className="text-red-400">{cloudError}</div>}
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        disabled={!authUser.emailVerified}
                        onClick={() => void handleManualCloudSync()}
                        className="flex-1 py-2 rounded-md bg-white/10 hover:bg-white/20 disabled:opacity-45 text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Cloud className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Sync Cloud Save</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void signOutAccount()}
                        className="px-3 py-2 rounded-md bg-[#1A212E] hover:bg-[#242E3F] text-slate-300 flex items-center gap-1.5 cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="space-y-3">
                    <div className="text-slate-400">
                      Guest mode saves locally. Sign in with Google or Email to sync across devices and post to Global Leaderboards.
                    </div>

                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={handleGoogleSignIn}
                      className="w-full py-2 rounded-md bg-[#FF3B30] hover:bg-[#E02E24] disabled:opacity-50 text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      <span>{authBusy ? 'Signing in...' : 'Continue with Google'}</span>
                    </button>

                    <div className="flex items-center gap-2 text-[10px] uppercase tracking-wider text-slate-500">
                      <div className="h-px flex-1 bg-white/10" />
                      <span>or Email Account</span>
                      <div className="h-px flex-1 bg-white/10" />
                    </div>

                    <div className="grid grid-cols-2 gap-1 p-1 bg-[#181F2B] rounded-md">
                      <button
                        type="button"
                        onClick={() => {
                          setEmailAuthMode('signin');
                          setAuthFeedback(null);
                        }}
                        className={`py-1 rounded font-medium cursor-pointer ${
                          emailAuthMode === 'signin'
                            ? 'bg-[#FF3B30] text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Sign In
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEmailAuthMode('signup');
                          setAuthFeedback(null);
                        }}
                        className={`py-1 rounded font-medium cursor-pointer ${
                          emailAuthMode === 'signup'
                            ? 'bg-[#FF3B30] text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Create Account
                      </button>
                    </div>

                    <form onSubmit={handleEmailAuthSubmit} className="space-y-2">
                      {emailAuthMode === 'signup' && (
                        <input
                          type="text"
                          value={displayNameInput}
                          onChange={(e) => setDisplayNameInput(e.target.value)}
                          placeholder="Driver Name"
                          maxLength={40}
                          className="w-full px-3 py-2 rounded-md bg-[#0C1018] border border-white/12 text-base sm:text-xs text-white focus:outline-none focus:border-[#FF3B30]"
                        />
                      )}
                      <input
                        type="email"
                        value={emailInput}
                        onChange={(e) => setEmailInput(e.target.value)}
                        placeholder="Email address"
                        required
                        className="w-full px-3 py-2 rounded-md bg-[#0C1018] border border-white/12 text-base sm:text-xs text-white focus:outline-none focus:border-[#FF3B30]"
                      />
                      <input
                        type="password"
                        value={passwordInput}
                        onChange={(e) => setPasswordInput(e.target.value)}
                        placeholder="Password (min 6 chars)"
                        required
                        minLength={6}
                        className="w-full px-3 py-2 rounded-md bg-[#0C1018] border border-white/12 text-base sm:text-xs text-white focus:outline-none focus:border-[#FF3B30]"
                      />
                      {authFeedback && (
                        <div className="text-[11px] text-amber-300 leading-snug">{authFeedback}</div>
                      )}
                      <div className="flex items-center gap-2">
                        <button
                          type="submit"
                          disabled={authBusy}
                          className="flex-1 py-2 rounded-md bg-white/10 hover:bg-white/20 disabled:opacity-50 text-white font-semibold cursor-pointer"
                        >
                          {emailAuthMode === 'signup' ? 'Create Account' : 'Sign In with Email'}
                        </button>
                        {emailAuthMode === 'signin' && (
                          <button
                            type="button"
                            disabled={authBusy}
                            onClick={() => void handlePasswordReset()}
                            className="px-2.5 py-2 rounded-md bg-[#181F2B] hover:bg-[#232D3F] text-slate-300 cursor-pointer"
                          >
                            Reset
                          </button>
                        )}
                      </div>
                    </form>
                  </div>
                )}
              </div>

              {/* Offline App Install (PWA) */}
              <div className="p-3.5 rounded-lg bg-[#121721] border border-white/8 flex items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-semibold text-white">Install for Offline Play</div>
                  <div className="text-[11px] text-slate-400">
                    Add Redline Valley to your desktop or home screen
                  </div>
                </div>
                <PWAInstallButton compact />
              </div>

              {/* Reset Local Save */}
              <div className="pt-1 flex items-center justify-between text-xs">
                <span className="text-slate-500">Reset local browser profile</span>
                {!confirmReset ? (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="text-slate-400 hover:text-red-400 transition-colors cursor-pointer"
                  >
                    Reset Save
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        resetSaveData();
                        setConfirmReset(false);
                      }}
                      className="text-red-400 font-semibold hover:underline cursor-pointer"
                    >
                      Confirm Reset
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="text-slate-400 hover:text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </aside>
        ) : (
          <div className="flex items-end justify-between gap-2 pb-1 pointer-events-none">
            <button
              type="button"
              onClick={() => setGaragePanelOpen(true)}
              className="pointer-events-auto min-h-[42px] px-3.5 py-2 rounded-lg bg-[#0B0E14]/90 hover:bg-[#161C28] border border-white/15 text-xs font-semibold text-white flex items-center gap-2 cursor-pointer"
            >
              <PanelLeftOpen className="w-4 h-4 text-[#FF3B30]" />
              <span>Show Garage Panel</span>
            </button>

            <div className="md:hidden bg-[#0B0E14]/85 border border-white/10 rounded-lg px-3 py-2 text-[11px] text-slate-300">
              Drag to orbit · {previewCar.name}
            </div>
          </div>
        )}

        {/* Bottom-Right Showroom Turntable Caption */}
        <div className="hidden md:flex flex-col justify-end items-end pb-2 pr-2 pointer-events-none">
          <div className="bg-[#0B0E14]/88 border border-white/10 rounded-lg px-4 py-2.5 text-right">
            <div className="text-[11px] text-slate-400">
              Drag showroom to orbit · {previewCar.brand}
            </div>
            <div className="font-display text-lg font-bold text-white">
              {previewCar.name}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function StatBar({ label, value, pct }: { label: string; value: string; pct: number }) {
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <span className="text-slate-400">{label}</span>
        <span className="font-mono-tabular text-slate-200 font-medium">{value}</span>
      </div>
      <div className="h-1.5 w-full bg-white/10 rounded-sm overflow-hidden">
        <div
          className="h-full bg-[#FF3B30]"
          style={{ width: `${Math.min(100, Math.max(8, pct))}%` }}
        />
      </div>
    </div>
  );
}
