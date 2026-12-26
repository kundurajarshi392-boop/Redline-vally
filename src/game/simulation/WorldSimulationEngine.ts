import { WORLD_BUSINESSES, WORLD_ZONES } from '../../data/phase3WorldContent';
import {
  BUSINESS_SCHEDULE_BY_ID,
  INITIAL_CONSTRUCTION_BLUEPRINTS,
  isCategoryAlwaysOpen,
} from '../../data/worldInfinityData';
import {
  BusinessSimState,
  BusinessStatus,
  CitizenMood,
  ConstructionProjectState,
  EmergentWorldEvent,
  NpcMindState,
  SeasonType,
  WeatherType,
  WorldSimulationState,
  WorldZoneId,
} from '../../types/game';

const SEASONS: SeasonType[] = ['spring', 'summer', 'autumn', 'winter'];

const BASE_ZONE_PROSPERITY: Record<WorldZoneId, number> = {
  'neon-city': 82,
  'coastal-highway': 78,
  village: 68,
  forest: 65,
  desert: 61,
  'mountain-pass': 66,
  'snow-peaks': 64,
};

const EMPTY_REP: Record<WorldZoneId, number> = {
  'neon-city': 0,
  'coastal-highway': 0,
  village: 0,
  forest: 0,
  desert: 0,
  'mountain-pass': 0,
  'snow-peaks': 0,
};

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function getSeasonForDay(worldDay: number): SeasonType {
  const dayIndex = Math.max(0, Math.floor(worldDay) - 1);
  return SEASONS[Math.floor(dayIndex / 4) % SEASONS.length];
}

export function computeBusinessOpen(openHour: number, closeHour: number, hourOfDay: number): boolean {
  if (openHour === 0 && closeHour >= 24) return true;
  const h = ((hourOfDay % 24) + 24) % 24;
  if (openHour < closeHour) {
    return h >= openHour && h < closeHour;
  }
  return h >= openHour || h < closeHour;
}

export function getStageFromProgress(progress: number): 0 | 1 | 2 | 3 {
  if (progress >= 100) return 3;
  if (progress >= 65) return 2;
  if (progress >= 30) return 1;
  return 0;
}

export function createInitialWorldSimulationState(nowMs = Date.now()): WorldSimulationState {
  const businesses: Record<string, BusinessSimState> = {};
  const npcs: Record<string, NpcMindState> = {};

  for (let i = 0; i < WORLD_BUSINESSES.length; i++) {
    const biz = WORLD_BUSINESSES[i];
    const meta = BUSINESS_SCHEDULE_BY_ID[biz.id];
    const alwaysOpen = isCategoryAlwaysOpen(biz.category);
    const openHour = meta?.openHour ?? (alwaysOpen ? 0 : 7);
    const closeHour = meta?.closeHour ?? (alwaysOpen ? 24 : 21);

    businesses[biz.id] = {
      id: biz.id,
      inventory: 68 + ((i * 11) % 24),
      demand: 0.95 + ((i * 7) % 5) * 0.06,
      priceMultiplier: 1.0,
      revenueToday: 120 + i * 25,
      cashReserve: 950 + i * 65,
      status: 'open',
      openHour,
      closeHour,
      isOpenNow: true,
      playerInvestedShares: 0,
    };

    npcs[biz.id] = {
      businessId: biz.id,
      name: biz.npcName,
      personality: meta?.personality ?? 'gregarious',
      mood: 'focused',
      trust: 12,
      wealth: 420 + i * 35,
      activity: 'working',
      lastMemory: 'Running regular valley operations.',
      relationNote: meta?.relationNote ?? `Collaborates with neighboring merchants in ${biz.localityName}.`,
    };
  }

  const initialProgresses = [36, 18, 12];
  const constructionProjects: ConstructionProjectState[] = INITIAL_CONSTRUCTION_BLUEPRINTS.map((bp, idx) => {
    const p = initialProgresses[idx] ?? 10;
    return {
      ...bp,
      progress: p,
      stage: getStageFromProgress(p),
    };
  });

  return {
    worldDay: 1.25,
    season: 'spring',
    lastTickAt: nowMs,
    economyHealth: 76,
    zoneReputation: { ...EMPTY_REP },
    zoneProsperity: { ...BASE_ZONE_PROSPERITY },
    businesses,
    npcs,
    constructionProjects,
    activeEvents: [
      {
        id: 'ev-init-expo',
        title: 'Skyline Grid Morning Trade Surge',
        detail: 'Downtown mechanics & cafes see brisk morning commuters along Skyline Plaza.',
        zoneId: 'neon-city',
        kind: 'boom',
        expiresAtDay: 2.4,
      },
    ],
    worldHistory: [
      'Day 1: Skyline Apex Exchange Tower steel rigging commenced in East Neon City.',
      'Day 1: Valley Transit scheduled coaches opened across 6 regional terminals.',
    ],
    activeFreight: null,
  };
}

