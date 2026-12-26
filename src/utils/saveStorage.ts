import { PHASE2_CARS, PHASE2_RACERS } from '../data/phase2Content';
import { getUtcDayKey } from '../data/phase5StoreContent';
import {
  applyOfflineElapsedTime,
  createInitialWorldSimulationState,
  normalizeWorldSimulationState,
} from '../game/simulation/WorldSimulationEngine';
import { recommendInitialGraphicsQuality } from '../game/performance/MobilePerformanceManager';
import {
  CarSavedState,
  CarSpec,
  CarUpgrades,
  DifficultyLevel,
  EffectiveCarSpec,
  MissionProgressState,
  PendingOfflineReward,
  PlayerSaveData,
  PlayerSettings,
  PurchaseReceipt,
  RaceMode,
  RacerCharacter,
  RewardBreakdown,
} from '../types/game';

const STORAGE_KEY = 'redline_valley_save_v2';
const SETTINGS_KEY = 'redline_valley_settings_v1';
const PENDING_REWARDS_KEY = 'redline_valley_pending_rewards_v1';
const RECEIPTS_KEY = 'redline_valley_receipts_v1';
const GUEST_DEVICE_ID_KEY = 'redline_valley_device_id_v1';

const TOUCH_OVERRIDE_KEY = 'redline_valley_touch_override_v1';

export function detectMobileEnvironment(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  const hasTouch = 'ontouchstart' in window || (navigator.maxTouchPoints ?? 0) > 0;
  return coarse || hasTouch || window.innerWidth < 768;
}

export const DEFAULT_PLAYER_SETTINGS: PlayerSettings = {
  steeringSensitivity: 0.65,
  cameraMode: 'chase',
  transmission: 'auto',
  graphicsQuality: 'high',
  autoGraphics: true,
  muted: false,
  audioVolume: 0.85,
  showTouchControls: detectMobileEnvironment(),
  mobileControlScale: 1.0,
  joystickSensitivity: 1.0,
  cameraSensitivity: 1.0,
  touchSteeringAssist: detectMobileEnvironment(),
  tiltSteeringEnabled: false,
  tiltSensitivity: 1.0,
  tiltInvert: false,
  wardrobeSuitId: 'team-default',
};

export function hasManualTouchOverride(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(TOUCH_OVERRIDE_KEY) === '1';
  } catch {
    return false;
  }
}

export function markManualTouchOverride() {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TOUCH_OVERRIDE_KEY, '1');
  } catch {
    // Ignore storage errors
  }
}

