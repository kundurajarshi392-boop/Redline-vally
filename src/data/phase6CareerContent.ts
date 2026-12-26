import { DifficultyLevel, TrackLayoutId, WeatherType } from '../types/game';

export interface CareerEventDef {
  id: string;
  bitIndex: number;
  trackId: TrackLayoutId;
  name: string;
  subtitle: string;
  weather: WeatherType;
  timeOfDay: number;
  laps: number;
  difficulty: DifficultyLevel;
  recommendedPi: number;
  firstClearBonus: number;
}

export const REGIONAL_CAREER_EVENTS: CareerEventDef[] = [
  {
    id: 'evt-suncrest-cup',
    bitIndex: 0,
    trackId: 'canyon',
    name: 'Suncrest Valley Cup',
    subtitle: 'Clear afternoon opener across Suncrest Canyon',
    weather: 'sunny',
    timeOfDay: 14.5,
    laps: 3,
    difficulty: 'club',
    recommendedPi: 380,
    firstClearBonus: 250,
  },
  {
    id: 'evt-solstice-dusk',
    bitIndex: 1,
    trackId: 'coastal',
    name: 'Solstice Sunset Sprint',
    subtitle: 'Golden coastal shadows and high-speed waterfront bends',
    weather: 'cloudy',
    timeOfDay: 18.2,
    laps: 3,
    difficulty: 'pro',
    recommendedPi: 460,
    firstClearBonus: 320,
  },
  {
    id: 'evt-pinecrest-fog',
    bitIndex: 2,
    trackId: 'alpine',
    name: 'Pinecrest Mist Touge',
    subtitle: 'Low-visibility morning fog on alpine mountain switchbacks',
    weather: 'fog',
    timeOfDay: 7.25,
    laps: 3,
    difficulty: 'pro',
    recommendedPi: 520,
    firstClearBonus: 380,
  },
  {
    id: 'evt-midnight-storm',
    bitIndex: 3,
    trackId: 'coastal',
    name: 'Midnight Bay Downpour',
    subtitle: 'Wet bayway grip challenge under coastal storm lightning',
    weather: 'thunderstorm',
    timeOfDay: 22.75,
    laps: 3,
    difficulty: 'pro',
    recommendedPi: 580,
    firstClearBonus: 440,
  },
  {
    id: 'evt-mesa-sandstorm',
    bitIndex: 4,
    trackId: 'canyon',
    name: 'Red Mesa Dust Bowl',
    subtitle: 'Heavy canyon crosswinds and amber dust haze',
    weather: 'dust-storm',
    timeOfDay: 17.75,
    laps: 3,
    difficulty: 'ace',
    recommendedPi: 650,
    firstClearBonus: 520,
  },
  {
    id: 'evt-apex-finale',
    bitIndex: 5,
    trackId: 'alpine',
    name: 'Redline Apex Finale',
    subtitle: 'Endurance night snowfall championship on Timbercrest Loop',
    weather: 'snow',
    timeOfDay: 21.5,
    laps: 5,
    difficulty: 'ace',
    recommendedPi: 720,
    firstClearBonus: 600,
  },
];

export function isCareerEventCleared(careerMask: number | undefined, bitIndex: number): boolean {
  const mask = Math.max(0, Math.floor(careerMask ?? 0));
  return (mask & (1 << bitIndex)) !== 0;
}

export function countClearedCareerEvents(careerMask: number | undefined): number {
  let count = 0;
  for (const evt of REGIONAL_CAREER_EVENTS) {
    if (isCareerEventCleared(careerMask, evt.bitIndex)) count++;
  }
  return count;
}
