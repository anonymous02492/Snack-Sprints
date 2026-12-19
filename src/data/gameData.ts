import { PlayerProgress, RacerConfig, RacerId, TrackConfig, TrackId, UpgradeLevels } from '../types/game';

export const RACERS: RacerConfig[] = [
  {
    id: 'burger',
    name: 'Turbo Burger',
    tagline: 'Double-patty balanced street champion',
    accentColor: '#EA580C',
    secondaryColor: '#FACC15',
    speedStat: 8,
    accelStat: 8,
    handlingStat: 8,
  },
  {
    id: 'pizza',
    name: 'Pepperoni Slice',
    tagline: 'Wedge-shaped top-speed flyer',
    accentColor: '#DC2626',
    secondaryColor: '#FDE047',
    speedStat: 10,
    accelStat: 7,
    handlingStat: 7,
  },
  {
    id: 'sausage',
    name: 'Rocket Sausage',
    tagline: 'Mustard-jet acceleration rocket',
    accentColor: '#B45309',
    secondaryColor: '#F59E0B',
    speedStat: 8,
    accelStat: 10,
    handlingStat: 6,
  },
  {
    id: 'taco',
    name: 'Speedy Taco',
    tagline: 'Crunchy cornering & nimble lane swaps',
    accentColor: '#16A34A',
    secondaryColor: '#FBBF24',
    speedStat: 7,
    accelStat: 8,
    handlingStat: 10,
  },
  {
    id: 'donut',
    name: 'Glazed Donut',
    tagline: 'Sprinkle-powered turbo momentum',
    accentColor: '#DB2777',
    secondaryColor: '#F472B6',
    speedStat: 8,
    accelStat: 9,
    handlingStat: 8,
  },
  {
    id: 'sushi',
    name: 'Nitro Sushi',
    tagline: 'Wasabi-boosted precision cruiser',
    accentColor: '#0D9488',
    secondaryColor: '#FB7185',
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
    previewImage: '/src/assets/images/track_diner_counter_1797099832555.jpg',
    skyTop: '#FEF3C7',
    skyBottom: '#FDE68A',
    roadColor: '#FFFBEB',
    roadPatternColor: '#FEE2E2',
    curbPrimary: '#DC2626',
    curbSecondary: '#FFFFFF',
    laneDividerColor: 'rgba(180, 83, 9, 0.25)',
    hazardNames: ['Ketchup Puddles', 'Rolling Forks'],
    rewardBonus: 15,
  },
  {
    id: 'picnic',
    name: 'Picnic Meadow',
    subtitle: 'Gingham cloth, sunny breeze & ice cubes',
    difficulty: 'Medium',
    lengthMeters: 3000,
    previewImage: '/src/assets/images/track_picnic_meadow_1797099833901.jpg',
    skyTop: '#7DD3FC',
    skyBottom: '#E0F2FE',
    roadColor: '#FFF1F2',
    roadPatternColor: '#FDA4AF',
    curbPrimary: '#16A34A',
    curbSecondary: '#FEF08A',
    laneDividerColor: 'rgba(225, 29, 72, 0.28)',
    hazardNames: ['Melting Ice Cubes', 'Ketchup Puddles'],
    rewardBonus: 25,
  },
  {
    id: 'midnight',
    name: 'Midnight Kitchen',
    subtitle: 'Dark slate marble, chili jets & tight dodging',
    difficulty: 'Fast',
    lengthMeters: 3600,
    previewImage: '/src/assets/images/track_midnight_kitchen_1797099834130.jpg',
    skyTop: '#0F172A',
    skyBottom: '#1E293B',
    roadColor: '#334155',
    roadPatternColor: '#1E293B',
    curbPrimary: '#F59E0B',
    curbSecondary: '#0F172A',
    laneDividerColor: 'rgba(248, 250, 252, 0.22)',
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
