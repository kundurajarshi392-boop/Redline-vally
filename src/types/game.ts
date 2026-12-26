export type RacePhase = 'setup' | 'countdown' | 'racing' | 'paused' | 'finished';

export type PlayMode = 'race' | 'freeroam' | 'multiplayer';

export type RaceMode = 'quick' | 'career' | 'time_trial';

export type TrackLayoutId = 'canyon' | 'coastal' | 'alpine';

export interface CircuitTrackInfo {
  id: TrackLayoutId;
  name: string;
  zone: string;
  subtitle: string;
  lengthLabel: string;
  roadWidth: number;
  accentColor: string;
}

export type ExplorationMode = 'driving' | 'walking' | 'inside_house';
export type WalkingViewMode = 'third' | 'first';
export type RacerHairStyle = 'short-fade' | 'bob' | 'slick' | 'curly' | 'ponytail' | 'undercut';
export type GtaRadioStationId = 'off' | 'synthwave' | 'rock' | 'westcoast';

export interface WorldWaypoint {
  x: number;
  z: number;
  label: string;
}

export type GarageTab =
  | 'garage'
  | 'racers'
  | 'cars'
  | 'upgrades'
  | 'customise'
  | 'store'
  | 'multiplayer'
  | 'leaderboard'
  | 'profile'
  | 'settings'
  | 'race_setup';

export type CameraMode = 'chase' | 'bonnet' | 'cockpit' | 'cinematic';

export type TransmissionMode = 'auto' | 'manual';

export type DifficultyLevel = 'club' | 'pro' | 'ace';

export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra' | 'cinematic';

export type SurfaceType = 'tarmac' | 'kerb' | 'offroad';

export type CarClass = 'street' | 'sport' | 'offroad' | 'super';

export type CarBodyStyle =
  | 'street'
  | 'sport'
  | 'offroad'
  | 'super'
  | 'suv'
  | 'motorcycle'
  | 'truck'
  | 'bus'
  | 'ambulance'
  | 'firetruck';

export type RimStyle = '5-spoke' | 'mesh' | 'turbofan' | 'beadlock';

export type DecalStyle = 'none' | 'twin-stripe' | 'side-flash' | 'roundel';

export type SpoilerStyle = 'lip' | 'gt-wing' | 'swan-neck';

export type WorldZoneId =
  | 'neon-city'
  | 'mountain-pass'
  | 'coastal-highway'
  | 'forest'
  | 'village'
  | 'desert'
  | 'snow-peaks';

export type WeatherType =
  | 'sunny'
  | 'cloudy'
  | 'rain'
  | 'thunderstorm'
  | 'fog'
  | 'snow'
  | 'dust-storm';

export interface WorldZoneInfo {
  id: WorldZoneId;
  name: string;
  subtitle: string;
  centerX: number;
  centerZ: number;
  radius: number;
  accentColor: string;
  landmarkName: string;
}

export interface HouseInfo {
  id: string;
  racerId: string;
  name: string;
  zoneId: WorldZoneId;
  x: number;
  z: number;
  rotationY: number;
  themeColor: string;
}

export type BusinessCategory =
  | 'garage'
  | 'cafe'
  | 'fuel'
  | 'arcade'
  | 'market'
  | 'dealer'
  | 'outpost'
  | 'hospital'
  | 'police'
  | 'fire'
  | 'airport'
  | 'hotel';

export interface WorldBusiness {
  id: string;
  name: string;
  category: BusinessCategory;
  zoneId: WorldZoneId;
  localityName: string;
  x: number;
  z: number;
  rotationY: number;
  accentColor: string;
  npcName: string;
  npcRole: string;
  npcSkinTone: string;
  npcHairColor: string;
  npcShirtColor: string;
  greeting: string;
  tips: string[];
  deliveryTargetId: string;
  deliveryLabel: string;
  deliveryRewardTokens: number;
}

export interface ActiveDeliveryJob {
  fromBusinessId: string;
  toBusinessId: string;
  toBusinessName: string;
  toZoneName: string;
  label: string;
  rewardTokens: number;
  targetX: number;
  targetZ: number;
}

export type StoryMissionType =
  | 'emergency_rush'
  | 'evade_wanted'
  | 'reach_zone'
  | 'talk_npc'
  | 'collect_tokens'
  | 'speed_trap';

