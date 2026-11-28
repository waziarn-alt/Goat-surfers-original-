import {
  CharacterConfig,
  CharacterId,
  DailyRewardDef,
  MissionDef,
  PowerupUpgradeConfig,
  ShopItem,
} from '../types/game';

export const PORTRAIT_URLS: Record<CharacterId | 'cop', string> = {
  goat: '/src/assets/images/face_goat_1795840959685.jpg',
  messi: '/src/assets/images/cartoon_striker_blue_1795846980950.jpg',
  ronaldo: '/src/assets/images/cartoon_striker_red_1795846979803.jpg',
  speed: '/src/assets/images/cartoon_streamer_orange_1795846980526.jpg',
  cop: '/src/assets/images/face_cop_1795840955044.jpg',
};

export const CHARACTERS: CharacterConfig[] = [
  {
    id: 'goat',
    name: 'Bakra Bhai',
    subtitle: 'Original Chaotic Goat',
    tagline: 'Zero brakes. Maximum bleat. Certified sandwich thief.',
    lockReason: 'Free and ready to cause traffic jams!',
    specialPreviewName: 'Superstar Bleat & Groove',
    specialPreviewDesc: 'Breaks the 4th wall, screams at passing rickshaws, and dances.',
    accentColor: '#f59e0b',
    badgeColor: '#fef3c7',
    freeByDefault: true,
  },
  {
    id: 'messi',
    name: 'Leo "El Cabra"',
    subtitle: 'Football Magician',
    tagline: 'Dribbles past auto-rickshaws like they are defenders.',
    lockReason: 'Currently stuck arguing with a street goat about who the real G.O.A.T. is.',
    specialPreviewName: 'Golden Keepy-Uppy Flex',
    specialPreviewDesc: 'Juggles a golden ball mid-air before striking a trophy pose.',
    accentColor: '#38bdf8',
    badgeColor: '#e0f2fe',
    freeByDefault: false,
  },
  {
    id: 'ronaldo',
    name: 'Cris "SIUUU-perstar"',
    subtitle: 'Aerial Goal Machine',
    tagline: 'Jumps 4 meters over buses just to shout SUIIIII in mid-air.',
    lockReason: 'Refuses to run unless at least 40 cameras are filming his calves.',
    specialPreviewName: '180° Mid-Air Celebration',
    specialPreviewDesc: 'Leaps, spins 180 degrees, and lands in maximum dramatic stance.',
    accentColor: '#ef4444',
    badgeColor: '#fee2e2',
    freeByDefault: false,
  },
  {
    id: 'speed',
    name: 'iShowZoom',
    subtitle: 'Hyperactive Chaos Streamer',
    tagline: 'Runs at 200% volume. Barks back at chasing police.',
    lockReason: 'Temporarily banned from 3 metro stations for barking at auto-rickshaws.',
    specialPreviewName: 'Turbo Backflip Chaos',
    specialPreviewDesc: 'Vibrates with pure energy, barks, backflips, and screams.',
    accentColor: '#f97316',
    badgeColor: '#ffedd5',
    freeByDefault: false,
  },
];