export function normalizeWorldSimulationState(
  raw?: Partial<WorldSimulationState> | null,
): WorldSimulationState {
  const base = createInitialWorldSimulationState(Date.now());
  if (!raw || typeof raw !== 'object') return base;

  const worldDay =
    typeof raw.worldDay === 'number' && Number.isFinite(raw.worldDay) && raw.worldDay >= 1
      ? raw.worldDay
      : base.worldDay;

  const zoneReputation: Record<WorldZoneId, number> = { ...base.zoneReputation };
  const zoneProsperity: Record<WorldZoneId, number> = { ...base.zoneProsperity };
  for (const z of WORLD_ZONES) {
    if (typeof raw.zoneReputation?.[z.id] === 'number') {
      zoneReputation[z.id] = clamp(Math.round(raw.zoneReputation[z.id]), -100, 100);
    }
    if (typeof raw.zoneProsperity?.[z.id] === 'number') {
      zoneProsperity[z.id] = clamp(Math.round(raw.zoneProsperity[z.id]), 10, 100);
    }
  }

  const businesses: Record<string, BusinessSimState> = {};
  const npcs: Record<string, NpcMindState> = {};
  for (const biz of WORLD_BUSINESSES) {
    const defB = base.businesses[biz.id];
    const rB = raw.businesses?.[biz.id];
    businesses[biz.id] = {
      ...defB,
      ...(rB && typeof rB === 'object' ? rB : {}),
      id: biz.id,
      inventory: clamp(Number(rB?.inventory ?? defB.inventory), 0, 100),
      demand: clamp(Number(rB?.demand ?? defB.demand), 0.5, 1.8),
      priceMultiplier: clamp(Number(rB?.priceMultiplier ?? defB.priceMultiplier), 0.75, 1.65),
      revenueToday: Math.max(0, Number(rB?.revenueToday ?? defB.revenueToday)),
      cashReserve: Math.max(0, Number(rB?.cashReserve ?? defB.cashReserve)),
      playerInvestedShares: clamp(Math.floor(Number(rB?.playerInvestedShares ?? 0)), 0, 3),
    };

    const defN = base.npcs[biz.id];
    const rN = raw.npcs?.[biz.id];
    npcs[biz.id] = {
      ...defN,
      ...(rN && typeof rN === 'object' ? rN : {}),
      businessId: biz.id,
      name: biz.npcName,
      trust: clamp(Math.round(Number(rN?.trust ?? defN.trust)), -100, 100),
      wealth: Math.max(0, Math.round(Number(rN?.wealth ?? defN.wealth))),
    };
  }

  const constructionProjects: ConstructionProjectState[] = base.constructionProjects.map((defP) => {
    const found = Array.isArray(raw.constructionProjects)
      ? raw.constructionProjects.find((p) => p?.id === defP.id)
      : undefined;
    const progress = clamp(Number(found?.progress ?? defP.progress), 0, 100);
    return {
      ...defP,
      progress,
      stage: getStageFromProgress(progress),
    };
  });

  const activeEvents: EmergentWorldEvent[] = Array.isArray(raw.activeEvents)
    ? raw.activeEvents
        .filter(
          (e): e is EmergentWorldEvent =>
            Boolean(e) &&
            typeof e.id === 'string' &&
            typeof e.title === 'string' &&
            typeof e.expiresAtDay === 'number' &&
            e.expiresAtDay > worldDay,
        )
        .slice(0, 4)
    : base.activeEvents;

  const worldHistory: string[] = Array.isArray(raw.worldHistory)
    ? raw.worldHistory.filter((h): h is string => typeof h === 'string').slice(0, 18)
    : base.worldHistory;

  const activeFreight =
    raw.activeFreight &&
    typeof raw.activeFreight === 'object' &&
    typeof raw.activeFreight.goodId === 'string' &&
    raw.activeFreight.units > 0
      ? raw.activeFreight
      : null;

  return {
    worldDay,
    season: getSeasonForDay(worldDay),
    lastTickAt:
      typeof raw.lastTickAt === 'number' && raw.lastTickAt > 0 ? raw.lastTickAt : Date.now(),
    economyHealth: clamp(Math.round(Number(raw.economyHealth ?? base.economyHealth)), 10, 100),
    zoneReputation,
    zoneProsperity,
    businesses,
    npcs,
    constructionProjects,
    activeEvents,
    worldHistory,
    activeFreight,
  };
}