export interface StoryMissionDef {
  id: string;
  title: string;
  giverName: string;
  giverBusinessId: string;
  briefing: string;
  type: StoryMissionType;
  targetX: number;
  targetZ: number;
  targetLabel: string;
  rewardTokens: number;
  zoneId: WorldZoneId;
  targetSpeedKmh?: number;
}

export interface TransactionEntry {
  id: string;
  label: string;
  amount: number; // positive credit, negative spend
  category?: 'race' | 'mission' | 'delivery' | 'store' | 'service' | 'token' | 'trade' | 'dividend';
  timestamp: number;
}

export type SeasonType = 'spring' | 'summer' | 'autumn' | 'winter';

export type BusinessStatus = 'booming' | 'open' | 'low_stock' | 'recession' | 'closed';

export type CitizenMood = 'energetic' | 'focused' | 'stressed' | 'tired' | 'inspired';

export interface BusinessSimState {
  id: string;
  inventory: number; // 0..100
  demand: number; // 0.5..1.8
  priceMultiplier: number; // 0.75..1.65
  revenueToday: number;
  cashReserve: number;
  status: BusinessStatus;
  openHour: number;
  closeHour: number;
  isOpenNow: boolean;
  playerInvestedShares: number; // 0..3
}

export interface NpcMindState {
  businessId: string;
  name: string;
  personality: 'ambitious' | 'cautious' | 'gregarious' | 'stoic';
  mood: CitizenMood;
  trust: number; // -100..100
  wealth: number;
  activity: 'working' | 'commuting' | 'resting' | 'restocking' | 'after_hours';
  lastMemory: string;
  relationNote: string;
}

export interface ConstructionProjectState {
  id: string;
  name: string;
  zoneId: WorldZoneId;
  x: number;
  z: number;
  progress: number; // 0..100
  stage: 0 | 1 | 2 | 3; // 0 site prep, 1 steel frame, 2 glazing, 3 completed
  description: string;
}

export interface EmergentWorldEvent {
  id: string;
  title: string;
  detail: string;
  zoneId: WorldZoneId;
  kind: 'boom' | 'shortage' | 'festival' | 'storm' | 'construction' | 'traffic';
  expiresAtDay: number;
}

export interface TransitStopDef {
  id: string;
  name: string;
  zoneId: WorldZoneId;
  x: number;
  z: number;
  fareTokens: number;
}

export interface ActiveCargoFreight {
  goodId: string;
  goodName: string;
  fromBusinessId: string;
  fromBusinessName: string;
  paidPerUnit: number;
  units: number;
}

export interface WorldSimulationState {
  worldDay: number;
  season: SeasonType;
  lastTickAt: number;
  economyHealth: number; // 0..100
  zoneReputation: Record<WorldZoneId, number>; // -100..100
  zoneProsperity: Record<WorldZoneId, number>; // 10..100
  businesses: Record<string, BusinessSimState>;
  npcs: Record<string, NpcMindState>;
  constructionProjects: ConstructionProjectState[];
  activeEvents: EmergentWorldEvent[];
  worldHistory: string[];
  activeFreight: ActiveCargoFreight | null;
}

export interface WorldTokenNode {
  id: string;
  zoneId: WorldZoneId;
  x: number;
  z: number;
  value: number;
}

export interface FurnitureItem {
  id: string;
  name: string;
  category: 'seating' | 'tech' | 'decor' | 'garage';
  priceTokens: number;
  description: string;
  pos: [number, number, number];
  rotY: number;
}

export type UpgradeCategory =
  | 'engine'
  | 'turbo'
  | 'tyres'
  | 'brakes'
  | 'suspension'
  | 'nitro';

export interface CarUpgrades {
  engine: number;
  turbo: number;
  tyres: number;
  brakes: number;
  suspension: number;
  nitro: number;
}

export interface CarCustomisation {
  primaryColor: string;
  accentColor: string;
  caliperColor: string;
  rimStyle: RimStyle;
  rimColor: string;
  decal: DecalStyle;
  spoiler: SpoilerStyle;
  plateText: string;
}

export interface CarSavedState {
  upgrades: CarUpgrades;
  customisation: CarCustomisation;
}

export interface RacerPerk {
  label: string;
  brakingMult?: number;
  driftNitroMult?: number;
  topSpeedMult?: number;
  offroadGripMult?: number;
  nitroCapMult?: number;
  tokenPayoutMult?: number;
}