export const SHOP_ITEMS: ShopItem[] = [
  {
    id: 'skin_default',
    category: 'skins',
    name: 'Street Classic',
    description: 'Original signature outfit ready for chaotic street surfing.',
    price: 0,
    colorHex: '#f8fafc',
    secondaryHex: '#f59e0b',
  },
  {
    id: 'skin_gold',
    category: 'skins',
    name: '24K Golden Drip',
    description: 'Blinding solid-gold street coat for flex-level running.',
    price: 450,
    colorHex: '#fbbf24',
    secondaryHex: '#b45309',
  },
  {
    id: 'skin_royal',
    category: 'skins',
    name: 'Royal Sherwani',
    description: 'Emerald and crimson wedding-season royalty.',
    price: 700,
    colorHex: '#059669',
    secondaryHex: '#e11d48',
  },
  {
    id: 'skin_cyber',
    category: 'skins',
    name: 'Midnight Neon',
    description: 'Obsidian street armor with electric cyan trim.',
    price: 950,
    colorHex: '#0f172a',
    secondaryHex: '#06b6d4',
  },
  {
    id: 'hat_none',
    category: 'hats',
    name: 'No Hat',
    description: 'Let the horns, hair, or headphones breathe.',
    price: 0,
    colorHex: '#64748b',
  },
  {
    id: 'hat_turban',
    category: 'hats',
    name: 'Maharaja Turban',
    description: 'Saffron & gold royal pagri with a jewel pin.',
    price: 250,
    colorHex: '#f97316',
    secondaryHex: '#fde047',
  },
  {
    id: 'hat_propeller',
    category: 'hats',
    name: 'Spinny Propeller Cap',
    description: 'Scientifically proven to add +100% comedy.',
    price: 350,
    colorHex: '#3b82f6',
    secondaryHex: '#ef4444',
  },
  {
    id: 'hat_crown',
    category: 'hats',
    name: 'G.O.A.T. Crown',
    description: 'Heavy gold crown for certified street legends.',
    price: 650,
    colorHex: '#eab308',
    secondaryHex: '#ef4444',
  },
  {
    id: 'hat_cone',
    category: 'hats',
    name: 'Traffic Cone',
    description: 'Borrowed directly from Inspector Chacha’s roadblock.',
    price: 400,
    colorHex: '#ea580c',
    secondaryHex: '#f8fafc',
  },
  {
    id: 'board_carpet',
    category: 'surfboards',
    name: 'Masala Hover-Carpet',
    description: 'Ornate crimson & gold woven street surfer.',
    price: 0,
    colorHex: '#dc2626',
    secondaryHex: '#fbbf24',
  },
  {
    id: 'board_rickshaw',
    category: 'surfboards',
    name: 'Turbo Rickshaw Deck',
    description: 'Emerald & yellow CNG-inspired hoverboard.',
    price: 400,
    colorHex: '#16a34a',
    secondaryHex: '#facc15',
  },
  {
    id: 'board_rocket',
    category: 'surfboards',
    name: 'Tandoor Thruster',
    description: 'Sleek chrome rocket sled with fiery orange fins.',
    price: 750,
    colorHex: '#f97316',
    secondaryHex: '#e2e8f0',
  },
  {
    id: 'board_shark',
    category: 'surfboards',
    name: 'Beach Shark Fin',
    description: 'Electric cyan surfboard built for 10,000m beach vibes.',
    price: 1100,
    colorHex: '#06b6d4',
    secondaryHex: '#1e293b',
  },
  {
    id: 'trail_none',
    category: 'trails',
    name: 'Dust Cloud',
    description: 'Classic street dust kicks.',
    price: 0,
    colorHex: '#cbd5e1',
  },
  {
    id: 'trail_gold',
    category: 'trails',
    name: 'Coin Sparkles',
    description: 'Leave shimmering golden sparks in your wake.',
    price: 350,
    colorHex: '#fbbf24',
  },
  {
    id: 'trail_fire',
    category: 'trails',
    name: 'Spicy Chili Flame',
    description: 'Blazing orange-red street heat trail.',
    price: 600,
    colorHex: '#ef4444',
  },
  {
    id: 'trail_rainbow',
    category: 'trails',
    name: 'Bazaar Bunting',
    description: 'Vibrant festive color bursts on every stride.',
    price: 850,
    colorHex: '#ec4899',
  },
];

export const POWERUP_UPGRADES: PowerupUpgradeConfig[] = [
  {
    id: 'magnet',
    name: 'Coin Magnet',
    description: 'Extends coin magnet attraction duration (+2s per level).',
    maxLevel: 5,
    basePrice: 150,
    priceStep: 150,
  },
  {
    id: 'shield',
    name: 'Chai Forcefield',
    description: 'Extends shield protection duration (+2.5s per level).',
    maxLevel: 5,
    basePrice: 180,
    priceStep: 160,
  },
  {
    id: 'boost',
    name: 'Masala Rocket Boost',
    description: 'Extends supersonic speed boost flight (+1.5s per level).',
    maxLevel: 5,
    basePrice: 220,
    priceStep: 180,
  },
  {
    id: 'multiplier',
    name: 'Score Multiplier',
    description: 'Boosts base run score multiplier (+1x per level).',
    maxLevel: 5,
    basePrice: 250,
    priceStep: 220,
  },
];

export const MISSIONS: MissionDef[] = [
  {
    id: 'm_coins_500',
    title: 'Pocket Full of Rupees',
    description: 'Collect 500 coins across all runs.',
    target: 500,
    rewardCoins: 250,
    metric: 'coins',
  },
  {
    id: 'm_jumps_20',
    title: 'Mountain Goat Hops',
    description: 'Jump over 20 obstacles.',
    target: 20,
    rewardCoins: 180,
    metric: 'jumps',
  },
  {
    id: 'm_dist_2000',
    title: 'Bazaar Marathon',
    description: 'Reach 2,000 meters in a single run.',
    target: 2000,
    rewardCoins: 400,
    metric: 'bestDistance',
  },
  {
    id: 'm_escape_cop',
    title: 'Leave Him Wheezing',
    description: 'Escape Inspector Chacha after a stumble.',
    target: 1,
    rewardCoins: 300,
    metric: 'escapes',
  },
  {
    id: 'm_reach_10k',
    title: 'PS5 & GTA 6 Prize Vault',
    description: 'Reach 10,000 meters to unlock the Grand Prize Draw sign-up.',
    target: 1,
    rewardCoins: 1500,
    metric: 'reach10k',
  },
];

export const DAILY_REWARDS: DailyRewardDef[] = [
  { day: 1, label: 'Starter Chai Fund', coins: 150, surfboards: 1 },
  { day: 2, label: 'Rickshaw Fare', coins: 250, surfboards: 2 },
  { day: 3, label: 'Traffic Cone Hat', coins: 300, surfboards: 1, unlockItemId: 'hat_cone' },
  { day: 4, label: 'Bazaar Jackpot', coins: 450, surfboards: 2 },
  { day: 5, label: 'Turbo Surf Pack', coins: 600, surfboards: 4 },
  { day: 6, label: 'Chili Flame Trail', coins: 750, surfboards: 3, unlockItemId: 'trail_fire' },
  { day: 7, label: 'G.O.A.T. Treasury', coins: 1500, surfboards: 5 },
];