export interface AdvanceWorldParams {
  hourOfDay: number;
  weather: WeatherType;
  simHoursDelta: number;
  restockBusinessId?: string | null;
  nowMs?: number;
}

export interface AdvanceWorldResult {
  nextSim: WorldSimulationState;
  dividendEarned: number;
  newEventToast: string | null;
  completedProjectToast: string | null;
}

const EVENT_CATALOG: Array<{
  title: string;
  detail: string;
  zoneId: WorldZoneId;
  kind: EmergentWorldEvent['kind'];
}> = [
  {
    title: 'Coastal Harbor Surf Regatta',
    detail: 'Boardwalk cafes & Solstice Grand Hotel surge in visitor demand (+35%).',
    zoneId: 'coastal-highway',
    kind: 'festival',
  },
  {
    title: 'Red Mesa Parts & Alloy Crunch',
    detail: 'Desert salvage suppliers run lean inventory, pushing valley part prices up.',
    zoneId: 'desert',
    kind: 'shortage',
  },
  {
    title: 'Neon Night Tuning Meet',
    detail: 'Midnight racers gather near Skyline Plaza; garages and diners stay packed.',
    zoneId: 'neon-city',
    kind: 'boom',
  },
  {
    title: 'Meadowbrook Harvest Fair',
    detail: 'Local grain & rally supply demand spikes across Meadowbrook Square.',
    zoneId: 'village',
    kind: 'festival',
  },
  {
    title: 'Ridge Freight Convoy Delay',
    detail: 'Heavy switchback freight traffic slows Mountain Pass logistics.',
    zoneId: 'mountain-pass',
    kind: 'traffic',
  },
  {
    title: 'Suncrest Winter Peak Rush',
    detail: 'Alpine travelers flock to Summit Gear & Mountain cabins.',
    zoneId: 'snow-peaks',
    kind: 'boom',
  },
];

