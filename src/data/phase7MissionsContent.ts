import { StoryMissionDef } from '../types/game';

export const STORY_MISSIONS: StoryMissionDef[] = [
  {
    id: 'story-01-first-response',
    title: 'City First Response',
    giverName: 'Dr. Nina Alvarez',
    giverBusinessId: 'biz-city-hospital',
    briefing:
      'A high-speed pileup outside Velocity Fuel left emergency supplies stranded across town. Head to Central Valley Medical, pick up the trauma kit, and rush it to Solstice Grand Hotel.',
    type: 'emergency_rush',
    targetX: -446,
    targetZ: -120,
    targetLabel: 'Solstice Grand Hotel (Coastal Hwy)',
    rewardTokens: 450,
    zoneId: 'coastal-highway',
  },
  {
    id: 'story-02-precinct-patrol',
    title: 'Precinct Pursuit Test',
    giverName: 'Capt. Raymond Reyes',
    giverBusinessId: 'biz-city-police',
    briefing:
      'Street syndicates have been racing off the west expressway ramp. Report in from Downtown Precinct, trigger a high-speed pursuit, or evade the heat to test patrol response times.',
    type: 'evade_wanted',
    targetX: -24,
    targetZ: -435,
    targetLabel: 'Redline Metro Precinct (Neon City)',
    rewardTokens: 520,
    zoneId: 'neon-city',
  },
  {
    id: 'story-03-runway-express',
    title: 'Tarmac Flight Transfer',
    giverName: 'Capt. Elena Brooks',
    giverBusinessId: 'biz-des-airport',
    briefing:
      'An unmarked cargo charter just touched down at Red Mesa Regional Airfield. Meet Ground Ops by the steel hangar and deliver priority telemetry parts across the desert floor.',
    type: 'reach_zone',
    targetX: 245,
    targetZ: 220,
    targetLabel: 'Red Mesa Airfield Hangar (Desert)',
    rewardTokens: 580,
    zoneId: 'desert',
  },
  {
    id: 'story-04-timber-rescue',
    title: 'Station 7 Brush Fire',
    giverName: 'Chief Marcus Bell',
    giverBusinessId: 'biz-city-fire',
    briefing:
      'Lightning sparked brush near Pinecrest Ridge. Deploy from Station 7 Fire Dept up the mountain switchbacks to Pinecrest Alpine Lodge before the weather turns.',
    type: 'reach_zone',
    targetX: 436,
    targetZ: -102,
    targetLabel: 'Pinecrest Alpine Lodge (Mountain Pass)',
    rewardTokens: 640,
    zoneId: 'mountain-pass',
  },
  {
    id: 'story-05-summit-apex',
    title: 'Summit Crown Run',
    giverName: 'Devon Cole',
    giverBusinessId: 'biz-city-tuning',
    briefing:
      'All district garages recognize your name. Drive to the highest elevation at Suncrest Summit in Snow Peaks and claim the Valley Crown.',
    type: 'reach_zone',
    targetX: 288,
    targetZ: -392,
    targetLabel: 'Suncrest Summit (Snow Peaks)',
    rewardTokens: 850,
    zoneId: 'snow-peaks',
  },
];
