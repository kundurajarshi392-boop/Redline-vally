import { create } from 'zustand';
import {
  PHASE2_CARS,
  PHASE2_RACERS,
  UPGRADE_METADATA,
} from '../data/phase2Content';
import { FURNITURE_CATALOG, WORLD_BUSINESSES } from '../data/phase3WorldContent';
import { DAILY_MISSIONS } from '../data/phase5StoreContent';
import {
  isCareerEventCleared,
  REGIONAL_CAREER_EVENTS,
} from '../data/phase6CareerContent';
import { BUSINESS_SCHEDULE_BY_ID } from '../data/worldInfinityData';
import {
  advanceWorldSimulation,
  createInitialWorldSimulationState,
  getStageFromProgress,
  normalizeWorldSimulationState,
} from '../game/simulation/WorldSimulationEngine';
import {
  ActiveDeliveryJob,
  AuthProfile,
  CameraMode,
  CarCustomisation,
  CloudSyncStatus,
  DifficultyLevel,
  EffectiveCarSpec,
  ExplorationMode,
  GarageTab,
  GraphicsQuality,
  GtaRadioStationId,
  LeaderboardEntry,
  MultiplayerRoomState,
  PlayerSaveData,
  PlayerSettings,
  PlayMode,
  PurchaseReceipt,
  RaceMode,
  RacePhase,
  RaceTelemetry,
  RacerCharacter,
  RewardBreakdown,
  TrackLayoutId,
  TransmissionMode,
  UpgradeCategory,
  WalkingViewMode,
  WeatherType,
  WorldSimulationState,
  WorldTelemetry,
  WorldWaypoint,
  WorldZoneId,
} from '../types/game';
import {
  computeEffectiveCarSpec,
  computeRaceReward,
  createDefaultCarState,
  createInitialSaveData,
  getCarSavedState,
  loadPendingOfflineRewards,
  loadPlayerSettings,
  loadPurchaseReceipts,
  loadSaveData,
  markManualTouchOverride,
  normalizeMissions,
  persistPlayerSettings,
  persistPurchaseReceipts,
  persistSaveData,
} from '../utils/saveStorage';
import {
  getEconomyAccountId,
  verifyMissionRewardWithServer,
  verifyRaceRewardWithServer,
  verifyWorldTokenWithServer,
} from '../utils/offlineEconomySync';

interface GameStoreState {
  playMode: PlayMode;
  raceMode: RaceMode;
  selectedTrackId: TrackLayoutId;
  selectedEventId: string;
  raceWeather: WeatherType;
  raceTimePreset: 'day' | 'sunset' | 'night';
  explorationMode: ExplorationMode;
  activeHouseId: string | null;
  phase: RacePhase;
  garageTab: GarageTab;
  garagePanelOpen: boolean;
  cameraMode: CameraMode;
  transmission: TransmissionMode;
  difficulty: DifficultyLevel;
  totalLaps: number;
  graphicsQuality: GraphicsQuality;
  autoGraphics: boolean;
  muted: boolean;
  audioVolume: number;
  showTouchControls: boolean;
  steeringSensitivity: number;
  mobileControlScale: number;
  joystickSensitivity: number;
  cameraSensitivity: number;
  touchSteeringAssist: boolean;
  tiltSteeringEnabled: boolean;
  tiltSensitivity: number;
  tiltInvert: boolean;
  wardrobeSuitId: string;
  engineReady: boolean;
  webglError: string | null;
  lapNotification: { lap: number; timeMs: number } | null;
  tokenToast: { amount: number; zoneName: string } | null;
  lastReward: RewardBreakdown | null;
  telemetry: RaceTelemetry;
  worldTelemetry: WorldTelemetry;
  trackOutline: Array<{ x: number; z: number }>;
  worldRoadOutline: Array<{ x: number; z: number }>;

  // Environment & GTA Neighborhood controls (Phase 3 / 8)
  weather: WeatherType;
  autoWeather: boolean;
  timeOfDay: number;
  autoDayNight: boolean;
  worldMapOpen: boolean;
  walkingViewMode: WalkingViewMode;
  walkingSpeedBoostUntil: number;
  activeBusinessId: string | null;
  activeDelivery: ActiveDeliveryJob | null;
  activeStoryMissionId: string | null;
  businessToast: string | null;
  customWaypoint: WorldWaypoint | null;
  radioStation: GtaRadioStationId;

  // Phase 4: Auth, Cloud Save, Leaderboard & Multiplayer
  authUser: AuthProfile | null;
  authReady: boolean;
  cloudStatus: CloudSyncStatus;
  cloudError: string | null;
  leaderboard: LeaderboardEntry[];
  leaderboardLoading: boolean;
  mpConnected: boolean;
  mpClientId: string | null;
  mpRoom: MultiplayerRoomState | null;
  mpError: string | null;

  // Phase 5: Store, Receipts & Offline Queue
  receipts: PurchaseReceipt[];
  pendingSyncCount: number;

  // Persistent Career Save
  save: PlayerSaveData;

  // Derived Helpers
  getActiveRacer: () => RacerCharacter;
  getActiveEffectiveCar: () => EffectiveCarSpec;
  getSettingsSnapshot: () => PlayerSettings;

  // Actions
  setPlayMode: (mode: PlayMode) => void;
  setRaceMode: (mode: RaceMode) => void;
  setSelectedTrackId: (trackId: TrackLayoutId) => void;
  selectCareerEvent: (eventId: string) => void;
  setRaceWeather: (w: WeatherType) => void;
  setRaceTimePreset: (preset: 'day' | 'sunset' | 'night') => void;
  setExplorationMode: (mode: ExplorationMode) => void;
  setActiveHouseId: (houseId: string | null) => void;
  setPhase: (phase: RacePhase) => void;
  setGarageTab: (tab: GarageTab) => void;
  setGaragePanelOpen: (open: boolean) => void;
  toggleGaragePanel: () => void;
  cycleCamera: () => void;
  setCameraMode: (mode: CameraMode) => void;
  setTransmission: (mode: TransmissionMode) => void;
  setDifficulty: (level: DifficultyLevel) => void;
  setTotalLaps: (laps: number) => void;
  setGraphicsQuality: (quality: GraphicsQuality) => void;
  setAutoGraphics: (auto: boolean) => void;
  toggleMuted: () => void;
  setAudioVolume: (volume: number) => void;
  setShowTouchControls: (show: boolean) => void;
  setSteeringSensitivity: (sens: number) => void;
  setMobileControlScale: (scale: number) => void;
  setJoystickSensitivity: (sens: number) => void;
  setCameraSensitivity: (sens: number) => void;
  setTouchSteeringAssist: (assist: boolean) => void;
  setTiltSteeringEnabled: (enabled: boolean) => void;
  setTiltSensitivity: (sens: number) => void;
  setTiltInvert: (invert: boolean) => void;
  setWardrobeSuitId: (suitId: string) => void;
  setEngineReady: (ready: boolean) => void;
  setWebglError: (err: string | null) => void;
  setTrackOutline: (pts: Array<{ x: number; z: number }>) => void;
  setWorldRoadOutline: (pts: Array<{ x: number; z: number }>) => void;
  setLapNotification: (note: { lap: number; timeMs: number } | null) => void;
  setTokenToast: (toast: { amount: number; zoneName: string } | null) => void;
  updateTelemetry: (telemetry: RaceTelemetry) => void;
  updateWorldTelemetry: (wt: WorldTelemetry) => void;

