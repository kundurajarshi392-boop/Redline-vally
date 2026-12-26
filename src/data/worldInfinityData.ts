import {
  BusinessCategory,
  TransitStopDef,
  WorldZoneId,
} from '../types/game';

export interface BusinessScheduleMeta {
  openHour: number;
  closeHour: number;
  supplierId: string;
  wholesaleGood: string;
  baseUnitCost: number;
  personality: 'ambitious' | 'cautious' | 'gregarious' | 'stoic';
  relationNote: string;
}

export const BUSINESS_SCHEDULE_BY_ID: Record<string, BusinessScheduleMeta> = {
  'biz-city-tuning': {
    openHour: 7,
    closeHour: 22,
    supplierId: 'biz-des-salvage',
    wholesaleGood: 'Forged Alloy Turbo Kits',
    baseUnitCost: 22,
    personality: 'ambitious',
    relationNote: 'Shares race telemetry with Rico Vega at Scorched Sands.',
  },
  'biz-city-cafe': {
    openHour: 0,
    closeHour: 24,
    supplierId: 'biz-vil-bakery',
    wholesaleGood: 'Single-Origin Espresso Roast',
    baseUnitCost: 14,
    personality: 'gregarious',
    relationNote: 'Friends with Maya Lin at Solstice Surf & Greta Holm in Meadowbrook.',
  },
  'biz-city-arcade': {
    openHour: 10,
    closeHour: 24,
    supplierId: 'biz-des-airport',
    wholesaleGood: 'Sim Telemetry Motherboards',
    baseUnitCost: 24,
    personality: 'ambitious',
    relationNote: 'Regularly imports hardware via Capt. Elena Brooks at Red Mesa.',
  },
  'biz-city-fuel': {
    openHour: 0,
    closeHour: 24,
    supplierId: 'biz-des-fuel',
    wholesaleGood: 'High-Octane Fuel Barrels',
    baseUnitCost: 16,
    personality: 'cautious',
    relationNote: 'Direct fuel pipeline partner with Nadia Haddad in Red Mesa.',
  },
  'biz-coast-dealer': {
    openHour: 8,
    closeHour: 20,
    supplierId: 'biz-city-tuning',
    wholesaleGood: 'Carbon Aero Trim Crates',
    baseUnitCost: 30,
    personality: 'ambitious',
    relationNote: 'Sources tuned coupes from Devon Cole at Voss Custom Tuning.',
  },
  'biz-coast-cafe': {
    openHour: 6,
    closeHour: 21,
    supplierId: 'biz-coast-hotel',
    wholesaleGood: 'Craft Cold-Brew Kegs',
    baseUnitCost: 15,
    personality: 'gregarious',
    relationNote: 'Coordinates boardwalk events with Claire Fontaine at Solstice Grand.',
  },
  'biz-vil-bakery': {
    openHour: 5,
    closeHour: 18,
    supplierId: 'biz-vil-tire',
    wholesaleGood: 'Artisan Hearth Flour Sacks',
    baseUnitCost: 12,
    personality: 'cautious',
    relationNote: 'Relies on Owen Mercer for morning farm delivery transport.',
  },
  'biz-vil-tire': {
    openHour: 6,
    closeHour: 19,
    supplierId: 'biz-for-ranger',
    wholesaleGood: 'All-Terrain Rally Compounds',
    baseUnitCost: 20,
    personality: 'stoic',
    relationNote: 'Maintains park patrol buggies for Ranger Liam Novak.',
  },
  'biz-for-ranger': {
    openHour: 6,
    closeHour: 20,
    supplierId: 'biz-vil-bakery',
    wholesaleGood: 'Trail Emergency Rations',
    baseUnitCost: 16,
    personality: 'stoic',
    relationNote: 'Shares weather alerts with Hana Sato up at Pinecrest Ridge.',
  },
  'biz-des-fuel': {
    openHour: 0,
    closeHour: 24,
    supplierId: 'biz-des-airport',
    wholesaleGood: 'Aviation & Diesel Fuel Drums',
    baseUnitCost: 17,
    personality: 'cautious',
    relationNote: 'Supplies desert truckers hauling from Red Mesa Airfield.',
  },
  'biz-des-salvage': {
    openHour: 7,
    closeHour: 20,
    supplierId: 'biz-des-airport',
    wholesaleGood: 'Reinforced Titanium Plates',
    baseUnitCost: 24,
    personality: 'ambitious',
    relationNote: 'Fabricates custom roll cages shipped across the valley.',
  },
  'biz-mnt-lodge': {
    openHour: 7,
    closeHour: 22,
    supplierId: 'biz-vil-bakery',
    wholesaleGood: 'Alpine Pantry Provisions',
    baseUnitCost: 18,
    personality: 'gregarious',
    relationNote: 'Hosts winter summit travelers heading toward Victor Lind’s shop.',
  },
  'biz-snw-gear': {
    openHour: 8,
    closeHour: 19,
    supplierId: 'biz-mnt-lodge',
    wholesaleGood: 'Thermal Racing Parkas',
    baseUnitCost: 21,
    personality: 'stoic',
    relationNote: 'Keeps winter drivers stocked with insulated gear at the peak.',
  },
  'biz-city-hospital': {
    openHour: 0,
    closeHour: 24,
    supplierId: 'biz-des-airport',
    wholesaleGood: 'Trauma & Bio-Med Crates',
    baseUnitCost: 26,
    personality: 'cautious',
    relationNote: '24/7 dispatch link with Chief Marcus Bell & Capt. Reyes.',
  },
  'biz-city-police': {
    openHour: 0,
    closeHour: 24,
    supplierId: 'biz-city-arcade',
    wholesaleGood: 'Encrypted Dispatch Comms',
    baseUnitCost: 22,
    personality: 'stoic',
    relationNote: 'Coordinates traffic patrol grid across all 7 districts.',
  },
  'biz-city-fire': {
    openHour: 0,
    closeHour: 24,
    supplierId: 'biz-city-fuel',
    wholesaleGood: 'Fire Retardant & Rescue Foam',
    baseUnitCost: 20,
    personality: 'stoic',
    relationNote: 'First-response partner with Central Valley Medical ER.',
  },
  'biz-coast-hotel': {
    openHour: 0,
    closeHour: 24,
    supplierId: 'biz-coast-cafe',
    wholesaleGood: 'VIP Hospitality Linens',
    baseUnitCost: 25,
    personality: 'gregarious',
    relationNote: 'Co-hosts coastal tourism festivals with Bayway Imports.',
  },
  'biz-des-airport': {
    openHour: 0,
    closeHour: 24,
    supplierId: 'biz-city-fuel',
    wholesaleGood: 'Air-Freight Priority Containers',
    baseUnitCost: 28,
    personality: 'ambitious',
    relationNote: 'Primary logistics hub feeding Neon City and Desert suppliers.',
  },
};