export function loadPlayerSettings(): PlayerSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_PLAYER_SETTINGS };
  const isMobileEnv = detectMobileEnvironment();
  const recommendedQuality = recommendInitialGraphicsQuality(false);
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) {
      return {
        ...DEFAULT_PLAYER_SETTINGS,
        graphicsQuality: recommendedQuality,
        showTouchControls: isMobileEnv,
        touchSteeringAssist: isMobileEnv,
      };
    }
    const parsed = JSON.parse(raw) as Partial<PlayerSettings>;
    const sens =
      typeof parsed.steeringSensitivity === 'number'
        ? Math.min(1.5, Math.max(0.3, parsed.steeringSensitivity))
        : DEFAULT_PLAYER_SETTINGS.steeringSensitivity;
    const ctrlScale =
      typeof parsed.mobileControlScale === 'number'
        ? Math.min(1.35, Math.max(0.75, parsed.mobileControlScale))
        : DEFAULT_PLAYER_SETTINGS.mobileControlScale!;
    const joySens =
      typeof parsed.joystickSensitivity === 'number'
        ? Math.min(1.8, Math.max(0.5, parsed.joystickSensitivity))
        : DEFAULT_PLAYER_SETTINGS.joystickSensitivity!;
    const camSens =
      typeof parsed.cameraSensitivity === 'number'
        ? Math.min(2.0, Math.max(0.4, parsed.cameraSensitivity))
        : DEFAULT_PLAYER_SETTINGS.cameraSensitivity!;
    const tiltSens =
      typeof parsed.tiltSensitivity === 'number'
        ? Math.min(1.8, Math.max(0.6, parsed.tiltSensitivity))
        : DEFAULT_PLAYER_SETTINGS.tiltSensitivity!;
    const autoTouch = hasManualTouchOverride()
      ? Boolean(parsed.showTouchControls)
      : isMobileEnv;
    return {
      ...DEFAULT_PLAYER_SETTINGS,
      ...parsed,
      graphicsQuality: parsed.graphicsQuality || recommendedQuality,
      autoGraphics: typeof parsed.autoGraphics === 'boolean' ? parsed.autoGraphics : true,
      showTouchControls: autoTouch,
      steeringSensitivity: Math.round(sens * 100) / 100,
      mobileControlScale: Math.round(ctrlScale * 100) / 100,
      joystickSensitivity: Math.round(joySens * 100) / 100,
      cameraSensitivity: Math.round(camSens * 100) / 100,
      touchSteeringAssist:
        typeof parsed.touchSteeringAssist === 'boolean'
          ? parsed.touchSteeringAssist
          : isMobileEnv,
      tiltSteeringEnabled:
        typeof parsed.tiltSteeringEnabled === 'boolean'
          ? parsed.tiltSteeringEnabled
          : false,
      tiltSensitivity: Math.round(tiltSens * 100) / 100,
      tiltInvert: Boolean(parsed.tiltInvert),
    };
  } catch {
    return {
      ...DEFAULT_PLAYER_SETTINGS,
      graphicsQuality: recommendedQuality,
      showTouchControls: isMobileEnv,
      touchSteeringAssist: isMobileEnv,
    };
  }
}

export function persistPlayerSettings(settings: PlayerSettings) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function createDefaultCarState(car: CarSpec): CarSavedState {
  return {
    upgrades: {
      engine: 1,
      turbo: 1,
      tyres: 1,
      brakes: 1,
      suspension: 1,
      nitro: 1,
    },
    customisation: {
      primaryColor: car.primaryColor,
      accentColor: car.accentColor,
      caliperColor: car.caliperColor,
      rimStyle: car.defaultRim,
      rimColor: '#CBD5E1',
      decal: 'none',
      spoiler: car.defaultSpoiler,
      plateText: 'RV-01',
    },
  };
}

export function createDefaultMissions(dayKey = getUtcDayKey()): MissionProgressState {
  return {
    dayKey,
    racesToday: 0,
    winsToday: 0,
    driftTodayM: 0,
    tokensFoundToday: 0,
    sub90LapToday: false,
    claimedIds: [],
  };
}

export function normalizeMissions(raw?: Partial<MissionProgressState> | null): MissionProgressState {
  const today = getUtcDayKey();
  if (!raw || raw.dayKey !== today) {
    return createDefaultMissions(today);
  }
  return {
    dayKey: today,
    racesToday: Math.max(0, Math.floor(Number(raw.racesToday || 0))),
    winsToday: Math.max(0, Math.floor(Number(raw.winsToday || 0))),
    driftTodayM: Math.max(0, Math.floor(Number(raw.driftTodayM || 0))),
    tokensFoundToday: Math.max(0, Math.floor(Number(raw.tokensFoundToday || 0))),
    sub90LapToday: Boolean(raw.sub90LapToday),
    claimedIds: Array.isArray(raw.claimedIds)
      ? raw.claimedIds.filter((id): id is string => typeof id === 'string').slice(0, 10)
      : [],
  };
}

