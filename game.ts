export type CharacterId = 'goat' | 'messi' | 'ronaldo' | 'speed';

export type GamePhase = 'intro' | 'menu' | 'playing' | 'paused' | 'event10k' | 'gameover';

export type IdleReaction = 'look' | 'scratch' | 'scream' | 'dance' | 'stare';

export type ShopCategory = 'skins' | 'hats' | 'surfboards' | 'trails' | 'powerups';

export type PowerupType = 'magnet' | 'shield' | 'boost';

export interface CharacterConfig {
  id: CharacterId;
  name: string;
  subtitle: string;
  tagline: string;
  lockReason: string;
  specialPreviewName: string;
  specialPreviewDesc: string;
  accentColor: string;
  badgeColor: string;
  freeByDefault: boolean;
}

export interface GiveawayEntry {
  ticketId: string;
  name: string;
  email: string;
  edition: 'PS5 Disc + GTA 6' | 'PS5 Digital + GTA 6';
  socialHandle?: string;
  submittedAt: string;
}

export interface ShopItem {
  id: string;
  category: Exclude<ShopCategory, 'powerups'>;
  name: string;
  description: string;
  price: number;
  colorHex: string;
  secondaryHex?: string;
}

export interface PowerupUpgradeConfig {
  id: PowerupType | 'multiplier';
  name: string;
  description: string;
  maxLevel: number;
  basePrice: number;
  priceStep: number;
}

export interface MissionDef {
  id: string;
  title: string;
  description: string;
  target: number;
  rewardCoins: number;
  metric: 'coins' | 'jumps' | 'bestDistance' | 'escapes' | 'reach10k';
}

export interface DailyRewardDef {
  day: number;
  label: string;
  coins: number;
  surfboards: number;
  unlockItemId?: string;
}

export interface GameSettings {
  sfxEnabled: boolean;
  musicEnabled: boolean;
  voiceEnabled: boolean;
  sfxVolume: number; // 0..1
  musicVolume: number; // 0..1
  voiceVolume: number; // 0..1
  shadowsEnabled: boolean;
  swipeSensitivity: 'normal' | 'high';
  skipIntro: boolean;
  devMode: boolean;
}

export interface SaveData {
  coins: number;
  highScore: number;
  bestDistance: number;
  totalRuns: number;
  totalCoinsCollected: number;
  totalJumps: number;
  totalEscapes: number;
  reached10k: boolean;
  giveawayEntry: GiveawayEntry | null;
  hasSeenIntro: boolean;
  unlockedCharacters: Record<CharacterId, boolean>;
  equippedCharacter: CharacterId;
  ownedItems: string[];
  equippedSkin: string;
  equippedHat: string;
  equippedSurfboard: string;
  equippedTrail: string;
  surfboardStock: number;
  powerupLevels: {
    magnet: number;
    shield: number;
    boost: number;
    multiplier: number;
  };
  claimedMissions: string[];
  dailyLastClaimDayKey: string | null;
  dailyStreak: number;
  settings: GameSettings;
}

export type Event10kStage =
  | 'inactive'
  | 'slowdown'
  | 'reveal'
  | 'cop_cameo'
  | 'celebrate'
  | 'signup';

export type IntroStage =
  | 'sleeping'
  | 'steal'
  | 'chase'
  | 'train_jump'
  | 'logo_pose';

export interface HudSnapshot {
  phase: GamePhase;
  introStage: IntroStage;
  introShowLogo: boolean;
  distance: number;
  score: number;
  runCoins: number;
  multiplier: number;
  speed: number;
  magnetTime: number;
  magnetMax: number;
  shieldActive: boolean;
  shieldTime: number;
  shieldMax: number;
  boostTime: number;
  boostMax: number;
  surfboardTime: number;
  surfboardMax: number;
  copProximity: number;
  copSpeech: string | null;
  charReplySpeech: string | null;
  stumbleWarning: boolean;
  event10kStage: Event10kStage;
  event10kSpeaker: string | null;
  event10kSubtitle: string | null;
  showPrizeSignup: boolean;
  runJumps: number;
  runEscapes: number;
  crashReason: string;
  newHighScore: boolean;
  canReviveWithAd: boolean;
}