  setWeather: (weather: WeatherType) => void;
  setAutoWeather: (auto: boolean) => void;
  setTimeOfDay: (hour: number) => void;
  setAutoDayNight: (auto: boolean) => void;
  setWorldMapOpen: (open: boolean) => void;
  setWalkingViewMode: (mode: WalkingViewMode) => void;
  toggleWalkingViewMode: () => void;
  setActiveBusinessId: (id: string | null) => void;
  setActiveDelivery: (job: ActiveDeliveryJob | null) => void;
  setActiveStoryMissionId: (id: string | null) => void;
  completeStoryMission: (missionId: string, rewardTokens: number, title: string) => void;
  spendTokens: (amount: number, label: string) => boolean;
  activateWalkBoost: (durationMs?: number) => void;
  setBusinessToast: (msg: string | null) => void;
  setCustomWaypoint: (wp: WorldWaypoint | null) => void;
  setRadioStation: (station: GtaRadioStationId) => void;
  cycleRadioStation: () => void;
  grantFreeRoamReward: (amount: number, label: string) => void;

  // Project Infinity Living World Actions
  getWorldSimulation: () => WorldSimulationState;
  tickWorldSimulation: (
    simHoursDelta: number,
    weather: WeatherType,
    restockBusinessId?: string | null,
  ) => void;
  buyWholesaleFreight: (bizId: string) => boolean;
  sellWholesaleFreight: (bizId: string) => boolean;
  investInBusiness: (bizId: string) => boolean;
  fundConstructionProject: (projectId: string) => boolean;
  recordWorldConsequence: (params: {
    kind: 'positive' | 'negative';
    zoneId: WorldZoneId;
    businessId?: string | null;
    summary: string;
    repDelta: number;
    trustDelta?: number;
  }) => void;

  // Phase 4 Actions
  setAuthState: (user: AuthProfile | null, ready?: boolean) => void;
  setCloudStatus: (status: CloudSyncStatus) => void;
  setCloudError: (err: string | null) => void;
  replaceSaveFromCloud: (save: PlayerSaveData, settings?: Partial<PlayerSettings>) => void;
  setLeaderboard: (entries: LeaderboardEntry[]) => void;
  setLeaderboardLoading: (loading: boolean) => void;
  setMultiplayerState: (patch: {
    mpConnected?: boolean;
    mpClientId?: string | null;
    mpRoom?: MultiplayerRoomState | null;
    mpError?: string | null;
  }) => void;

  // Progression Actions
  selectRacer: (racerId: string) => void;
  selectCar: (carId: string) => void;
  buyCar: (carId: string) => boolean;
  buyUpgrade: (category: UpgradeCategory) => boolean;
  updateCustomisation: (patch: Partial<CarCustomisation>) => void;
  collectWorldToken: (tokenId: string, amount: number, zoneName: string) => void;
  buyFurniture: (furnitureId: string, houseId: string) => boolean;
  toggleFurnitureInHouse: (furnitureId: string, houseId: string) => void;
  awardRaceFinish: (params: {
    position: number;
    bestLapMs: number | null;
    driftDistanceM: number;
  }) => void;
  claimDailyMission: (missionId: string) => Promise<boolean>;
  creditVerifiedPurchase: (
    receipt: PurchaseReceipt,
    serverBalance?: number,
  ) => void;
  applyServerBalance: (serverBalance: number) => void;
  refreshPendingSyncCount: () => void;
  clearLastReward: () => void;
  resetSaveData: () => void;
}

const INITIAL_TELEMETRY: RaceTelemetry = {
  speedKmh: 0,
  rpm: 950,
  maxRpm: 8500,
  gear: 1,
  nitro: 100,
  maxNitro: 100,
  isNitroActive: false,
  isDrifting: false,
  surface: 'tarmac',
  position: 4,
  totalRacers: 4,
  lap: 1,
  totalLaps: 3,
  raceTimeMs: 0,
  currentLapMs: 0,
  bestLapMs: null,
  lastLapMs: null,
  wrongWay: false,
  countdownValue: 3,
  topSpeedReachedKmh: 0,
  driftDistanceM: 0,
  isSlipstreaming: false,
  lapDeltaMs: null,
  mapDots: [],
  standings: [],
};

const INITIAL_WORLD_TELEMETRY: WorldTelemetry = {
  playerX: 0,
  playerZ: -380,
  playerHeading: 0,
  cameraYaw: 0,
  carX: 0,
  carZ: -380,
  zoneId: 'neon-city',
  nearCar: true,
  nearHouseId: null,
  nearBusinessId: null,
  nearStreetCarName: null,
  drivingStreetCarName: null,
  walkingViewMode: 'third',
  health: 100,
  armor: 100,
  stamina: 100,
  wantedLevel: 0,
  wantedEvading: false,
  carHp: 100,
  carDestroyed: false,
  policeDots: [],
  streetCarDots: [],
};

const initialSave = loadSaveData();
const initialSettings = loadPlayerSettings();

function syncSettingsStorage(state: GameStoreState) {
  persistPlayerSettings({
    steeringSensitivity: state.steeringSensitivity,
    cameraMode: state.cameraMode,
    transmission: state.transmission,
    graphicsQuality: state.graphicsQuality,
    autoGraphics: state.autoGraphics,
    muted: state.muted,
    audioVolume: state.audioVolume,
    showTouchControls: state.showTouchControls,
    mobileControlScale: state.mobileControlScale,
    joystickSensitivity: state.joystickSensitivity,
    cameraSensitivity: state.cameraSensitivity,
    touchSteeringAssist: state.touchSteeringAssist,
    tiltSteeringEnabled: state.tiltSteeringEnabled,
    tiltSensitivity: state.tiltSensitivity,
    tiltInvert: state.tiltInvert,
    wardrobeSuitId: state.wardrobeSuitId,
  });
}

let tokenToastTimer: number | null = null;
let businessToastTimer: number | null = null;