export function createInitialSaveData(): PlayerSaveData {
  const starterCar = PHASE2_CARS[0];
  return {
    version: 4,
    tokens: 600,
    selectedRacerId: PHASE2_RACERS[0].id,
    selectedCarId: starterCar.id,
    ownedCarIds: [starterCar.id],
    carStates: {
      [starterCar.id]: createDefaultCarState(starterCar),
    },
    stats: {
      racesCompleted: 0,
      wins: 0,
      podiums: 0,
      bestLapMs: null,
      totalDriftM: 0,
      careerMask: 0,
    },
    collectedTokenIds: [],
    ownedFurnitureIds: ['furn-rug'],
    placedFurnitureByHouse: {
      'house-kaelen': ['furn-rug'],
    },
    missions: createDefaultMissions(),
    storyMissionIndex: 0,
    completedStoryIds: [],
    transactions: [],
    worldSim: createInitialWorldSimulationState(),
  };
}

export function loadSaveData(): PlayerSaveData {
  const fallback = createInitialSaveData();
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PlayerSaveData>;
    if (!parsed || typeof parsed !== 'object') return fallback;

    const validCarIds = new Set(PHASE2_CARS.map((c) => c.id));
    const owned = Array.isArray(parsed.ownedCarIds)
      ? parsed.ownedCarIds.filter((id) => validCarIds.has(id))
      : fallback.ownedCarIds;
    if (owned.length === 0) owned.push(PHASE2_CARS[0].id);

    const selectedCarId =
      parsed.selectedCarId && owned.includes(parsed.selectedCarId)
        ? parsed.selectedCarId
        : owned[0];

    const validRacerIds = new Set(PHASE2_RACERS.map((r) => r.id));
    const selectedRacerId =
      parsed.selectedRacerId && validRacerIds.has(parsed.selectedRacerId)
        ? parsed.selectedRacerId
        : fallback.selectedRacerId;

    const carStates: Record<string, CarSavedState> = {};
    for (const carId of owned) {
      const baseCar = PHASE2_CARS.find((c) => c.id === carId)!;
      const def = createDefaultCarState(baseCar);
      const saved = parsed.carStates?.[carId];
      carStates[carId] = {
        upgrades: {
          ...def.upgrades,
          ...(saved?.upgrades || {}),
        },
        customisation: {
          ...def.customisation,
          ...(saved?.customisation || {}),
        },
      };
    }

    return {
      version: 4,
      tokens: typeof parsed.tokens === 'number' && parsed.tokens >= 0 ? Math.floor(parsed.tokens) : fallback.tokens,
      selectedRacerId,
      selectedCarId,
      ownedCarIds: owned,
      carStates,
      stats: {
        ...fallback.stats,
        ...(parsed.stats || {}),
      },
      collectedTokenIds: Array.isArray(parsed.collectedTokenIds)
        ? parsed.collectedTokenIds
        : fallback.collectedTokenIds,
      ownedFurnitureIds: Array.isArray(parsed.ownedFurnitureIds)
        ? parsed.ownedFurnitureIds
        : fallback.ownedFurnitureIds,
      placedFurnitureByHouse:
        parsed.placedFurnitureByHouse && typeof parsed.placedFurnitureByHouse === 'object'
          ? parsed.placedFurnitureByHouse
          : fallback.placedFurnitureByHouse,
      missions: normalizeMissions(parsed.missions),
      storyMissionIndex:
        typeof parsed.storyMissionIndex === 'number' && parsed.storyMissionIndex >= 0
          ? Math.floor(parsed.storyMissionIndex)
          : 0,
      completedStoryIds: Array.isArray(parsed.completedStoryIds)
        ? parsed.completedStoryIds.filter((id): id is string => typeof id === 'string')
        : [],
      transactions: Array.isArray(parsed.transactions)
        ? parsed.transactions.slice(0, 40)
        : [],
      worldSim: (() => {
        const normalized = normalizeWorldSimulationState(parsed.worldSim);
        const offline = applyOfflineElapsedTime(normalized);
        return offline.nextSim;
      })(),
    };
  } catch {
    return fallback;
  }
}