// 10+ Hilarious Original Police Officer Voice Lines
export const OFFICER_LINES: string[] = [
  'STOP! THAT SANDWICH HAD EXTRA CHEESE!',
  'MY KNEES ARE FILING FOR DIVORCE!',
  'WAIT! WHO TAUGHT A GOAT HOW TO SURF?!',
  'SLOW DOWN! I JUST ATE FULL BIRYANI!',
  'WHY ARE YOU FASTER THAN THE CITY BUS?!',
  'MY WIFE THINKS I AM AT DESK DUTY!',
  'I AM TOO ROUND FOR THIS CARDIO!',
  'HOLD ON! MY LEFT SHOE JUST LEFT ME!',
  'CALL AN AMBULANCE! NO, CALL A TAXI!',
  'I QUIT! KEEP THE STOLEN LUNCH!',
];

// Character-Specific Hilarious Replies to Police Officer Lines
export const CHARACTER_COP_REPLIES: Record<CharacterId, Record<string, string[]>> = {
  goat: {
    'MY KNEES ARE FINISHED!': [
      'Skill issue, Inspector! Eat a vegetable!',
      'Should have stretched before chasing a goat!',
    ],
    'STOP! THAT SANDWICH HAD EXTRA CHEESE!': [
      'Maaaa! Extra cheese tastes like pure victory!',
      'Five-second rule, Officer! It is mine now!',
    ],
    default: [
      'Free cardio, Uncle! You can thank me later!',
      'Catch these hooves, Inspector!',
      'No brakes on this masala goat! Baaaa!',
    ],
  },
  ronaldo: {
    'MY KNEES ARE FINISHED!': [
      'SUIIIII! Try doing ten thousand squats!',
      'My calves are powered by pure greatness!',
    ],
    'STOP! THAT SANDWICH HAD EXTRA CHEESE!': [
      'I only eat boiled chicken and SUIIIII!',
      'Look at my aerodynamics, Inspector!',
    ],
    default: [
      'SUIIIII! Even the city bus cannot mark me!',
      'Do not blink, Officer! Ask for my autograph later!',
    ],
  },
  messi: {
    'MY KNEES ARE FINISHED!': [
      'Bro, honestly just retire and watch football.',
      'Take a water break, boss. Seriously.',
    ],
    'STOP! THAT SANDWICH HAD EXTRA CHEESE!': [
      'Relax, I only stole the ball, not your lunch.',
      'Clean dribble past the baton, sorry!',
    ],
    default: [
      'I already nutmegged three rickshaws, Uncle.',
      'Call a taxi, Inspector. My GPS says goodbye.',
    ],
  },
  speed: {
    'MY KNEES ARE FINISHED!': [
      'CHAT! THIS COP JUST SAID HIS KNEES QUIT!',
      'YOU NEED MORE SPEED BRO! WOOF WOOF!',
    ],
    'STOP! THAT SANDWICH HAD EXTRA CHEESE!': [
      'BRO SAID EXTRA CHEESE! NOOOOO WAY!',
      'WHAT?! I AM NOT EVEN THE GOAT!',
    ],
    default: [
      "LET'S GOOOO! MY STREAM IS GOING NUCLEAR!",
      'WHY ARE YOU CHASING ME?! HELP! WOOF!',
    ],
  },
};

export interface Prize10kScript {
  revealLine: string;
  celebrateLine: string;
  copLine: string;
}

export const PRIZE_10K_SCRIPTS: Record<CharacterId, Prize10kScript> = {
  goat: {
    revealLine: 'Maaaa! A brand new PS5 AND GTA 6?! Forget the sandwich!',
    celebrateLine: 'Catch me in Vice City, Inspector! Baaaa!',
    copLine: 'HOLD ON! IF YOU WIN THAT PS5 CAN I PLAY PLAYER TWO?!',
  },
  ronaldo: {
    revealLine: 'SUIIIII! A PS5 and GTA 6?! Put it straight in my trophy cabinet!',
    celebrateLine: 'Ten thousand meters! Even the console wants my autograph!',
    copLine: 'WAIT! MY KNEES RETIRED FOR THIS?! LET ME SIGN UP TOO!',
  },
  messi: {
    revealLine: 'Ooh, a PS5 and GTA 6? Now that is a real trophy.',
    celebrateLine: 'Clean dribble to ten thousand meters. Pass me the controller!',
    copLine: 'BOSS! DO NOT FORGET WHO CHASED YOU ALL THE WAY HERE!',
  },
  speed: {
    revealLine: 'YO CHAT!! TEN THOUSAND METERS! PS5 AND GTA 6?! NOOOO WAY!!',
    celebrateLine: 'LET US GOOOOO! SIGN ME UP RIGHT NOW CHAT!!',
    copLine: 'STOP BARKING AND SAVE ONE CONTROLLER FOR INSPECTOR CHACHA!',
  },
};