export function advanceWorldSimulation(
  sim: WorldSimulationState,
  params: AdvanceWorldParams,
): AdvanceWorldResult {
  const deltaHours = clamp(params.simHoursDelta, 0, 72);
  if (deltaHours <= 0 && !params.restockBusinessId) {
    return {
      nextSim: sim,
      dividendEarned: 0,
      newEventToast: null,
      completedProjectToast: null,
    };
  }

  const prevDayInt = Math.floor(sim.worldDay);
  const nextWorldDay = sim.worldDay + deltaHours / 24;
  const nextDayInt = Math.floor(nextWorldDay);
  const dayRolledOver = nextDayInt > prevDayInt;
  const nextSeason = getSeasonForDay(nextWorldDay);

  const businesses: Record<string, BusinessSimState> = {};
  for (const [id, b] of Object.entries(sim.businesses)) {
    businesses[id] = { ...b };
  }
  const npcs: Record<string, NpcMindState> = {};
  for (const [id, n] of Object.entries(sim.npcs)) {
    npcs[id] = { ...n };
  }

  const zoneProsperity: Record<WorldZoneId, number> = { ...sim.zoneProsperity };
  const zoneReputation: Record<WorldZoneId, number> = { ...sim.zoneReputation };
  let activeEvents = sim.activeEvents.filter((ev) => ev.expiresAtDay > nextWorldDay);
  let worldHistory = [...sim.worldHistory];
  let newEventToast: string | null = null;
  let completedProjectToast: string | null = null;
  let dividendEarned = 0;

  const severeWeather =
    params.weather === 'thunderstorm' ||
    params.weather === 'snow' ||
    params.weather === 'dust-storm';

  if (params.restockBusinessId && businesses[params.restockBusinessId]) {
    const rb = businesses[params.restockBusinessId];
    rb.inventory = clamp(rb.inventory + 14, 0, 100);
  }

  // Update Businesses & Supply Chains
  for (const bizMeta of WORLD_BUSINESSES) {
    const b = businesses[bizMeta.id];
    const npc = npcs[bizMeta.id];
    if (!b || !npc) continue;

    const schedule = BUSINESS_SCHEDULE_BY_ID[bizMeta.id];
    const isOpenNow = computeBusinessOpen(b.openHour, b.closeHour, params.hourOfDay);
    b.isOpenNow = isOpenNow;

    const zoneEv = activeEvents.find((ev) => ev.zoneId === bizMeta.zoneId);
    const prosFactor = 0.8 + (zoneProsperity[bizMeta.zoneId] / 100) * 0.45;
    const weatherFactor = severeWeather ? (bizMeta.category === 'hospital' || bizMeta.category === 'fire' ? 1.25 : 0.84) : 1.0;
    const eventDemandFactor =
      zoneEv?.kind === 'festival' || zoneEv?.kind === 'boom'
        ? 1.32
        : zoneEv?.kind === 'shortage' || zoneEv?.kind === 'storm'
        ? 0.85
        : 1.0;
    const repBonus = clamp(zoneReputation[bizMeta.zoneId] * 0.002, -0.15, 0.2);

    b.demand = clamp(
      Number((prosFactor * weatherFactor * eventDemandFactor + repBonus).toFixed(2)),
      0.55,
      1.75,
    );

    if (isOpenNow && deltaHours > 0) {
      const unitsDemanded = deltaHours * 1.35 * b.demand;
      const unitsSold = Math.min(b.inventory, unitsDemanded);
      b.inventory = clamp(b.inventory - unitsSold, 0, 100);
      const rev = unitsSold * 14 * b.priceMultiplier;
      b.revenueToday = Math.round(b.revenueToday + rev);
      b.cashReserve = Math.round(b.cashReserve + rev * 0.45);
    }

    // Autonomous B2B Supply Chain Restock
    if (b.inventory < 34 && b.cashReserve >= 140) {
      const supplierId = schedule?.supplierId;
      const supplier = supplierId ? businesses[supplierId] : undefined;
      if (supplier && supplier.inventory > 38) {
        const transfer = Math.min(34, supplier.inventory - 20);
        if (transfer >= 12) {
          b.inventory = clamp(b.inventory + transfer, 0, 100);
          const invoice = Math.round(transfer * 6.5 * supplier.priceMultiplier);
          b.cashReserve = Math.max(0, b.cashReserve - invoice);
          supplier.inventory = clamp(supplier.inventory - Math.round(transfer * 0.55), 0, 100);
          supplier.cashReserve += invoice;
          supplier.revenueToday += invoice;
          if (deltaHours >= 0.02) {
            npc.lastMemory = `Received automated shipment from ${
              WORLD_BUSINESSES.find((w) => w.id === supplierId)?.name ?? 'regional supplier'
            }.`;
          }
        }
      } else if (isOpenNow) {
        // Fallback trickle restock so city never permanently deadlocks
        b.inventory = clamp(b.inventory + deltaHours * 2.2, 0, 100);
      }
    }

    // Dynamic Pricing
    const scarcityPush = (1 - b.inventory / 100) * 0.42;
    const demandPush = (b.demand - 1.0) * 0.28;
    const shortageBoost = zoneEv?.kind === 'shortage' ? 0.16 : 0;
    b.priceMultiplier = clamp(
      Number((0.92 + scarcityPush + demandPush + shortageBoost).toFixed(2)),
      0.75,
      1.65,
    );

    // Status
    let status: BusinessStatus = 'open';
    if (!isOpenNow) {
      status = 'closed';
    } else if (b.inventory < 20) {
      status = 'low_stock';
    } else if (b.demand >= 1.2 && b.cashReserve > 1000) {
      status = 'booming';
    } else if (zoneProsperity[bizMeta.zoneId] < 42) {
      status = 'recession';
    }
    b.status = status;

    // Daily Dividend & Rollover
    if (dayRolledOver) {
      if (b.playerInvestedShares > 0) {
        const shareReturn = Math.round(
          b.playerInvestedShares * (22 + Math.min(45, b.revenueToday * 0.06)),
        );
        dividendEarned += shareReturn;
      }
      b.cashReserve = Math.max(250, Math.round(b.cashReserve - 95));
      b.revenueToday = Math.round(b.revenueToday * 0.15);
      npc.wealth = Math.max(180, Math.round(npc.wealth + (status === 'booming' ? 35 : 10)));
    }

    // NPC Digital Mind Update
    const h = ((params.hourOfDay % 24) + 24) % 24;
    if (!isOpenNow) {
      npc.activity =
        h >= b.closeHour && h < b.closeHour + 1.5
          ? 'commuting'
          : h >= 22 || h < 6
          ? 'resting'
          : 'after_hours';
    } else if (b.inventory < 26) {
      npc.activity = 'restocking';
    } else {
      npc.activity = 'working';
    }

    let mood: CitizenMood = 'focused';
    if (npc.trust < -25 || b.status === 'low_stock' || severeWeather) {
      mood = 'stressed';
    } else if (b.status === 'booming' && npc.trust >= 20) {
      mood = 'inspired';
    } else if (h >= 21 || h < 5) {
      mood = 'tired';
    } else if (b.demand > 1.1) {
      mood = 'energetic';
    }
    npc.mood = mood;
  }

  // Update Zone Prosperity & Economy Health
  let totalHealth = 0;
  for (const z of WORLD_ZONES) {
    const zoneBiz = WORLD_BUSINESSES.filter((wb) => wb.zoneId === z.id).map((wb) => businesses[wb.id]);
    if (zoneBiz.length > 0) {
      const avgInv = zoneBiz.reduce((acc, item) => acc + item.inventory, 0) / zoneBiz.length;
      const avgDem = zoneBiz.reduce((acc, item) => acc + item.demand, 0) / zoneBiz.length;
      const targetPros = clamp(
        avgInv * 0.45 + avgDem * 38 + zoneReputation[z.id] * 0.12,
        18,
        98,
      );
      zoneProsperity[z.id] = clamp(
        Math.round(zoneProsperity[z.id] * 0.92 + targetPros * 0.08),
        12,
        100,
      );
    }
    totalHealth += zoneProsperity[z.id];
  }
  const economyHealth = clamp(Math.round(totalHealth / WORLD_ZONES.length), 15, 100);

  // Construction Site Autonomous Progression
  const constructionProjects = sim.constructionProjects.map((proj) => {
    if (proj.progress >= 100) return proj;
    const zoneFactor = 0.75 + zoneProsperity[proj.zoneId] / 140;
    const nextProg = clamp(proj.progress + deltaHours * 0.48 * zoneFactor, 0, 100);
    const nextStage = getStageFromProgress(nextProg);
    if (nextStage > proj.stage) {
      const stageLabel =
        nextStage === 1
          ? 'Steel framing erected'
          : nextStage === 2
          ? 'Curtain glazing & facade mounted'
          : 'Grand opening completed';
      const entry = `Day ${nextDayInt}: ${proj.name} — ${stageLabel}!`;
      worldHistory = [entry, ...worldHistory].slice(0, 16);
      completedProjectToast = `${proj.name}: ${stageLabel}`;
    }
    return {
      ...proj,
      progress: Number(nextProg.toFixed(2)),
      stage: nextStage,
    };
  });

  // Emergent Events Spawning (deterministic cadence, max 3 active)
  if (activeEvents.length < 2 && (dayRolledOver || Math.floor(nextWorldDay * 3) > Math.floor(sim.worldDay * 3))) {
    const idx = (nextDayInt * 5 + Math.floor(nextWorldDay * 10)) % EVENT_CATALOG.length;
    const candidate = EVENT_CATALOG[idx];
    if (candidate && !activeEvents.some((e) => e.zoneId === candidate.zoneId)) {
      const created: EmergentWorldEvent = {
        id: `ev-${nextDayInt}-${idx}`,
        title: candidate.title,
        detail: candidate.detail,
        zoneId: candidate.zoneId,
        kind: candidate.kind,
        expiresAtDay: Number((nextWorldDay + 1.35).toFixed(2)),
      };
      activeEvents = [...activeEvents, created].slice(0, 3);
      worldHistory = [`Day ${nextDayInt}: ${created.title} (${created.zoneId}).`, ...worldHistory].slice(0, 16);
      newEventToast = created.title;
    }
  }

  return {
    nextSim: {
      ...sim,
      worldDay: Number(nextWorldDay.toFixed(4)),
      season: nextSeason,
      lastTickAt: params.nowMs ?? Date.now(),
      economyHealth,
      zoneReputation,
      zoneProsperity,
      businesses,
      npcs,
      constructionProjects,
      activeEvents,
      worldHistory,
    },
    dividendEarned,
    newEventToast,
    completedProjectToast,
  };
}