export function persistSaveData(data: PlayerSaveData) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

export function getCarSavedState(save: PlayerSaveData, carId: string): CarSavedState {
  const existing = save.carStates[carId];
  if (existing) return existing;
  const car = PHASE2_CARS.find((c) => c.id === carId) || PHASE2_CARS[0];
  return createDefaultCarState(car);
}

export function computeEffectiveCarSpec(
  car: CarSpec,
  upgrades: CarUpgrades,
  racer: RacerCharacter,
  savedState: CarSavedState,
): EffectiveCarSpec {
  const engLvl = upgrades.engine - 1;
  const trbLvl = upgrades.turbo - 1;
  const tyrLvl = upgrades.tyres - 1;
  const brkLvl = upgrades.brakes - 1;
  const susLvl = upgrades.suspension - 1;
  const nitLvl = upgrades.nitro - 1;

  const topSpeedKmh = Math.round(
    (car.topSpeedKmh + trbLvl * 8 + engLvl * 3) * (racer.perk.topSpeedMult ?? 1),
  );
  const enginePower = car.enginePower * (1 + engLvl * 0.055 + trbLvl * 0.025);
  const gripFactor = car.gripFactor * (1 + tyrLvl * 0.055 + susLvl * 0.02);
  const brakingPower = car.brakingPower * (1 + brkLvl * 0.07) * (racer.perk.brakingMult ?? 1);
  const offroadGrip = car.offroadGrip * (1 + tyrLvl * 0.03 + susLvl * 0.035) * (racer.perk.offroadGripMult ?? 1);
  const suspensionStiffness = car.suspensionStiffness * (1 + susLvl * 0.075);
  const nitroCapacity = Math.round((car.nitroCapacity + nitLvl * 14) * (racer.perk.nitroCapMult ?? 1));
  const driftNitroMult = (1 + nitLvl * 0.06) * (racer.perk.driftNitroMult ?? 1);

  const pi = Math.round(
    topSpeedKmh * 1.15 +
      enginePower * 180 +
      gripFactor * 165 +
      brakingPower * 65 +
      nitroCapacity * 0.45,
  );

  return {
    ...car,
    topSpeedKmh,
    enginePower,
    gripFactor,
    brakingPower,
    offroadGrip,
    suspensionStiffness,
    nitroCapacity,
    driftNitroMult,
    pi,
    customisation: savedState.customisation,
  };
}

