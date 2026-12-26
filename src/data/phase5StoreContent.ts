import { DailyMissionDef, RankedBracketId, TokenPack } from '../types/game';

export const TOKEN_PACKS: TokenPack[] = [
  {
    id: 'pack-starter',
    name: 'Starter Crate',
    subtitle: 'Instant garage upgrades & paint',
    tokens: 1000,
    bonusTokens: 200,
    priceInr: 99,
    amountPaise: 9900,
  },
  {
    id: 'pack-club',
    name: 'Club Racer Bundle',
    subtitle: 'Unlock Sport class & house gear',
    tokens: 3000,
    bonusTokens: 500,
    priceInr: 249,
    amountPaise: 24900,
    featured: true,
  },
  {
    id: 'pack-pro',
    name: 'Apex Tuning Vault',
    subtitle: 'Build multiple max-stage machines',
    tokens: 6800,
    bonusTokens: 1200,
    priceInr: 499,
    amountPaise: 49900,
  },
  {
    id: 'pack-founder',
    name: 'Redline Legend Reserve',
    subtitle: 'Full dealership & villa furnishing',
    tokens: 15000,
    bonusTokens: 3000,
    priceInr: 999,
    amountPaise: 99900,
  },
];

export const DAILY_MISSIONS: DailyMissionDef[] = [
  {
    id: 'mission-sprint',
    title: 'Circuit Warmup',
    description: 'Complete 2 races (AI or Multiplayer)',
    metric: 'races',
    target: 2,
    rewardTokens: 300,
  },
  {
    id: 'mission-victory',
    title: 'Podium Sovereign',
    description: 'Take 1st Place in any race today',
    metric: 'wins',
    target: 1,
    rewardTokens: 450,
  },
  {
    id: 'mission-drift',
    title: 'Sideways Specialist',
    description: 'Slide a combined 400 m in races',
    metric: 'drift',
    target: 400,
    rewardTokens: 350,
  },
  {
    id: 'mission-explorer',
    title: 'Valley Scout',
    description: 'Collect 2 hidden tokens in Free Roam',
    metric: 'tokens_found',
    target: 2,
    rewardTokens: 300,
  },
  {
    id: 'mission-pace',
    title: 'Sub-90s Benchmark',
    description: 'Clock a Canyon lap faster than 1:30.00',
    metric: 'sub90_lap',
    target: 1,
    rewardTokens: 500,
  },
];

export const RANKED_BRACKETS: Array<{
  id: RankedBracketId;
  label: string;
  minPi: number;
  maxPi: number;
}> = [
  { id: 'street', label: 'Street Tier (PI <= 460)', minPi: 100, maxPi: 460 },
  { id: 'sport', label: 'Sport Tier (PI 461–580)', minPi: 461, maxPi: 580 },
  { id: 'pro', label: 'Pro Tier (PI 581–710)', minPi: 581, maxPi: 710 },
  { id: 'hyper', label: 'Hyper Tier (PI 711+)', minPi: 711, maxPi: 999 },
];

export function getRankedBracketForPi(pi: number): {
  id: RankedBracketId;
  label: string;
  minPi: number;
  maxPi: number;
} {
  return (
    RANKED_BRACKETS.find((b) => pi >= b.minPi && pi <= b.maxPi) ||
    RANKED_BRACKETS[RANKED_BRACKETS.length - 1]
  );
}

export function getUtcDayKey(): string {
  return new Date().toISOString().slice(0, 10);
}