export interface RacerCharacter {
  id: string;
  name: string;
  nickname: string;
  locality: string;
  homeType: string;
  personality: string;
  backstory: string;
  accentColor: string;
  helmetColor: string;
  skinTone?: string;
  hairColor?: string;
  hairStyle?: RacerHairStyle;
  perk: RacerPerk;
}

export interface CarSpec {
  id: string;
  brand: string;
  name: string;
  carClass: CarClass;
  bodyStyle: CarBodyStyle;
  priceTokens: number;
  topSpeedKmh: number;
  enginePower: number;
  massKg: number;
  gripFactor: number;
  nitroCapacity: number;
  brakingPower: number;
  offroadGrip: number;
  suspensionStiffness: number;
  primaryColor: string;
  accentColor: string;
  caliperColor: string;
  defaultSpoiler: SpoilerStyle;
  defaultRim: RimStyle;
}

export interface EffectiveCarSpec extends CarSpec {
  pi: number;
  driftNitroMult: number;
  customisation: CarCustomisation;
}

export interface CareerStats {
  racesCompleted: number;
  wins: number;
  podiums: number;
  bestLapMs: number | null;
  totalDriftM: number;
  careerMask?: number;
}

export interface MissionProgressState {
  dayKey: string;
  racesToday: number;
  winsToday: number;
  driftTodayM: number;
  tokensFoundToday: number;
  sub90LapToday: boolean;
  claimedIds: string[];
}

export interface PlayerSaveData {
  version: number;
  tokens: number;
  selectedRacerId: string;
  selectedCarId: string;
  ownedCarIds: string[];
  carStates: Record<string, CarSavedState>;
  stats: CareerStats;
  collectedTokenIds: string[];
  ownedFurnitureIds: string[];
  placedFurnitureByHouse: Record<string, string[]>;
  missions: MissionProgressState;
  storyMissionIndex?: number;
  completedStoryIds?: string[];
  transactions?: TransactionEntry[];
  worldSim?: WorldSimulationState;
}

export interface RewardBreakdown {
  position: number;
  baseTokens: number;
  difficultyBonus: number;
  driftBonus: number;
  perkBonus: number;
  careerFirstClearBonus?: number;
  raceMode?: RaceMode;
  totalEarned: number;
}

export interface RacerProfile {
  id: string;
  name: string;
  number: string;
  liveryColor: string;
  accentColor: string;
  bodyStyle: CarBodyStyle;
  skillMultiplier: number;
  lineOffset: number;
}

export interface TrackSpec {
  id: string;
  name: string;
  zone: string;
  roadWidth: number;
  defaultLaps: number;
  weather: WeatherType;
}

export interface RacerMapDot {
  id: string;
  x: number;
  z: number;
  heading: number;
  isPlayer: boolean;
  color: string;
}

export interface StandingEntry {
  id: string;
  name: string;
  carName: string;
  number: string;
  color: string;
  isPlayer: boolean;
  position: number;
  lap: number;
  totalProgress: number;
  bestLapMs: number | null;
  finishTimeMs: number | null;
  speedKmh: number;
}

export interface RaceTelemetry {
  speedKmh: number;
  rpm: number;
  maxRpm: number;
  gear: number;
  nitro: number;
  maxNitro: number;
  isNitroActive: boolean;
  isDrifting: boolean;
  surface: SurfaceType;
  position: number;
  totalRacers: number;
  lap: number;
  totalLaps: number;
  raceTimeMs: number;
  currentLapMs: number;
  bestLapMs: number | null;
  lastLapMs: number | null;
  wrongWay: boolean;
  countdownValue: number;
  topSpeedReachedKmh: number;
  driftDistanceM: number;
  isSlipstreaming?: boolean;
  lapDeltaMs?: number | null;
  engineTemp?: number;
  overheated?: boolean;
  mapDots: RacerMapDot[];
  standings: StandingEntry[];
}