export function mergeCloudAndLocalSave(
  localSave: PlayerSaveData,
  cloudSave: Partial<PlayerSaveData> | null,
): PlayerSaveData {
  if (!cloudSave) return localSave;
  const validCarIds = new Set(PHASE2_CARS.map((c) => c.id));
  const cloudOwned = Array.isArray(cloudSave.ownedCarIds)
    ? cloudSave.ownedCarIds.filter((id) => validCarIds.has(id))
    : [];
  const mergedOwned = Array.from(new Set([...localSave.ownedCarIds, ...cloudOwned]));
  if (mergedOwned.length === 0) mergedOwned.push(PHASE2_CARS[0].id);

  const mergedTokens = Math.max(
    localSave.tokens,
    typeof cloudSave.tokens === 'number' ? Math.floor(cloudSave.tokens) : 0,
  );

  const mergedCarStates: Record<string, CarSavedState> = { ...localSave.carStates };
  for (const carId of mergedOwned) {
    const base = PHASE2_CARS.find((c) => c.id === carId);
    if (!base) continue;
    const def = createDefaultCarState(base);
    const l = localSave.carStates[carId] || def;
    const c = cloudSave.carStates?.[carId];
    if (!c) {
      mergedCarStates[carId] = l;
    } else {
      mergedCarStates[carId] = {
        upgrades: {
          engine: Math.max(l.upgrades.engine, c.upgrades?.engine ?? 1),
          turbo: Math.max(l.upgrades.turbo, c.upgrades?.turbo ?? 1),
          tyres: Math.max(l.upgrades.tyres, c.upgrades?.tyres ?? 1),
          brakes: Math.max(l.upgrades.brakes, c.upgrades?.brakes ?? 1),
          suspension: Math.max(l.upgrades.suspension, c.upgrades?.suspension ?? 1),
          nitro: Math.max(l.upgrades.nitro, c.upgrades?.nitro ?? 1),
        },
        customisation: c.customisation || l.customisation,
      };
    }
  }

  const lBest = localSave.stats.bestLapMs;
  const cBest = cloudSave.stats?.bestLapMs ?? null;
  const bestLapMs =
    lBest !== null && cBest !== null
      ? Math.min(lBest, cBest)
      : lBest ?? cBest;

  const mergedTokensFound = Array.from(
    new Set([
      ...localSave.collectedTokenIds,
      ...(Array.isArray(cloudSave.collectedTokenIds) ? cloudSave.collectedTokenIds : []),
    ]),
  );

  const mergedFurniture = Array.from(
    new Set([
      ...localSave.ownedFurnitureIds,
      ...(Array.isArray(cloudSave.ownedFurnitureIds) ? cloudSave.ownedFurnitureIds : []),
    ]),
  );

  const placedByHouse: Record<string, string[]> = { ...localSave.placedFurnitureByHouse };
  if (cloudSave.placedFurnitureByHouse && typeof cloudSave.placedFurnitureByHouse === 'object') {
    for (const [hid, list] of Object.entries(cloudSave.placedFurnitureByHouse)) {
      if (Array.isArray(list)) {
        placedByHouse[hid] = Array.from(new Set([...(placedByHouse[hid] || []), ...list]));
      }
    }
  }

  const localM = normalizeMissions(localSave.missions);
  const cloudM = normalizeMissions(cloudSave.missions);

  return {
    version: 4,
    tokens: mergedTokens,
    selectedRacerId:
      cloudSave.selectedRacerId && PHASE2_RACERS.some((r) => r.id === cloudSave.selectedRacerId)
        ? cloudSave.selectedRacerId
        : localSave.selectedRacerId,
    selectedCarId:
      cloudSave.selectedCarId && mergedOwned.includes(cloudSave.selectedCarId)
        ? cloudSave.selectedCarId
        : localSave.selectedCarId,
    ownedCarIds: mergedOwned,
    carStates: mergedCarStates,
    stats: {
      racesCompleted: Math.max(localSave.stats.racesCompleted, cloudSave.stats?.racesCompleted ?? 0),
      wins: Math.max(localSave.stats.wins, cloudSave.stats?.wins ?? 0),
      podiums: Math.max(localSave.stats.podiums, cloudSave.stats?.podiums ?? 0),
      bestLapMs,
      totalDriftM: Math.max(localSave.stats.totalDriftM, cloudSave.stats?.totalDriftM ?? 0),
      careerMask: ((localSave.stats.careerMask ?? 0) | (cloudSave.stats?.careerMask ?? 0)) & 63,
    },
    collectedTokenIds: mergedTokensFound,
    ownedFurnitureIds: mergedFurniture,
    placedFurnitureByHouse: placedByHouse,
    missions: {
      dayKey: localM.dayKey,
      racesToday: Math.max(localM.racesToday, cloudM.racesToday),
      winsToday: Math.max(localM.winsToday, cloudM.winsToday),
      driftTodayM: Math.max(localM.driftTodayM, cloudM.driftTodayM),
      tokensFoundToday: Math.max(localM.tokensFoundToday, cloudM.tokensFoundToday),
      sub90LapToday: localM.sub90LapToday || cloudM.sub90LapToday,
      claimedIds: Array.from(new Set([...localM.claimedIds, ...cloudM.claimedIds])).slice(0, 10),
    },
    storyMissionIndex: Math.max(
      localSave.storyMissionIndex ?? 0,
      typeof cloudSave.storyMissionIndex === 'number' ? cloudSave.storyMissionIndex : 0,
    ),
    completedStoryIds: Array.from(
      new Set([
        ...(localSave.completedStoryIds ?? []),
        ...(Array.isArray(cloudSave.completedStoryIds) ? cloudSave.completedStoryIds : []),
      ]),
    ),
    transactions: (localSave.transactions ?? []).slice(0, 40),
    worldSim: normalizeWorldSimulationState(
      (localSave.worldSim?.lastTickAt ?? 0) >= (cloudSave.worldSim?.lastTickAt ?? 0)
        ? localSave.worldSim
        : cloudSave.worldSim,
    ),
  };
}

