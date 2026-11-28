import { DAILY_REWARDS, MISSIONS } from '../data/gameData';
import { CharacterId, MissionDef, SaveData } from '../types/game';

const STORAGE_KEY = 'goat_surfers_save_v1';

export function createDefaultSave(): SaveData {
  return {
    coins: 200,
    highScore: 0,
    bestDistance: 0,
    totalRuns: 0,
    totalCoinsCollected: 0,
    totalJumps: 0,
    totalEscapes: 0,
    reached10k: false,
    giveawayEntry: null,
    hasSeenIntro: false,
    unlockedCharacters: {
      goat: true,
      messi: false,
      ronaldo: false,
      speed: false,
    },
    equippedCharacter: 'goat',
    ownedItems: ['skin_default', 'hat_none', 'board_carpet', 'trail_none'],
    equippedSkin: 'skin_default',
    equippedHat: 'hat_none',
    equippedSurfboard: 'board_carpet',
    equippedTrail: 'trail_none',
    surfboardStock: 3,
    powerupLevels: {
      magnet: 1,
      shield: 1,
      boost: 1,
      multiplier: 1,
    },
    claimedMissions: [],
    dailyLastClaimDayKey: null,
    dailyStreak: 0,
    settings: {
      sfxEnabled: true,
      musicEnabled: true,
      voiceEnabled: true,
      sfxVolume: 0.85,
      musicVolume: 0.7,
      voiceVolume: 0.95,
      shadowsEnabled: true,
      swipeSensitivity: 'normal',
      skipIntro: false,
      devMode: false,
    },
  };
}

export function loadSaveData(): SaveData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultSave();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const defaults = createDefaultSave();
    return {
      ...defaults,
      ...parsed,
      unlockedCharacters: {
        ...defaults.unlockedCharacters,
        ...(parsed.unlockedCharacters || {}),
        goat: true,
      },
      powerupLevels: {
        ...defaults.powerupLevels,
        ...(parsed.powerupLevels || {}),
      },
      settings: {
        ...defaults.settings,
        ...(parsed.settings || {}),
      },
      ownedItems: Array.from(new Set([...defaults.ownedItems, ...(parsed.ownedItems || [])])),
      claimedMissions: parsed.claimedMissions || [],
    };
  } catch {
    return createDefaultSave();
  }
}

export function saveGameData(data: SaveData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors in private browsing
  }
}

export function getTodayKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

export function canClaimDailyReward(save: SaveData): boolean {
  return save.dailyLastClaimDayKey !== getTodayKey();
}

export function getNextDailyRewardIndex(save: SaveData): number {
  return save.dailyStreak % DAILY_REWARDS.length;
}

export function getMissionProgress(mission: MissionDef, save: SaveData): number {
  switch (mission.metric) {
    case 'coins':
      return save.totalCoinsCollected;
    case 'jumps':
      return save.totalJumps;
    case 'bestDistance':
      return Math.floor(save.bestDistance);
    case 'escapes':
      return save.totalEscapes;
    case 'reach10k':
      return save.reached10k ? 1 : 0;
  }
}

export function getUnclaimedMissionCount(save: SaveData): number {
  return MISSIONS.filter(
    (m) => !save.claimedMissions.includes(m.id) && getMissionProgress(m, save) >= m.target
  ).length;
}

export function isCharacterUnlocked(save: SaveData, id: CharacterId): boolean {
  return id === 'goat' || Boolean(save.unlockedCharacters[id]);
}