export function applyOfflineElapsedTime(
  sim: WorldSimulationState,
  nowMs = Date.now(),
): { nextSim: WorldSimulationState; offlineHoursSimulated: number; dividendEarned: number } {
  const elapsedMs = Math.max(0, nowMs - (sim.lastTickAt || nowMs));
  if (elapsedMs < 60_000) {
    return { nextSim: sim, offlineHoursSimulated: 0, dividendEarned: 0 };
  }
  // 1 real minute offline ~= 0.85 simulated hours, capped at 48 simulated hours (2 full days)
  const offlineSimHours = clamp((elapsedMs / 60_000) * 0.85, 0.25, 48);
  const simulatedHourOfDay = 8 + ((offlineSimHours * 1.5) % 14);
  const res = advanceWorldSimulation(sim, {
    hourOfDay: simulatedHourOfDay,
    weather: 'sunny',
    simHoursDelta: offlineSimHours,
    nowMs,
  });
  if (offlineSimHours >= 2) {
    res.nextSim.worldHistory = [
      `While you were away (${Math.round(offlineSimHours)}h city time), valley trade & construction continued.`,
      ...res.nextSim.worldHistory,
    ].slice(0, 16);
  }
  return {
    nextSim: res.nextSim,
    offlineHoursSimulated: Number(offlineSimHours.toFixed(1)),
    dividendEarned: res.dividendEarned,
  };
}