export function computeRaceReward(params: {
  position: number;
  laps: number;
  difficulty: DifficultyLevel;
  driftDistanceM: number;
  racer: RacerCharacter;
  raceMode?: RaceMode;
  careerFirstClearBonus?: number;
}): RewardBreakdown {
  const mode = params.raceMode ?? 'quick';
  if (mode === 'time_trial') {
    const baseTokens = params.laps === 1 ? 140 : params.laps === 5 ? 280 : 210;
    const driftBonus = Math.min(180, Math.floor(params.driftDistanceM / 20));
    const subtotal = Math.max(50, baseTokens + driftBonus);
    const perkMult = params.racer.perk.tokenPayoutMult ?? 1;
    const perkBonus = Math.round(subtotal * (perkMult - 1));
    return {
      position: 1,
      baseTokens,
      difficultyBonus: 0,
      driftBonus,
      perkBonus,
      raceMode: 'time_trial',
      totalEarned: subtotal + perkBonus,
    };
  }

  const posTable = [450, 340, 260, 200, 160, 130, 105, 85];
  const rawPos = posTable[Math.max(0, Math.min(posTable.length - 1, params.position - 1))] ?? 90;
  const lapMult = params.laps === 1 ? 0.6 : params.laps === 5 ? 1.5 : 1.0;
  const baseTokens = Math.round(rawPos * lapMult);

  const diffMult = params.difficulty === 'ace' ? 0.3 : params.difficulty === 'club' ? -0.15 : 0;
  const difficultyBonus = Math.round(baseTokens * diffMult);
  const driftBonus = Math.min(180, Math.floor(params.driftDistanceM / 20));

  const subtotal = Math.max(50, baseTokens + difficultyBonus + driftBonus);
  const perkMult = params.racer.perk.tokenPayoutMult ?? 1;
  const perkBonus = Math.round(subtotal * (perkMult - 1));
  const firstClear = Math.max(0, Math.min(600, Math.round(params.careerFirstClearBonus ?? 0)));

  return {
    position: params.position,
    baseTokens,
    difficultyBonus,
    driftBonus,
    perkBonus,
    careerFirstClearBonus: firstClear,
    raceMode: mode,
    totalEarned: subtotal + perkBonus + firstClear,
  };
}

export function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined') return 'guest-ssr';
  try {
    const existing = window.localStorage.getItem(GUEST_DEVICE_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) return existing;
    const generated = `guest_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
    window.localStorage.setItem(GUEST_DEVICE_ID_KEY, generated);
    return generated;
  } catch {
    return 'guest_fallback_001';
  }
}

export function loadPendingOfflineRewards(): PendingOfflineReward[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(PENDING_REWARDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function persistPendingOfflineRewards(items: PendingOfflineReward[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PENDING_REWARDS_KEY, JSON.stringify(items.slice(-40)));
  } catch {
    // Ignore storage errors
  }
}

export function loadPurchaseReceipts(): PurchaseReceipt[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECEIPTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function persistPurchaseReceipts(items: PurchaseReceipt[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(RECEIPTS_KEY, JSON.stringify(items.slice(-25)));
  } catch {
    // Ignore storage errors
  }
}

