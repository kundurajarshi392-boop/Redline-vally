import { useEffect, useRef, useState } from 'react';
import { RedlineEngine } from './game/RedlineEngine';
import { useGameStore } from './store/useGameStore';
import { GarageShell } from './components/GarageShell';
import { SetupOverlay } from './components/SetupOverlay';
import { RaceHUD } from './components/RaceHUD';
import { FreeRoamHUD } from './components/FreeRoamHUD';
import { WorldMapModal } from './components/WorldMapModal';
import { HouseInteriorModal } from './components/HouseInteriorModal';
import { BusinessInteractModal } from './components/BusinessInteractModal';
import { WorldSimulationModal } from './components/WorldSimulationModal';
import { PauseOverlay } from './components/PauseOverlay';
import { ResultsOverlay } from './components/ResultsOverlay';
import { LoadingOverlay } from './components/LoadingOverlay';
import { OfflineIndicator } from './components/OfflineIndicator';
import { GraphicsQuality } from './types/game';
import {
  publishLeaderboardScore,
  pushCloudSave,
  subscribeAuth,
  syncWithCloudOnSignIn,
} from './firebase/firebaseClient';
import { multiplayerClient } from './network/multiplayerClient';
import {
  flushPendingOfflineRewards,
  getEconomyAccountId,
  syncLedgerSnapshotWithServer,
} from './utils/offlineEconomySync';
import { useViewport } from './hooks/useViewport';
import { hasManualTouchOverride } from './utils/saveStorage';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<RedlineEngine | null>(null);
  const cloudInitializedRef = useRef(false);
  const lastRoomStatusRef = useRef<string | null>(null);
  const [worldSimTab, setWorldSimTab] = useState<'pulse' | 'economy' | 'citizens' | 'transit' | null>(null);

  const phase = useGameStore((s) => s.phase);
  const playMode = useGameStore((s) => s.playMode);
  const explorationMode = useGameStore((s) => s.explorationMode);
  const worldMapOpen = useGameStore((s) => s.worldMapOpen);
  const activeBusinessId = useGameStore((s) => s.activeBusinessId);
  const garageTab = useGameStore((s) => s.garageTab);
  const muted = useGameStore((s) => s.muted);
  const audioVolume = useGameStore((s) => s.audioVolume);
  const steeringSensitivity = useGameStore((s) => s.steeringSensitivity);
  const cameraMode = useGameStore((s) => s.cameraMode);
  const transmission = useGameStore((s) => s.transmission);
  const graphicsQuality = useGameStore((s) => s.graphicsQuality);
  const autoGraphics = useGameStore((s) => s.autoGraphics);
  const showTouchControls = useGameStore((s) => s.showTouchControls);
  const mobileControlScale = useGameStore((s) => s.mobileControlScale);
  const joystickSensitivity = useGameStore((s) => s.joystickSensitivity);
  const cameraSensitivity = useGameStore((s) => s.cameraSensitivity);
  const touchSteeringAssist = useGameStore((s) => s.touchSteeringAssist);
  const wardrobeSuitId = useGameStore((s) => s.wardrobeSuitId);
  const save = useGameStore((s) => s.save);
  const authUser = useGameStore((s) => s.authUser);
  const selectedCarId = useGameStore((s) => s.save.selectedCarId);
  const selectedRacerId = useGameStore((s) => s.save.selectedRacerId);
  const webglError = useGameStore((s) => s.webglError);

  const setPhase = useGameStore((s) => s.setPhase);
  const setGarageTab = useGameStore((s) => s.setGarageTab);
  const setWorldMapOpen = useGameStore((s) => s.setWorldMapOpen);
  const cycleCamera = useGameStore((s) => s.cycleCamera);
  const toggleMuted = useGameStore((s) => s.toggleMuted);
  const setAuthState = useGameStore((s) => s.setAuthState);
  const setCloudStatus = useGameStore((s) => s.setCloudStatus);
  const setCloudError = useGameStore((s) => s.setCloudError);
  const replaceSaveFromCloud = useGameStore((s) => s.replaceSaveFromCloud);
  const applyServerBalance = useGameStore((s) => s.applyServerBalance);
  const refreshPendingSyncCount = useGameStore((s) => s.refreshPendingSyncCount);
  const viewport = useViewport();

  // Keep touch controls automatically enabled on mobile/touch viewports unless user manually overrode
  useEffect(() => {
    if (hasManualTouchOverride()) return;
    const shouldShow = viewport.isMobile || viewport.isTouchDevice;
    if (useGameStore.getState().showTouchControls !== shouldShow) {
      useGameStore.setState({ showTouchControls: shouldShow });
    }
  }, [viewport.isMobile, viewport.isTouchDevice]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new RedlineEngine(container);
    engineRef.current = engine;
    engine.init();

    return () => {
      engine.dispose();
      engineRef.current = null;
      multiplayerClient.disconnect();
    };
  }, []);

  // Subscribe to Firebase Auth & merge cloud save on login
  useEffect(() => {
    const unsub = subscribeAuth((profile) => {
      setAuthState(profile, true);
      if (!profile) {
        cloudInitializedRef.current = false;
        setCloudStatus('guest');
        return;
      }
      if (!profile.emailVerified) {
        cloudInitializedRef.current = false;
        setCloudStatus('offline');
        setCloudError('Verify your email address via the link sent to your inbox to enable cloud sync.');
        return;
      }

      const st = useGameStore.getState();
      setCloudStatus('syncing');
      setCloudError(null);
      syncWithCloudOnSignIn(profile, st.save, st.getSettingsSnapshot())
        .then(({ save: merged, settings }) => {
          cloudInitializedRef.current = true;
          replaceSaveFromCloud(merged, settings);
        })
        .catch((err) => {
          cloudInitializedRef.current = true;
          setCloudStatus('error');
          setCloudError(err instanceof Error ? err.message : 'Cloud sync failed');
        });
    });

    return unsub;
  }, []);

  // Debounced auto-save to Firestore when signed in & verified
  useEffect(() => {
    if (!authUser || !authUser.emailVerified || !cloudInitializedRef.current) return;
    const timer = window.setTimeout(() => {
      const st = useGameStore.getState();
      setCloudStatus('syncing');
      pushCloudSave(authUser, st.save, st.getSettingsSnapshot())
        .then(() => {
          setCloudStatus('synced');
        })
        .catch((err) => {
          setCloudStatus('offline');
          setCloudError(err instanceof Error ? err.message : 'Offline — saved locally');
        });
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [
    authUser,
    save,
    steeringSensitivity,
    cameraMode,
    transmission,
    graphicsQuality,
    autoGraphics,
    muted,
    audioVolume,
    showTouchControls,
    mobileControlScale,
    joystickSensitivity,
    cameraSensitivity,
    touchSteeringAssist,
    wardrobeSuitId,
  ]);

  // Publish personal best lap to Global Leaderboard whenever signed in & verified
  useEffect(() => {
    if (!authUser || !authUser.emailVerified || !cloudInitializedRef.current) return;
    const bestLap = save.stats.bestLapMs;
    if (bestLap === null || bestLap < 10000) return;
    const st = useGameStore.getState();
    const car = st.getActiveEffectiveCar();
    void publishLeaderboardScore(
      authUser,
      save.selectedRacerId,
      car,
      bestLap,
      save.stats.wins,
      save.stats.racesCompleted,
    ).catch(() => {
      // Errors logged via handleFirestoreError; local progress still intact
    });
  }, [authUser, save.stats.bestLapMs, save.stats.wins]);

  // Sync server economy ledger and flush offline rewards when online or account changes
  useEffect(() => {
    const syncEconomy = async () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      const st = useGameStore.getState();
      const accountId = getEconomyAccountId(st.authUser?.uid);
      const snap = await syncLedgerSnapshotWithServer(accountId, st.save);
      if (snap.ok && typeof snap.balance === 'number') {
        applyServerBalance(snap.balance);
      }
      const flushed = await flushPendingOfflineRewards(accountId);
      if (typeof flushed.balance === 'number') {
        applyServerBalance(flushed.balance);
      }
      refreshPendingSyncCount();
    };

    void syncEconomy();
    const onOnline = () => {
      void syncEconomy();
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [authUser]);

  // Subscribe to WebSocket multiplayer room state transitions
  useEffect(() => {
    multiplayerClient.setRoomListener((room) => {
      if (!room) {
        lastRoomStatusRef.current = null;
        return;
      }
      const prev = lastRoomStatusRef.current;
      lastRoomStatusRef.current = room.status;
      if (room.status === 'countdown' && prev !== 'countdown') {
        engineRef.current?.startMultiplayerRace(room);
      }
    });
    return () => multiplayerClient.setRoomListener(null);
  }, []);

  useEffect(() => {
    if (!muted) {
      engineRef.current?.sound.init();
    }
    engineRef.current?.sound.setMuted(muted);
    engineRef.current?.sound.setVolume(audioVolume);
  }, [muted, audioVolume]);

  useEffect(() => {
    engineRef.current?.syncPlayerCarModel();
  }, [selectedCarId, selectedRacerId, wardrobeSuitId]);

  useEffect(() => {
    engineRef.current?.syncPerformanceConfig(graphicsQuality, autoGraphics);
  }, [graphicsQuality, autoGraphics]);

  const handleStartRace = () => {
    engineRef.current?.startRace();
  };

  const handleStartFreeRoam = () => {
    engineRef.current?.startFreeRoam();
  };

  const handleChangeGraphics = (q: GraphicsQuality) => {
    engineRef.current?.setGraphicsQuality(q);
  };

  const handleBackFromRace = () => {
    if (playMode === 'multiplayer') {
      multiplayerClient.send({ type: 'leave_room' });
      engineRef.current?.returnToSetup('multiplayer');
    } else {
      engineRef.current?.returnToSetup('garage');
    }
  };

  return (
    <div className="relative w-full h-[100dvh] overflow-hidden bg-[#090B0F]">
      {/* Dedicated isolated WebGL canvas container */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      <LoadingOverlay />
      <OfflineIndicator />

      {webglError && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-[#090B0F] p-6">
          <div className="max-w-md bg-[#11151C] border border-white/10 rounded-xl p-6 text-center space-y-3">
            <h2 className="font-display text-xl font-bold text-white">Graphics Context Issue</h2>
            <p className="text-sm text-slate-400">{webglError}</p>
          </div>
        </div>
      )}

      {phase === 'setup' && garageTab !== 'race_setup' && (
        <GarageShell
          onEnterRaceSetup={() => {
            engineRef.current?.setPreviewCarId(null);
            setGarageTab('race_setup');
          }}
          onStartFreeRoam={handleStartFreeRoam}
          onPreviewCar={(carId) => engineRef.current?.setPreviewCarId(carId)}
          onChangeGraphics={handleChangeGraphics}
        />
      )}

      {phase === 'setup' && garageTab === 'race_setup' && (
        <SetupOverlay
          onStartRace={handleStartRace}
          onBackToGarage={() => setGarageTab('garage')}
          onChangeGraphics={handleChangeGraphics}
        />
      )}

      {(phase === 'countdown' || phase === 'racing') &&
        (playMode === 'race' || playMode === 'multiplayer') && (
          <RaceHUD
            onCycleCamera={cycleCamera}
            onPause={() => setPhase('paused')}
            onResetCar={() => engineRef.current?.resetPlayerToTrack()}
            onToggleMute={toggleMuted}
            onTouchInput={(partial) => engineRef.current?.setTouchInputs(partial)}
            onCameraDrag={(dx, dy) => engineRef.current?.nudgeDriveLook(dx, dy)}
            onManualShift={(delta) => engineRef.current?.triggerManualShift(delta)}
          />
        )}

      {phase === 'racing' && playMode === 'freeroam' && explorationMode !== 'inside_house' && (
        <FreeRoamHUD
          onCycleCamera={cycleCamera}
          onCycleWalkCamera={() => engineRef.current?.toggleWalkingCameraView()}
          onPause={() => setPhase('paused')}
          onResetCar={() => engineRef.current?.resetPlayerToTrack()}
          onToggleMute={toggleMuted}
          onToggleWalkOrHouse={() => engineRef.current?.toggleWalkOrHouse()}
          onInteractBusiness={() => engineRef.current?.interactNearbyBusiness()}
          onRestorePersonalCar={() => engineRef.current?.restorePersonalCar()}
          onOpenWorldMap={() => setWorldMapOpen(true)}
          onOpenWorldSim={(tab = 'pulse') => setWorldSimTab(tab)}
          onTouchInput={(partial) => engineRef.current?.setTouchInputs(partial)}
          onCameraDrag={(dx, dy) => {
            if (useGameStore.getState().explorationMode === 'walking') {
              engineRef.current?.nudgeWalkLook(dx, dy);
            } else {
              engineRef.current?.nudgeDriveLook(dx, dy);
            }
          }}
          onManualShift={(delta) => engineRef.current?.triggerManualShift(delta)}
          onFight={() => engineRef.current?.triggerMeleeAttack()}
          onJump={() => engineRef.current?.triggerJump()}
          onToggleHeadlights={() => engineRef.current?.toggleHeadlights()}
          onToggleCrouch={() => engineRef.current?.toggleWalkerCrouch()}
          onSitBench={() => engineRef.current?.toggleSitNearbyBench()}
        />
      )}

      {phase === 'racing' && playMode === 'freeroam' && activeBusinessId && (
        <BusinessInteractModal
          onRefuelNitro={() => engineRef.current?.refuelFreeRoamNitro()}
          onOpenGarageCustomise={() => engineRef.current?.returnToSetup('customise')}
          onRepairCar={() => engineRef.current?.repairPlayerCarService()}
          onHealPlayer={() => engineRef.current?.healPlayerMedical()}
        />
      )}

      {phase === 'racing' && playMode === 'freeroam' && worldSimTab !== null && (
        <WorldSimulationModal
          initialTab={worldSimTab}
          onClose={() => setWorldSimTab(null)}
          onFastTravel={(x, z) => engineRef.current?.fastTravelTo(x, z)}
          onBoardTransitBus={(stopId) => engineRef.current?.boardTransitBus(stopId) ?? false}
        />
      )}

      {phase === 'racing' && playMode === 'freeroam' && worldMapOpen && (
        <WorldMapModal
          onClose={() => setWorldMapOpen(false)}
          onFastTravel={(x, z) => engineRef.current?.fastTravelTo(x, z)}
          onEnterHouseDirect={(houseId, x, z) => {
            engineRef.current?.fastTravelTo(x, z);
            engineRef.current?.enterHouse(houseId);
          }}
          onSwitchToCircuitRace={() => {
            setWorldMapOpen(false);
            engineRef.current?.returnToSetup('race_setup');
          }}
        />
      )}

      {phase === 'racing' && playMode === 'freeroam' && explorationMode === 'inside_house' && (
        <HouseInteriorModal
          onExitHouse={() => engineRef.current?.exitHouseToWorld()}
          onOpenGarageCustomise={() => engineRef.current?.returnToSetup('customise')}
          onTouchInput={(partial) => engineRef.current?.setTouchInputs(partial)}
        />
      )}

      {phase === 'paused' && (
        <PauseOverlay
          onResume={() => setPhase('racing')}
          onRestart={
            playMode === 'freeroam'
              ? handleStartFreeRoam
              : playMode === 'multiplayer'
                ? handleBackFromRace
                : handleStartRace
          }
          onExitToSetup={handleBackFromRace}
          onChangeGraphics={handleChangeGraphics}
        />
      )}

      {phase === 'finished' && (
        <ResultsOverlay
          onRaceAgain={() => {
            if (playMode === 'multiplayer') {
              multiplayerClient.send({ type: 'leave_room' });
              engineRef.current?.returnToSetup('multiplayer');
            } else {
              handleStartRace();
            }
          }}
          onBackToGarage={handleBackFromRace}
        />
      )}
    </div>
  );
}