export const VALLEY_TRANSIT_STOPS: TransitStopDef[] = [
  {
    id: 'stop-neon-plaza',
    name: 'Skyline Plaza Terminal',
    zoneId: 'neon-city',
    x: -18,
    z: -362,
    fareTokens: 15,
  },
  {
    id: 'stop-medical-center',
    name: 'Medical Center West Stop',
    zoneId: 'neon-city',
    x: -125,
    z: -378,
    fareTokens: 15,
  },
  {
    id: 'stop-solstice-pier',
    name: 'Solstice Bayfront Stop',
    zoneId: 'coastal-highway',
    x: -420,
    z: -42,
    fareTokens: 20,
  },
  {
    id: 'stop-meadowbrook',
    name: 'Meadowbrook Village Stop',
    zoneId: 'village',
    x: -312,
    z: 274,
    fareTokens: 20,
  },
  {
    id: 'stop-mirage-outpost',
    name: 'Mirage Desert Depot',
    zoneId: 'desert',
    x: 344,
    z: 246,
    fareTokens: 25,
  },
  {
    id: 'stop-pinecrest',
    name: 'Pinecrest Ridge Terminal',
    zoneId: 'mountain-pass',
    x: 412,
    z: -108,
    fareTokens: 25,
  },
];

export const INITIAL_CONSTRUCTION_BLUEPRINTS: Array<{
  id: string;
  name: string;
  zoneId: WorldZoneId;
  x: number;
  z: number;
  description: string;
}> = [
  {
    id: 'proj-skyline-tower',
    name: 'Skyline Apex Exchange Tower',
    zoneId: 'neon-city',
    x: 148,
    z: -312,
    description: 'High-rise mixed commercial office & glass showroom spire in East Neon City.',
  },
  {
    id: 'proj-solstice-promenade',
    name: 'Solstice Waterfront Pavilion',
    zoneId: 'coastal-highway',
    x: -422,
    z: -56,
    description: 'Timber oceanfront market hall & elevated coastal observation deck.',
  },
  {
    id: 'proj-mesa-solar-hub',
    name: 'Red Mesa Solar Freight Hub',
    zoneId: 'desert',
    x: 304,
    z: 196,
    description: 'Automated desert logistics relay & solar canopy charging bay.',
  },
];

export function isCategoryAlwaysOpen(category: BusinessCategory): boolean {
  return (
    category === 'hospital' ||
    category === 'police' ||
    category === 'fire' ||
    category === 'fuel' ||
    category === 'hotel' ||
    category === 'airport'
  );
}
