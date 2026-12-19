import { PlayerProgress, RacerConfig, RacerId, TrackConfig, TrackId, UpgradeLevels } from '../types/game';

export const RACERS: RacerConfig[] = [
  {
    id: 'burger',
    name: 'Turbo Burger',
    tagline: 'Double-patty balanced street champion',
    accentColor: '#D1495B',
    secondaryColor: '#EDAE49',
    speedStat: 8,
    accelStat: 8,
    handlingStat: 8,
  },
  {
    id: 'pizza',
    name: 'Pepperoni Slice',
    tagline: 'Wedge-shaped top-speed flyer',
    accentColor: '#B83648',
    secondaryColor: '#EDAE49',
    speedStat: 10,
    accelStat: 7,
    handlingStat: 7,
  },
  {
    id: 'sausage',
    name: 'Rocket Sausage',
    tagline: 'Mustard-jet acceleration rocket',
    accentColor: '#9C5B21',
    secondaryColor: '#EDAE49',
    speedStat: 8,
    accelStat: 10,
    handlingStat: 6,
  },
  {
    id: 'taco',
    name: 'Speedy Taco',
    tagline: 'Crunchy cornering & nimble lane swaps',
    accentColor: '#6A994E',
    secondaryColor: '#EDAE49',
    speedStat: 7,
    accelStat: 8,
    handlingStat: 10,
  },
  {
    id: 'donut',
    name: 'Glazed Donut',
    tagline: 'Sprinkle-powered turbo momentum',
    accentColor: '#D1495B',
    secondaryColor: '#F2E8CF',
    speedStat: 8,
    accelStat: 9,
    handlingStat: 8,
  },
  {
    id: 'sushi',
    name: 'Nitro Sushi',
    tagline: 'Wasabi-boosted precision cruiser',
    accentColor: '#386641',
    secondaryColor: '#D1495B',
    speedStat: 9,
    accelStat: 8,
    handlingStat: 9,
  },
];

export const TRACKS: TrackConfig[] = [
  {
    id: 'diner',
    name: 'Diner Countertop',
    subtitle: 'Checkered tiles, hotplates & ketchup spills',
    difficulty: 'Easy',
    lengthMeters: 2400,
    previewImage: '/src/assets/images/track_diner_photo_1797679581884.jpg',
    skyTop: '#EDAE49',
    skyBottom: '#F2E8CF',
    roadColor: '#FAF4E4',
    roadPatternColor: '#EBD9C5',
    curbPrimary: '#D1495B',
    curbSecondary: '#F2E8CF',
    laneDividerColor: 'rgba(61, 43, 31, 0.25)',
    hazardNames: ['Ketchup Puddles', 'Rolling Forks'],
    rewardBonus: 15,
  },
  {
    id: 'picnic',
    name: 'Picnic Meadow',
    subtitle: 'Gingham cloth, sunny breeze & ice cubes',
    difficulty: 'Medium',
    lengthMeters: 3000,
    previewImage: '/src/assets/images/track_picnic_photo_1797679582580.jpg',
    skyTop: '#6A994E',
    skyBottom: '#E5DFC4',
    roadColor: '#F7EFE0',
    roadPatternColor: '#E7B6BC',
    curbPrimary: '#386641',
    curbSecondary: '#EDAE49',
    laneDividerColor: 'rgba(209, 73, 91, 0.30)',
    hazardNames: ['Melting Ice Cubes', 'Ketchup Puddles'],
    rewardBonus: 25,
  },
  {
    id: 'midnight',
    name: 'Midnight Kitchen',
    subtitle: 'Dark espresso slate, chili jets & tight dodging',
    difficulty: 'Fast',
    lengthMeters: 3600,
    previewImage: '/src/assets/images/track_midnight_photo_1797679583554.jpg',
    skyTop: '#261B14',
    skyBottom: '#3D2B1F',
    roadColor: '#4A382C',
    roadPatternColor: '#3D2B1F',
    curbPrimary: '#EDAE49',
    curbSecondary: '#386641',
    laneDividerColor: 'rgba(242, 232, 207, 0.26)',
    hazardNames: ['Slick Ice Cubes', 'Rolling Forks', 'Sauce Spills'],
    rewardBonus: 40,
  },
];

export const UPGRADE_INFO: {
  key: keyof UpgradeLevels;
  label: string;
  description: string;
  costs: number[];
}[] = [
  {
    key: 'engine',
    label: 'Grill Engine',
    description: 'Increases top cruising speed across every track.',
    costs: [20, 40, 70, 110],
  },
  {
    key: 'turbo',
    label: 'Hot Sauce Tank',
    description: 'Extends turbo flame duration and boost surge power.',
    costs: [20, 40, 70, 110],
  },
  {
    key: 'handling',
    label: 'Crisp Tires',
    description: 'Faster lane steering and quicker recovery from spills.',
    costs: [15, 35, 65, 100],
  },
];

const STORAGE_KEY = 'snack_sprint_progress_v1';

export const DEFAULT_PROGRESS: PlayerProgress = {
  coins: 30,
  racesCompleted: 0,
  wins: 0,
  bestTimes: {},
  upgrades: {
    engine: 0,
    turbo: 0,
    handling: 0,
  },
  selectedRacer: 'burger',
  selectedTrack: 'diner',
  soundMuted: false,
};

export function loadProgress(): PlayerProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PROGRESS;
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
    return {
      ...DEFAULT_PROGRESS,
      ...parsed,
      upgrades: {
        ...DEFAULT_PROGRESS.upgrades,
        ...(parsed.upgrades ?? {}),
      },
      bestTimes: {
        ...(parsed.bestTimes ?? {}),
      },
    };
  } catch {
    return DEFAULT_PROGRESS;
  }
}

export function saveProgress(progress: PlayerProgress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export function getRacerById(id: RacerId): RacerConfig {
  return RACERS.find((r) => r.id === id) ?? RACERS[0];
}

export function getTrackById(id: TrackId): TrackConfig {
  return TRACKS.find((t) => t.id === id) ?? TRACKS[0];
}

export function formatRaceTime(ms: number): string {
  const clamped = Math.max(0, ms);
  const totalSeconds = clamped / 1000;
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.floor(totalSeconds % 60);
  const hundredths = Math.floor((clamped % 1000) / 10);
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  const hh = String(hundredths).padStart(2, '0');
  return `${mm}:${ss}.${hh}`;
}