export const useGameStore = create<GameStoreState>((set, get) => ({
  playMode: 'race',
  raceMode: 'quick',
  selectedTrackId: 'canyon',
  selectedEventId: REGIONAL_CAREER_EVENTS[0].id,
  raceWeather: 'sunny',
  raceTimePreset: 'day',
  explorationMode: 'driving',
  activeHouseId: null,
  phase: 'setup',
  garageTab: 'garage',
  garagePanelOpen: true,
  cameraMode: initialSettings.cameraMode,
  transmission: initialSettings.transmission,
  difficulty: 'pro',
  totalLaps: 3,
  graphicsQuality: initialSettings.graphicsQuality,
  autoGraphics: initialSettings.autoGraphics ?? true,
  muted: initialSettings.muted,
  audioVolume: typeof initialSettings.audioVolume === 'number' ? initialSettings.audioVolume : 0.85,
  showTouchControls: initialSettings.showTouchControls,
  steeringSensitivity: initialSettings.steeringSensitivity,
  mobileControlScale: initialSettings.mobileControlScale ?? 1.0,
  joystickSensitivity: initialSettings.joystickSensitivity ?? 1.0,
  cameraSensitivity: initialSettings.cameraSensitivity ?? 1.0,
  touchSteeringAssist: initialSettings.touchSteeringAssist ?? initialSettings.showTouchControls,
  tiltSteeringEnabled: initialSettings.tiltSteeringEnabled ?? false,
  tiltSensitivity: initialSettings.tiltSensitivity ?? 1.0,
  tiltInvert: initialSettings.tiltInvert ?? false,
  wardrobeSuitId: initialSettings.wardrobeSuitId || 'team-default',
  engineReady: false,
  webglError: null,
  lapNotification: null,
  tokenToast: null,
  lastReward: null,
  telemetry: INITIAL_TELEMETRY,
  worldTelemetry: INITIAL_WORLD_TELEMETRY,
  trackOutline: [],
  worldRoadOutline: [],

  weather: 'sunny',
  autoWeather: false,
  timeOfDay: 14.5,
  autoDayNight: true,
  worldMapOpen: false,
  walkingViewMode: 'third',
  walkingSpeedBoostUntil: 0,
  activeBusinessId: null,
  activeDelivery: null,
  activeStoryMissionId: null,
  businessToast: null,
  customWaypoint: null,
  radioStation: 'synthwave',

  authUser: null,
  authReady: false,
  cloudStatus: 'guest',
  cloudError: null,
  leaderboard: [],
  leaderboardLoading: false,
  mpConnected: false,
  mpClientId: null,
  mpRoom: null,
  mpError: null,

  receipts: loadPurchaseReceipts(),
  pendingSyncCount: loadPendingOfflineRewards().length,

  save: initialSave,

  getActiveRacer: () => {
    const { save } = get();
    return PHASE2_RACERS.find((r) => r.id === save.selectedRacerId) || PHASE2_RACERS[0];
  },

  getActiveEffectiveCar: () => {
    const { save } = get();
    const car = PHASE2_CARS.find((c) => c.id === save.selectedCarId) || PHASE2_CARS[0];
    const racer = PHASE2_RACERS.find((r) => r.id === save.selectedRacerId) || PHASE2_RACERS[0];
    const savedState = getCarSavedState(save, car.id);
    return computeEffectiveCarSpec(car, savedState.upgrades, racer, savedState);
  },

  getSettingsSnapshot: () => {
    const s = get();
    return {
      steeringSensitivity: s.steeringSensitivity,
      cameraMode: s.cameraMode,
      transmission: s.transmission,
      graphicsQuality: s.graphicsQuality,
      autoGraphics: s.autoGraphics,
      muted: s.muted,
      audioVolume: s.audioVolume,
      showTouchControls: s.showTouchControls,
      mobileControlScale: s.mobileControlScale,
      joystickSensitivity: s.joystickSensitivity,
      cameraSensitivity: s.cameraSensitivity,
      touchSteeringAssist: s.touchSteeringAssist,
      tiltSteeringEnabled: s.tiltSteeringEnabled,
      tiltSensitivity: s.tiltSensitivity,
      tiltInvert: s.tiltInvert,
      wardrobeSuitId: s.wardrobeSuitId,
    };
  },

  setPlayMode: (playMode) => set({ playMode }),
  setSelectedTrackId: (selectedTrackId) => set({ selectedTrackId }),
  setRaceMode: (raceMode) =>
    set((state) => {
      if (raceMode === 'career') {
        const evt =
          REGIONAL_CAREER_EVENTS.find((e) => e.id === state.selectedEventId) ||
          REGIONAL_CAREER_EVENTS[0];
        const preset: 'day' | 'sunset' | 'night' =
          evt.timeOfDay >= 20 || evt.timeOfDay < 6
            ? 'night'
            : evt.timeOfDay >= 17 || evt.timeOfDay < 8.5
              ? 'sunset'
              : 'day';
        return {
          raceMode,
          selectedTrackId: evt.trackId,
          selectedEventId: evt.id,
          totalLaps: evt.laps,
          difficulty: evt.difficulty,
          raceWeather: evt.weather,
          raceTimePreset: preset,
        };
      }
      return { raceMode };
    }),
  selectCareerEvent: (eventId) =>
    set(() => {
      const evt =
        REGIONAL_CAREER_EVENTS.find((e) => e.id === eventId) || REGIONAL_CAREER_EVENTS[0];
      const preset: 'day' | 'sunset' | 'night' =
        evt.timeOfDay >= 20 || evt.timeOfDay < 6
          ? 'night'
          : evt.timeOfDay >= 17 || evt.timeOfDay < 8.5
            ? 'sunset'
            : 'day';
      return {
        raceMode: 'career',
        selectedTrackId: evt.trackId,
        selectedEventId: evt.id,
        totalLaps: evt.laps,
        difficulty: evt.difficulty,
        raceWeather: evt.weather,
        raceTimePreset: preset,
      };
    }),
  setRaceWeather: (raceWeather) => set({ raceWeather }),
  setRaceTimePreset: (raceTimePreset) => set({ raceTimePreset }),
  setExplorationMode: (explorationMode) => set({ explorationMode }),
  setActiveHouseId: (activeHouseId) => set({ activeHouseId }),
  setPhase: (phase) => set({ phase }),
  setGarageTab: (garageTab) => set({ garageTab }),
  setGaragePanelOpen: (garagePanelOpen) => set({ garagePanelOpen }),
  toggleGaragePanel: () => set((state) => ({ garagePanelOpen: !state.garagePanelOpen })),

  cycleCamera: () =>
    set((state) => {
      const order: CameraMode[] = ['chase', 'bonnet', 'cockpit', 'cinematic'];
      const next = order[(order.indexOf(state.cameraMode) + 1) % order.length];
      const nextState = { ...state, cameraMode: next };
      syncSettingsStorage(nextState);
      return { cameraMode: next };
    }),

  setCameraMode: (cameraMode) =>
    set((state) => {
      const nextState = { ...state, cameraMode };
      syncSettingsStorage(nextState);
      return { cameraMode };
    }),

  setTransmission: (transmission) =>
    set((state) => {
      const nextState = { ...state, transmission };
      syncSettingsStorage(nextState);
      return { transmission };
    }),

  setDifficulty: (difficulty) => set({ difficulty }),
  setTotalLaps: (totalLaps) => set({ totalLaps }),

  setGraphicsQuality: (graphicsQuality) =>
    set((state) => {
      const nextState = { ...state, graphicsQuality, autoGraphics: false };
      syncSettingsStorage(nextState);
      return { graphicsQuality, autoGraphics: false };
    }),

  setAutoGraphics: (autoGraphics) =>
    set((state) => {
      const nextState = { ...state, autoGraphics };
      syncSettingsStorage(nextState);
      return { autoGraphics };
    }),

  toggleMuted: () =>
    set((state) => {
      const muted = !state.muted;
      const nextState = { ...state, muted };
      syncSettingsStorage(nextState);
      return { muted };
    }),

  setAudioVolume: (vol) =>
    set((state) => {
      const audioVolume = Math.round(Math.min(1, Math.max(0, vol)) * 100) / 100;
      const nextState = { ...state, audioVolume };
      syncSettingsStorage(nextState);
      return { audioVolume };
    }),

  setShowTouchControls: (showTouchControls) =>
    set((state) => {
      markManualTouchOverride();
      const nextState = { ...state, showTouchControls };
      syncSettingsStorage(nextState);
      return { showTouchControls };
    }),

  setSteeringSensitivity: (sens) =>
    set((state) => {
      const steeringSensitivity = Math.round(Math.min(1.5, Math.max(0.3, sens)) * 100) / 100;
      const nextState = { ...state, steeringSensitivity };
      syncSettingsStorage(nextState);
      return { steeringSensitivity };
    }),

  setMobileControlScale: (scale) =>
    set((state) => {
      const mobileControlScale = Math.round(Math.min(1.35, Math.max(0.75, scale)) * 100) / 100;
      const nextState = { ...state, mobileControlScale };
      syncSettingsStorage(nextState);
      return { mobileControlScale };
    }),

  setJoystickSensitivity: (sens) =>
    set((state) => {
      const joystickSensitivity = Math.round(Math.min(1.8, Math.max(0.5, sens)) * 100) / 100;
      const nextState = { ...state, joystickSensitivity };
      syncSettingsStorage(nextState);
      return { joystickSensitivity };
    }),

  setCameraSensitivity: (sens) =>
    set((state) => {
      const cameraSensitivity = Math.round(Math.min(2.0, Math.max(0.4, sens)) * 100) / 100;
      const nextState = { ...state, cameraSensitivity };
      syncSettingsStorage(nextState);
      return { cameraSensitivity };
    }),

  setTouchSteeringAssist: (touchSteeringAssist) =>
    set((state) => {
      const nextState = { ...state, touchSteeringAssist };
      syncSettingsStorage(nextState);
      return { touchSteeringAssist };
    }),

  setTiltSteeringEnabled: (tiltSteeringEnabled) =>
    set((state) => {
      const nextState = { ...state, tiltSteeringEnabled };
      syncSettingsStorage(nextState);
      return { tiltSteeringEnabled };
    }),

  setTiltSensitivity: (sens) =>
    set((state) => {
      const tiltSensitivity = Math.round(Math.min(1.8, Math.max(0.6, sens)) * 100) / 100;
      const nextState = { ...state, tiltSensitivity };
      syncSettingsStorage(nextState);
      return { tiltSensitivity };
    }),

  setTiltInvert: (tiltInvert) =>
    set((state) => {
      const nextState = { ...state, tiltInvert };
      syncSettingsStorage(nextState);
      return { tiltInvert };
    }),

  setWardrobeSuitId: (wardrobeSuitId) =>
    set((state) => {
      const nextState = { ...state, wardrobeSuitId };
      syncSettingsStorage(nextState);
      return { wardrobeSuitId };
    }),

  setEngineReady: (engineReady) => set({ engineReady }),
  setWebglError: (webglError) => set({ webglError }),
  setTrackOutline: (trackOutline) => set({ trackOutline }),
  setWorldRoadOutline: (worldRoadOutline) => set({ worldRoadOutline }),
  setLapNotification: (lapNotification) => set({ lapNotification }),
  setTokenToast: (tokenToast) => {
    if (tokenToastTimer !== null) {
      window.clearTimeout(tokenToastTimer);
      tokenToastTimer = null;
    }
    set({ tokenToast });
    if (tokenToast) {
      tokenToastTimer = window.setTimeout(() => {
        tokenToastTimer = null;
        set({ tokenToast: null });
      }, 2800);
    }
  },
  updateTelemetry: (telemetry) => set({ telemetry }),
  updateWorldTelemetry: (worldTelemetry) => set({ worldTelemetry }),

  setWeather: (weather) => set({ weather }),
  setAutoWeather: (autoWeather) => set({ autoWeather }),
  setTimeOfDay: (timeOfDay) => set({ timeOfDay: ((timeOfDay % 24) + 24) % 24 }),
  setAutoDayNight: (autoDayNight) => set({ autoDayNight }),
  setWorldMapOpen: (worldMapOpen) => set({ worldMapOpen }),
  setWalkingViewMode: (walkingViewMode) => set({ walkingViewMode }),
  toggleWalkingViewMode: () =>
    set((state) => ({
      walkingViewMode: state.walkingViewMode === 'third' ? 'first' : 'third',
    })),
  setActiveBusinessId: (activeBusinessId) => set({ activeBusinessId }),
  setActiveDelivery: (activeDelivery) => set({ activeDelivery }),
  activateWalkBoost: (durationMs = 60000) =>
    set({ walkingSpeedBoostUntil: Date.now() + durationMs }),
  setBusinessToast: (businessToast) => {
    if (businessToastTimer !== null) {
      window.clearTimeout(businessToastTimer);
      businessToastTimer = null;
    }
    set({ businessToast });
    if (businessToast) {
      businessToastTimer = window.setTimeout(() => {
        businessToastTimer = null;
        set({ businessToast: null });
      }, 3000);
    }
  },
  setCustomWaypoint: (customWaypoint) => set({ customWaypoint }),
  setRadioStation: (radioStation) => set({ radioStation }),
  cycleRadioStation: () =>
    set((state) => {
      const order: GtaRadioStationId[] = ['synthwave', 'rock', 'westcoast', 'off'];
      const next = order[(order.indexOf(state.radioStation) + 1) % order.length];
      return { radioStation: next };
    }),
  setActiveStoryMissionId: (activeStoryMissionId) => set({ activeStoryMissionId }),
  completeStoryMission: (missionId, rewardTokens, title) => {
    const prev = get();
    const completed = prev.save.completedStoryIds || [];
    if (completed.includes(missionId)) return;
    const safeAmount = Math.max(0, Math.round(rewardTokens));
    const tx = {
      id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label: `Mission: ${title}`,
      amount: safeAmount,
      category: 'mission' as const,
      timestamp: Date.now(),
    };
    const nextCompleted = [...completed, missionId];
    const nextSave: PlayerSaveData = {
      ...prev.save,
      tokens: prev.save.tokens + safeAmount,
      storyMissionIndex: Math.max(prev.save.storyMissionIndex ?? 0, nextCompleted.length),
      completedStoryIds: nextCompleted,
      transactions: [tx, ...(prev.save.transactions || [])].slice(0, 40),
    };
    persistSaveData(nextSave);
    set({
      save: nextSave,
      activeStoryMissionId: null,
    });
    get().setTokenToast({ amount: safeAmount, zoneName: `Mission Complete: ${title}` });
  },
  spendTokens: (amount, label) => {
    const prev = get();
    const cost = Math.max(0, Math.round(amount));
    if (prev.save.tokens < cost) return false;
    const tx = {
      id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label,
      amount: -cost,
      category: 'service' as const,
      timestamp: Date.now(),
    };
    const nextSave: PlayerSaveData = {
      ...prev.save,
      tokens: prev.save.tokens - cost,
      transactions: [tx, ...(prev.save.transactions || [])].slice(0, 40),
    };
    persistSaveData(nextSave);
    set({ save: nextSave });
    return true;
  },
  grantFreeRoamReward: (amount, label) => {
    const prev = get();
    const safeAmount = Math.max(0, Math.round(amount));
    const tx = {
      id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label,
      amount: safeAmount,
      category: 'delivery' as const,
      timestamp: Date.now(),
    };
    const nextSave: PlayerSaveData = {
      ...prev.save,
      tokens: prev.save.tokens + safeAmount,
      transactions: [tx, ...(prev.save.transactions || [])].slice(0, 40),
    };
    persistSaveData(nextSave);
    set({ save: nextSave });
    get().setTokenToast({ amount: safeAmount, zoneName: label });
  },

  getWorldSimulation: () => {
    const s = get().save.worldSim;
    return s ? normalizeWorldSimulationState(s) : createInitialWorldSimulationState();
  },

  tickWorldSimulation: (simHoursDelta, weather, restockBusinessId) => {
    const state = get();
    const sim = state.getWorldSimulation();
    const res = advanceWorldSimulation(sim, {
      hourOfDay: state.timeOfDay,
      weather,
      simHoursDelta,
      restockBusinessId,
    });
    const prevSaved = state.save;
    const dividend = res.dividendEarned;
    const txList =
      dividend > 0
        ? [
            {
              id: `tx-${Date.now()}-div`,
              label: `Daily Business Dividends (Day ${Math.floor(res.nextSim.worldDay)})`,
              amount: dividend,
              category: 'dividend' as const,
              timestamp: Date.now(),
            },
            ...(prevSaved.transactions || []),
          ].slice(0, 40)
        : prevSaved.transactions;

    const nextSave: PlayerSaveData = {
      ...prevSaved,
      tokens: prevSaved.tokens + dividend,
      transactions: txList,
      worldSim: res.nextSim,
    };
    persistSaveData(nextSave);
    const toastMsg =
      res.completedProjectToast ||
      res.newEventToast ||
      (dividend > 0 ? `Dividends collected: +${dividend} CR` : null);
    set({ save: nextSave });
    if (toastMsg) {
      get().setBusinessToast(toastMsg);
    }
  },

  buyWholesaleFreight: (bizId) => {
    const state = get();
    const sim = state.getWorldSimulation();
    if (sim.activeFreight) return false;
    const biz = WORLD_BUSINESSES.find((b) => b.id === bizId);
    const simBiz = sim.businesses[bizId];
    const meta = BUSINESS_SCHEDULE_BY_ID[bizId];
    if (!biz || !simBiz || !meta || !simBiz.isOpenNow) return false;

    const units = 5;
    const unitCost = Math.max(8, Math.round(meta.baseUnitCost * simBiz.priceMultiplier));
    const totalCost = unitCost * units;
    if (state.save.tokens < totalCost) return false;

    const nextBusinesses = {
      ...sim.businesses,
      [bizId]: {
        ...simBiz,
        cashReserve: simBiz.cashReserve + totalCost,
        revenueToday: simBiz.revenueToday + totalCost,
      },
    };
    const prevNpc = sim.npcs[bizId];
    const nextNpcs = {
      ...sim.npcs,
      [bizId]: {
        ...prevNpc,
        trust: Math.min(100, (prevNpc?.trust ?? 0) + 4),
        lastMemory: `Sold ${units}x ${meta.wholesaleGood} wholesale crates to you.`,
      },
    };
    const nextSim: WorldSimulationState = {
      ...sim,
      businesses: nextBusinesses,
      npcs: nextNpcs,
      activeFreight: {
        goodId: bizId,
        goodName: meta.wholesaleGood,
        fromBusinessId: bizId,
        fromBusinessName: biz.name,
        paidPerUnit: unitCost,
        units,
      },
    };
    const tx = {
      id: `tx-${Date.now()}-buy`,
      label: `Wholesale: ${units}x ${meta.wholesaleGood}`,
      amount: -totalCost,
      category: 'trade' as const,
      timestamp: Date.now(),
    };
    const nextSave: PlayerSaveData = {
      ...state.save,
      tokens: state.save.tokens - totalCost,
      transactions: [tx, ...(state.save.transactions || [])].slice(0, 40),
      worldSim: nextSim,
    };
    persistSaveData(nextSave);
    set({ save: nextSave });
    get().setBusinessToast(`Loaded ${units}x ${meta.wholesaleGood} (${unitCost} CR/u)`);
    return true;
  },

  sellWholesaleFreight: (bizId) => {
    const state = get();
    const sim = state.getWorldSimulation();
    const cargo = sim.activeFreight;
    if (!cargo || cargo.fromBusinessId === bizId) return false;
    const biz = WORLD_BUSINESSES.find((b) => b.id === bizId);
    const simBiz = sim.businesses[bizId];
    if (!biz || !simBiz || !simBiz.isOpenNow) return false;

    const scarcityMult = simBiz.inventory < 35 ? 1.52 : simBiz.inventory < 65 ? 1.25 : 1.05;
    const zoneBonus = 1 + Math.max(-0.1, (sim.zoneReputation[biz.zoneId] ?? 0) * 0.002);
    const unitSale = Math.round(cargo.paidPerUnit * scarcityMult * simBiz.priceMultiplier * zoneBonus);
    const payout = Math.max(20, unitSale * cargo.units);

    const nextBusinesses = {
      ...sim.businesses,
      [bizId]: {
        ...simBiz,
        inventory: Math.min(100, simBiz.inventory + 26),
        cashReserve: Math.max(200, simBiz.cashReserve - Math.round(payout * 0.3)),
      },
    };
    const prevNpc = sim.npcs[bizId];
    const nextNpcs = {
      ...sim.npcs,
      [bizId]: {
        ...prevNpc,
        trust: Math.min(100, (prevNpc?.trust ?? 0) + 10),
        mood: 'inspired' as const,
        lastMemory: `Received vital ${cargo.goodName} shipment from you.`,
      },
    };
    const nextZoneRep = {
      ...sim.zoneReputation,
      [biz.zoneId]: Math.min(100, (sim.zoneReputation[biz.zoneId] ?? 0) + 6),
    };
    const nextSim: WorldSimulationState = {
      ...sim,
      zoneReputation: nextZoneRep,
      businesses: nextBusinesses,
      npcs: nextNpcs,
      activeFreight: null,
      worldHistory: [
        `Day ${Math.floor(sim.worldDay)}: You supplied ${cargo.goodName} to ${biz.name} (+${payout} CR).`,
        ...sim.worldHistory,
      ].slice(0, 16),
    };
    const tx = {
      id: `tx-${Date.now()}-sell`,
      label: `Trade Delivery: ${biz.name}`,
      amount: payout,
      category: 'trade' as const,
      timestamp: Date.now(),
    };
    const nextSave: PlayerSaveData = {
      ...state.save,
      tokens: state.save.tokens + payout,
      transactions: [tx, ...(state.save.transactions || [])].slice(0, 40),
      worldSim: nextSim,
    };
    persistSaveData(nextSave);
    set({ save: nextSave });
    get().setTokenToast({ amount: payout, zoneName: `Freight Sold: ${biz.name}` });
    return true;
  },

  investInBusiness: (bizId) => {
    const state = get();
    const sim = state.getWorldSimulation();
    const simBiz = sim.businesses[bizId];
    const biz = WORLD_BUSINESSES.find((b) => b.id === bizId);
    if (!simBiz || !biz || simBiz.playerInvestedShares >= 3) return false;
    const cost = 350 + simBiz.playerInvestedShares * 200;
    if (state.save.tokens < cost) return false;

    const nextShares = simBiz.playerInvestedShares + 1;
    const prevNpc = sim.npcs[bizId];
    const nextSim: WorldSimulationState = {
      ...sim,
      businesses: {
        ...sim.businesses,
        [bizId]: {
          ...simBiz,
          playerInvestedShares: nextShares,
          cashReserve: simBiz.cashReserve + Math.round(cost * 0.5),
          inventory: Math.min(100, simBiz.inventory + 15),
        },
      },
      npcs: {
        ...sim.npcs,
        [bizId]: {
          ...prevNpc,
          trust: Math.min(100, (prevNpc?.trust ?? 0) + 14),
          mood: 'inspired',
          lastMemory: `Appreciates your equity partnership (Tier ${nextShares}/3).`,
        },
      },
      zoneProsperity: {
        ...sim.zoneProsperity,
        [biz.zoneId]: Math.min(100, (sim.zoneProsperity[biz.zoneId] ?? 65) + 4),
      },
    };
    const tx = {
      id: `tx-${Date.now()}-inv`,
      label: `Invested in ${biz.name} (${nextShares}/3)`,
      amount: -cost,
      category: 'trade' as const,
      timestamp: Date.now(),
    };
    const nextSave: PlayerSaveData = {
      ...state.save,
      tokens: state.save.tokens - cost,
      transactions: [tx, ...(state.save.transactions || [])].slice(0, 40),
      worldSim: nextSim,
    };
    persistSaveData(nextSave);
    set({ save: nextSave });
    get().setBusinessToast(`Partnered with ${biz.name} (Share ${nextShares}/3)`);
    return true;
  },

  fundConstructionProject: (projectId) => {
    const state = get();
    const sim = state.getWorldSimulation();
    const proj = sim.constructionProjects.find((p) => p.id === projectId);
    if (!proj || proj.progress >= 100) return false;
    const cost = 220;
    if (state.save.tokens < cost) return false;

    const nextProgress = Math.min(100, Number((proj.progress + 22).toFixed(1)));
    const nextStage = getStageFromProgress(nextProgress);
    const upgraded = nextStage > proj.stage;

    const nextSim: WorldSimulationState = {
      ...sim,
      constructionProjects: sim.constructionProjects.map((p) =>
        p.id === projectId ? { ...p, progress: nextProgress, stage: nextStage } : p,
      ),
      zoneReputation: {
        ...sim.zoneReputation,
        [proj.zoneId]: Math.min(100, (sim.zoneReputation[proj.zoneId] ?? 0) + 8),
      },
      zoneProsperity: {
        ...sim.zoneProsperity,
        [proj.zoneId]: Math.min(100, (sim.zoneProsperity[proj.zoneId] ?? 65) + 5),
      },
      worldHistory: upgraded
        ? [`Day ${Math.floor(sim.worldDay)}: Your grant advanced ${proj.name} to Stage ${nextStage + 1}/4!`, ...sim.worldHistory].slice(0, 16)
        : sim.worldHistory,
    };
    const tx = {
      id: `tx-${Date.now()}-build`,
      label: `Civic Grant: ${proj.name}`,
      amount: -cost,
      category: 'service' as const,
      timestamp: Date.now(),
    };
    const nextSave: PlayerSaveData = {
      ...state.save,
      tokens: state.save.tokens - cost,
      transactions: [tx, ...(state.save.transactions || [])].slice(0, 40),
      worldSim: nextSim,
    };
    persistSaveData(nextSave);
    set({ save: nextSave });
    get().setBusinessToast(
      upgraded
        ? `${proj.name} reached Stage ${nextStage + 1}/4!`
        : `Funded ${proj.name} (${Math.round(nextProgress)}%)`,
    );
    return true;
  },

  recordWorldConsequence: ({ kind, zoneId, businessId, summary, repDelta, trustDelta }) => {
    const state = get();
    const sim = state.getWorldSimulation();
    const prevRep = sim.zoneReputation[zoneId] ?? 0;
    const nextRep = Math.max(-100, Math.min(100, prevRep + repDelta));
    const nextNpcs = { ...sim.npcs };

    const targetBizIds = businessId
      ? [businessId]
      : WORLD_BUSINESSES.filter((b) => b.zoneId === zoneId).slice(0, 2).map((b) => b.id);

    for (const bid of targetBizIds) {
      const npc = nextNpcs[bid];
      if (!npc) continue;
      const dTrust = trustDelta ?? (kind === 'negative' ? -10 : 8);
      nextNpcs[bid] = {
        ...npc,
        trust: Math.max(-100, Math.min(100, npc.trust + dTrust)),
        mood: kind === 'negative' ? 'stressed' : 'inspired',
        lastMemory: summary,
      };
    }

    const nextSim: WorldSimulationState = {
      ...sim,
      zoneReputation: {
        ...sim.zoneReputation,
        [zoneId]: nextRep,
      },
      npcs: nextNpcs,
      worldHistory: [`Day ${Math.floor(sim.worldDay)}: ${summary}`, ...sim.worldHistory].slice(0, 16),
    };
    const nextSave: PlayerSaveData = {
      ...state.save,
      worldSim: nextSim,
    };
    persistSaveData(nextSave);
    set({ save: nextSave });
  },

  setAuthState: (authUser, ready) =>
    set((state) => ({
      authUser,
      authReady: ready ?? state.authReady,
      cloudStatus: authUser ? state.cloudStatus : 'guest',
    })),

  setCloudStatus: (cloudStatus) => set({ cloudStatus }),
  setCloudError: (cloudError) => set({ cloudError }),

  replaceSaveFromCloud: (save, settings) => {
    persistSaveData(save);
    set((state) => {
      const nextSens =
        typeof settings?.steeringSensitivity === 'number'
          ? Math.round(Math.min(1.5, Math.max(0.3, settings.steeringSensitivity)) * 100) / 100
          : state.steeringSensitivity;
      const nextSettings: PlayerSettings = {
        steeringSensitivity: nextSens,
        cameraMode: settings?.cameraMode || state.cameraMode,
        transmission: settings?.transmission || state.transmission,
        graphicsQuality: settings?.graphicsQuality || state.graphicsQuality,
        autoGraphics:
          typeof settings?.autoGraphics === 'boolean'
            ? settings.autoGraphics
            : state.autoGraphics,
        muted: typeof settings?.muted === 'boolean' ? settings.muted : state.muted,
        audioVolume:
          typeof settings?.audioVolume === 'number'
            ? Math.round(Math.min(1, Math.max(0, settings.audioVolume)) * 100) / 100
            : state.audioVolume,
        showTouchControls:
          typeof settings?.showTouchControls === 'boolean'
            ? settings.showTouchControls
            : state.showTouchControls,
        mobileControlScale:
          typeof settings?.mobileControlScale === 'number'
            ? Math.round(Math.min(1.35, Math.max(0.75, settings.mobileControlScale)) * 100) / 100
            : state.mobileControlScale,
        joystickSensitivity:
          typeof settings?.joystickSensitivity === 'number'
            ? Math.round(Math.min(1.8, Math.max(0.5, settings.joystickSensitivity)) * 100) / 100
            : state.joystickSensitivity,
        cameraSensitivity:
          typeof settings?.cameraSensitivity === 'number'
            ? Math.round(Math.min(2.0, Math.max(0.4, settings.cameraSensitivity)) * 100) / 100
            : state.cameraSensitivity,
        touchSteeringAssist:
          typeof settings?.touchSteeringAssist === 'boolean'
            ? settings.touchSteeringAssist
            : state.touchSteeringAssist,
        tiltSteeringEnabled: state.tiltSteeringEnabled,
        tiltSensitivity: state.tiltSensitivity,
        tiltInvert: state.tiltInvert,
        wardrobeSuitId:
          typeof settings?.wardrobeSuitId === 'string'
            ? settings.wardrobeSuitId
            : state.wardrobeSuitId,
      };
      persistPlayerSettings(nextSettings);
      return {
        save,
        ...nextSettings,
        cloudStatus: 'synced',
      };
    });
  },

  setLeaderboard: (leaderboard) => set({ leaderboard }),
  setLeaderboardLoading: (leaderboardLoading) => set({ leaderboardLoading }),
  setMultiplayerState: (patch) => set((state) => ({ ...state, ...patch })),

  selectRacer: (racerId) =>
    set((state) => {
      const nextSave: PlayerSaveData = { ...state.save, selectedRacerId: racerId };
      persistSaveData(nextSave);
      return { save: nextSave };
    }),

  selectCar: (carId) =>
    set((state) => {
      if (!state.save.ownedCarIds.includes(carId)) return state;
      const nextSave: PlayerSaveData = { ...state.save, selectedCarId: carId };
      persistSaveData(nextSave);
      return { save: nextSave };
    }),

  buyCar: (carId) => {
    const state = get();
    const car = PHASE2_CARS.find((c) => c.id === carId);
    if (!car) return false;
    if (state.save.ownedCarIds.includes(carId)) {
      state.selectCar(carId);
      return true;
    }
    if (state.save.tokens < car.priceTokens) return false;

    const tx = {
      id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label: `Bought ${car.brand} ${car.name}`,
      amount: -car.priceTokens,
      timestamp: Date.now(),
    };
    const nextSave: PlayerSaveData = {
      ...state.save,
      tokens: state.save.tokens - car.priceTokens,
      ownedCarIds: [...state.save.ownedCarIds, carId],
      selectedCarId: carId,
      carStates: {
        ...state.save.carStates,
        [carId]: createDefaultCarState(car),
      },
      transactions: [tx, ...(state.save.transactions || [])].slice(0, 40),
    };
    persistSaveData(nextSave);
    set({ save: nextSave });
    return true;
  },

  buyUpgrade: (category) => {
    const state = get();
    const carId = state.save.selectedCarId;
    const carState = getCarSavedState(state.save, carId);
    const currentLvl = carState.upgrades[category];
    if (currentLvl >= 5) return false;

    const meta = UPGRADE_METADATA.find((u) => u.key === category);
    if (!meta) return false;
    const cost = meta.costs[currentLvl];
    if (state.save.tokens < cost) return false;

    const tx = {
      id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label: `Upgrade ${meta.label} Lv.${currentLvl + 1}`,
      amount: -cost,
      timestamp: Date.now(),
    };
    const nextSave: PlayerSaveData = {
      ...state.save,
      tokens: state.save.tokens - cost,
      carStates: {
        ...state.save.carStates,
        [carId]: {
          ...carState,
          upgrades: {
            ...carState.upgrades,
            [category]: currentLvl + 1,
          },
        },
      },
      transactions: [tx, ...(state.save.transactions || [])].slice(0, 40),
    };
    persistSaveData(nextSave);
    set({ save: nextSave });
    return true;
  },

  updateCustomisation: (patch) =>
    set((state) => {
      const carId = state.save.selectedCarId;
      const carState = getCarSavedState(state.save, carId);
      const nextSave: PlayerSaveData = {
        ...state.save,
        carStates: {
          ...state.save.carStates,
          [carId]: {
            ...carState,
            customisation: {
              ...carState.customisation,
              ...patch,
            },
          },
        },
      };
      persistSaveData(nextSave);
      return { save: nextSave };
    }),

  collectWorldToken: (tokenId, amount, zoneName) => {
    const prev = get();
    if (prev.save.collectedTokenIds.includes(tokenId)) return;
    const m = normalizeMissions(prev.save.missions);
    const tx = {
      id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label: `Token: ${zoneName}`,
      amount,
      category: 'token' as const,
      timestamp: Date.now(),
    };
    const nextSave: PlayerSaveData = {
      ...prev.save,
      tokens: prev.save.tokens + amount,
      collectedTokenIds: [...prev.save.collectedTokenIds, tokenId],
      missions: {
        ...m,
        tokensFoundToday: m.tokensFoundToday + 1,
      },
      transactions: [tx, ...(prev.save.transactions || [])].slice(0, 40),
    };
    persistSaveData(nextSave);
    set({ save: nextSave });
    get().setTokenToast({ amount, zoneName });
    const accountId = getEconomyAccountId(prev.authUser?.uid);
    void verifyWorldTokenWithServer(accountId, tokenId).then(() => {
      set({ pendingSyncCount: loadPendingOfflineRewards().length });
    });
    set({ pendingSyncCount: loadPendingOfflineRewards().length });
  },

  buyFurniture: (furnitureId, houseId) => {
    const state = get();
    const item = FURNITURE_CATALOG.find((f) => f.id === furnitureId);
    if (!item) return false;
    if (state.save.ownedFurnitureIds.includes(furnitureId)) {
      state.toggleFurnitureInHouse(furnitureId, houseId);
      return true;
    }
    if (state.save.tokens < item.priceTokens) return false;

    const currentPlaced = state.save.placedFurnitureByHouse[houseId] || [];
    const tx = {
      id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label: `Decor: ${item.name}`,
      amount: -item.priceTokens,
      category: 'store' as const,
      timestamp: Date.now(),
    };
    const nextSave: PlayerSaveData = {
      ...state.save,
      tokens: state.save.tokens - item.priceTokens,
      ownedFurnitureIds: [...state.save.ownedFurnitureIds, furnitureId],
      placedFurnitureByHouse: {
        ...state.save.placedFurnitureByHouse,
        [houseId]: currentPlaced.includes(furnitureId)
          ? currentPlaced
          : [...currentPlaced, furnitureId],
      },
      transactions: [tx, ...(state.save.transactions || [])].slice(0, 40),
    };
    persistSaveData(nextSave);
    set({ save: nextSave });
    return true;
  },

  toggleFurnitureInHouse: (furnitureId, houseId) =>
    set((state) => {
      if (!state.save.ownedFurnitureIds.includes(furnitureId)) return state;
      const current = state.save.placedFurnitureByHouse[houseId] || [];
      const exists = current.includes(furnitureId);
      const nextPlaced = exists
        ? current.filter((id) => id !== furnitureId)
        : [...current, furnitureId];
      const nextSave: PlayerSaveData = {
        ...state.save,
        placedFurnitureByHouse: {
          ...state.save.placedFurnitureByHouse,
          [houseId]: nextPlaced,
        },
      };
      persistSaveData(nextSave);
      return { save: nextSave };
    }),

  awardRaceFinish: ({ position, bestLapMs, driftDistanceM }) => {
    const state = get();
    const racer =
      PHASE2_RACERS.find((r) => r.id === state.save.selectedRacerId) || PHASE2_RACERS[0];
    const effectiveMode: RaceMode =
      state.playMode === 'multiplayer' ? 'quick' : state.raceMode;

    let careerFirstClearBonus = 0;
    let nextCareerMask = state.save.stats.careerMask ?? 0;
    if (effectiveMode === 'career' && position === 1) {
      const evt = REGIONAL_CAREER_EVENTS.find((e) => e.id === state.selectedEventId);
      if (evt && !isCareerEventCleared(nextCareerMask, evt.bitIndex)) {
        careerFirstClearBonus = evt.firstClearBonus;
        nextCareerMask = (nextCareerMask | (1 << evt.bitIndex)) & 63;
      }
    }

    const reward = computeRaceReward({
      position,
      laps: state.totalLaps,
      difficulty: state.difficulty,
      driftDistanceM,
      racer,
      raceMode: effectiveMode,
      careerFirstClearBonus,
    });

    const prevBest = state.save.stats.bestLapMs;
    const nextBest =
      bestLapMs !== null && (prevBest === null || bestLapMs < prevBest)
        ? bestLapMs
        : prevBest;

    const isTimeTrial = effectiveMode === 'time_trial';
    const m = normalizeMissions(state.save.missions);
    const nextMissions = {
      ...m,
      racesToday: m.racesToday + 1,
      winsToday: m.winsToday + (!isTimeTrial && position === 1 ? 1 : 0),
      driftTodayM: m.driftTodayM + Math.round(driftDistanceM),
      sub90LapToday: m.sub90LapToday || (bestLapMs !== null && bestLapMs <= 90000),
    };

    const raceTx = {
      id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label: `Race P${position} (${effectiveMode})`,
      amount: reward.totalEarned,
      category: 'race' as const,
      timestamp: Date.now(),
    };
    const nextSave: PlayerSaveData = {
      ...state.save,
      tokens: state.save.tokens + reward.totalEarned,
      stats: {
        racesCompleted: state.save.stats.racesCompleted + 1,
        wins: state.save.stats.wins + (!isTimeTrial && position === 1 ? 1 : 0),
        podiums: state.save.stats.podiums + (!isTimeTrial && position <= 3 ? 1 : 0),
        bestLapMs: nextBest,
        totalDriftM: state.save.stats.totalDriftM + Math.round(driftDistanceM),
        careerMask: nextCareerMask,
      },
      missions: nextMissions,
      transactions: [raceTx, ...(state.save.transactions || [])].slice(0, 40),
    };
    persistSaveData(nextSave);
    set({ save: nextSave, lastReward: reward });

    const accountId = getEconomyAccountId(state.authUser?.uid);
    void verifyRaceRewardWithServer(accountId, {
      position,
      laps: state.totalLaps,
      difficulty: state.difficulty,
      driftDistanceM: Math.round(driftDistanceM),
      bestLapMs,
      racerId: racer.id,
      raceMode: effectiveMode,
      careerFirstClearBonus,
    }).then((res) => {
      const updatedPending = loadPendingOfflineRewards().length;
      if (res.synced && typeof res.serverBalance === 'number') {
        const cur = get().save;
        const syncedSave = { ...cur, tokens: Math.max(cur.tokens, res.serverBalance) };
        persistSaveData(syncedSave);
        set({ save: syncedSave, pendingSyncCount: updatedPending });
      } else {
        set({ pendingSyncCount: updatedPending });
      }
    });
    set({ pendingSyncCount: loadPendingOfflineRewards().length });
  },

  claimDailyMission: async (missionId) => {
    const state = get();
    const def = DAILY_MISSIONS.find((d) => d.id === missionId);
    if (!def) return false;
    const m = normalizeMissions(state.save.missions);
    if (m.claimedIds.includes(missionId)) return false;

    const progress =
      def.metric === 'races'
        ? m.racesToday
        : def.metric === 'wins'
          ? m.winsToday
          : def.metric === 'drift'
            ? m.driftTodayM
            : def.metric === 'tokens_found'
              ? m.tokensFoundToday
              : m.sub90LapToday
                ? 1
                : 0;
    if (progress < def.target) return false;

    const accountId = getEconomyAccountId(state.authUser?.uid);
    const res = await verifyMissionRewardWithServer(accountId, missionId, m.dayKey);
    if (!res.ok) return false;

    const latest = get();
    const latestM = normalizeMissions(latest.save.missions);
    if (latestM.claimedIds.includes(missionId)) return false;

    const nextTokens =
      typeof res.balance === 'number'
        ? Math.max(latest.save.tokens + def.rewardTokens, res.balance)
        : latest.save.tokens + def.rewardTokens;

    const nextSave: PlayerSaveData = {
      ...latest.save,
      tokens: nextTokens,
      missions: {
        ...latestM,
        claimedIds: [...latestM.claimedIds, missionId],
      },
    };
    persistSaveData(nextSave);
    set({
      save: nextSave,
      pendingSyncCount: loadPendingOfflineRewards().length,
    });
    return true;
  },

  creditVerifiedPurchase: (receipt, serverBalance) => {
    const state = get();
    if (state.receipts.some((r) => r.orderId === receipt.orderId)) return;
    const nextReceipts = [receipt, ...state.receipts].slice(0, 25);
    persistPurchaseReceipts(nextReceipts);

    const nextTokens =
      typeof serverBalance === 'number'
        ? Math.max(state.save.tokens, serverBalance)
        : state.save.tokens + receipt.tokensCredited;

    const nextSave: PlayerSaveData = {
      ...state.save,
      tokens: nextTokens,
    };
    persistSaveData(nextSave);
    set({ save: nextSave, receipts: nextReceipts });
  },

  applyServerBalance: (serverBalance) => {
    if (!Number.isFinite(serverBalance) || serverBalance < 0) return;
    const state = get();
    if (serverBalance > state.save.tokens) {
      const nextSave = { ...state.save, tokens: Math.floor(serverBalance) };
      persistSaveData(nextSave);
      set({ save: nextSave });
    }
  },

  refreshPendingSyncCount: () =>
    set({ pendingSyncCount: loadPendingOfflineRewards().length }),

  clearLastReward: () => set({ lastReward: null }),

  resetSaveData: () => {
    const fresh = createInitialSaveData();
    persistSaveData(fresh);
    set({ save: fresh, lastReward: null });
  },
}));