export interface WorldTelemetry {
  playerX: number;
  playerZ: number;
  playerHeading: number;
  cameraYaw: number;
  carX: number;
  carZ: number;
  zoneId: WorldZoneId;
  nearCar: boolean;
  nearHouseId: string | null;
  nearBusinessId: string | null;
  nearStreetCarName: string | null;
  drivingStreetCarName: string | null;
  walkingViewMode: WalkingViewMode;
  health: number;
  armor: number;
  stamina: number;
  wantedLevel: number;
  wantedEvading: boolean;
  carHp?: number;
  carDestroyed?: boolean;
  engineTemp?: number;
  overheated?: boolean;
  crouching?: boolean;
  sittingOnBench?: boolean;
  nearBench?: boolean;
  nearBusStopId?: string | null;
  nearHydrant?: boolean;
  headlightsOn?: boolean;
  turnSignal?: 'left' | 'right' | 'none';
  trafficSignalState?: 'green' | 'amber' | 'red' | null;
  windStrength?: number;
  fpsEstimate?: number;
  policeDots: Array<{ id: string; x: number; z: number }>;
  streetCarDots: Array<{ id: string; x: number; z: number }>;
}

export interface ControlInputs {
  throttle: number;
  brake: number;
  steer: number;
  handbrake: boolean;
  nitro: boolean;
  horn?: boolean;
  jump?: boolean;
  crouch?: boolean;
  /** Analog 2D movement X (-1 left .. +1 right) for camera-relative mobile joystick / gamepad */
  moveX?: number;
  /** Analog 2D movement Y (-1 back .. +1 forward) for camera-relative mobile joystick / gamepad */
  moveY?: number;
}

export interface PlayerSettings {
  steeringSensitivity: number; // 0.30 .. 1.50 (default 0.65)
  cameraMode: CameraMode;
  transmission: TransmissionMode;
  graphicsQuality: GraphicsQuality;
  autoGraphics?: boolean; // Automatically pick & scale LOW/MEDIUM/HIGH tier
  muted: boolean;
  audioVolume?: number;
  showTouchControls: boolean;
  mobileControlScale?: number; // 0.75 .. 1.25
  joystickSensitivity?: number; // 0.6 .. 1.6
  cameraSensitivity?: number; // 0.5 .. 1.8
  touchSteeringAssist?: boolean; // Gentle mobile cornering stability assist
  tiltSteeringEnabled?: boolean; // Phone gyroscope/tilt left-right steering (hybrid with touch)
  tiltSensitivity?: number; // 0.6 .. 1.8
  tiltInvert?: boolean; // Flip tilt steering left/right axis
  wardrobeSuitId?: string;
}

export interface AuthProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  emailVerified?: boolean;
}

export type CloudSyncStatus = 'guest' | 'syncing' | 'synced' | 'offline' | 'error';

export interface LeaderboardEntry {
  uid: string;
  displayName: string;
  racerId: string;
  carId: string;
  carName: string;
  pi: number;
  bestLapMs: number;
  wins: number;
  racesCompleted: number;
}

export interface RoomPlayerInfo {
  clientId: string;
  displayName: string;
  carId: string;
  carName: string;
  primaryColor: string;
  accentColor: string;
  caliperColor: string;
  bodyStyle: CarBodyStyle;
  pi: number;
  ready: boolean;
  isHost: boolean;
  slotIndex: number;
  x: number;
  y: number;
  z: number;
  heading: number;
  speedKmh: number;
  gear: number;
  isDrifting: boolean;
  isNitroActive: boolean;
  lap: number;
  totalProgress: number;
  bestLapMs: number | null;
  raceFinished: boolean;
  finishTimeMs: number | null;
}

export type RankedBracketId = 'street' | 'sport' | 'pro' | 'hyper';

export interface MultiplayerRoomState {
  code: string;
  isPublic: boolean;
  isRanked?: boolean;
  rankedBracket?: RankedBracketId;
  status: 'lobby' | 'countdown' | 'racing' | 'finished';
  totalLaps: number;
  countdownValue: number;
  hostClientId: string;
  players: RoomPlayerInfo[];
}

export interface TokenPack {
  id: string;
  name: string;
  subtitle: string;
  tokens: number;
  bonusTokens: number;
  priceInr: number;
  amountPaise: number;
  featured?: boolean;
}

export interface DailyMissionDef {
  id: string;
  title: string;
  description: string;
  metric: 'races' | 'wins' | 'drift' | 'tokens_found' | 'sub90_lap';
  target: number;
  rewardTokens: number;
}

export interface PendingOfflineReward {
  rewardId: string;
  kind: 'race' | 'world_token' | 'mission';
  payload: Record<string, unknown>;
  createdAt: number;
}

export interface PurchaseReceipt {
  orderId: string;
  paymentId: string;
  packId: string;
  tokensCredited: number;
  mode: 'razorpay_test' | 'sandbox_simulator';
  createdAt: number;
}