export interface WorldDirectorDirectives {
  pedDetailRadius: number;
  npcTickHz: number;
  crowdDensityMult: number;
  stormDisruption: number;
  directorLabel: string;
}

export function computeWorldDirectorDirectives(
  sim: WorldSimulationState,
  hourOfDay: number,
  weather: WeatherType,
  fpsEstimate: number,
  isSoftwareGl: boolean,
): WorldDirectorDirectives {
  const severe =
    weather === 'thunderstorm' || weather === 'snow' || weather === 'dust-storm';
  const rushHour = (hourOfDay >= 7 && hourOfDay <= 10) || (hourOfDay >= 16 && hourOfDay <= 20);
  const lateNight = hourOfDay >= 23 || hourOfDay < 5;

  let crowdDensityMult = rushHour ? 1.15 : lateNight ? 0.55 : 0.92;
  if (severe) crowdDensityMult *= 0.65;
  if (sim.economyHealth > 78) crowdDensityMult *= 1.08;

  const lowFps = fpsEstimate > 0 && fpsEstimate < 34;
  const pedDetailRadius = isSoftwareGl || lowFps ? 95 : 145;
  const npcTickHz = isSoftwareGl || lowFps ? 8 : 20;

  return {
    pedDetailRadius,
    npcTickHz,
    crowdDensityMult: clamp(crowdDensityMult, 0.4, 1.3),
    stormDisruption: severe ? 0.35 : weather === 'rain' ? 0.15 : 0,
    directorLabel: isSoftwareGl || lowFps ? 'Balanced LOD' : 'Full Living Grid',
  };
}
