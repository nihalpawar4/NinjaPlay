export type AuthGateStatus = 'checking' | 'signed_out' | 'needs_profile' | 'ready';

export type GameId =
  | 'monsoonlane'
  | 'bingo25'
  | 'marblerush'
  | 'stackstorm'
  | 'glowtrails';

export type UpcomingGameId =
  | 'frostbound'
  | 'sanctumsprint'
  | 'cloudburst'
  | 'lifelinerapids'
  | 'skyforgesiege';

export interface UpcomingWorldMeta {
  id: UpcomingGameId;
  name: string;
  genre: string;
  tagline: string;
  bannerImage: string;
  accentColor: string;
  steps: Array<{ title: string; detail: string }>;
}

export type AvatarId =
  | 'rabbit'
  | 'fox'
  | 'cat'
  | 'owl'
  | 'bear'
  | 'parrot';

export type HeroId =
  | 'kaze'
  | 'sora'
  | 'arjun'
  | 'mira'
  | 'vayu'
  | 'zara';

export type PetId =
  | 'rabbit'
  | 'fox'
  | 'cat'
  | 'owl'
  | 'bear'
  | 'tiger';

export type ThemeId =
  | 'sunlit-courtyard'
  | 'emerald-jungle'
  | 'twilight-lanterns'
  | 'obsidian-stealth';

export type ScreenId =
  | 'landing'
  | 'splash'
  | 'auth'
  | 'nickname'
  | 'home'
  | 'trials'
  | 'games'
  | 'map'
  | 'rewards'
  | 'ranks'
  | 'lobby'
  | 'playing';

export type MainTabId = 'home' | 'trials' | 'games' | 'rewards' | 'ranks';

export type RivalId = 'piku' | 'roko' | 'kaizen';

export type RivalBadgeColor = 'emerald' | 'amber' | 'ruby';

export interface RivalChallengerMeta {
  id: RivalId;
  name: string;
  tier: 'EASY' | 'INTERMEDIATE' | 'HARD';
  badgeColor: RivalBadgeColor;
  portrait: string;
  avatarId: AvatarId;
  tagline: string;
  skillFactor: number;
  gemReward: number;
}

export interface RivalModeConfig {
  rivalId: RivalId;
  name: string;
  portrait: string;
  skillFactor: number;
  gemReward: number;
}

export type RoomFormat = 'ffa' | 'team_2v2';
export type RoomTeamId = 'gold' | 'emerald';

export interface RivalBountySpec {
  id: string;
  rivalName: string;
  avatarId: AvatarId;
  gameId: GameId;
  level: number;
  targetDesc: string;
  targetMetric: number;
  stakeGems: number;
  rewardGems: number;
}

export interface TrialsDailyState {
  dateKey: string;
  gauntletStage: number; // 1..5
  gauntletLives: number; // 0..3
  gauntletRetryCount: number;
  gauntletCompletedToday: boolean;
  claimedBountyIds: string[];
}

export type ActiveTrialContext =
  | {
      mode: 'gauntlet';
      runId: string;
      stageIndex: number; // 1..5
      gameId: GameId;
      level: number;
      targetDesc: string;
      targetMetric?: number;
    }
  | {
      mode: 'bounty';
      runId: string;
      bountyId: string;
      rivalName: string;
      avatarId: AvatarId;
      gameId: GameId;
      level: number;
      targetDesc: string;
      targetMetric: number;
      stakeGems: number;
      rewardGems: number;
    };

export type BoxTier = 'paper' | 'jade' | 'solar' | 'royal' | 'mythic';

export interface LevelTwistSpec {
  id: string;
  title: string;
  badgeText: string;
  description: string;
  secondaryTwist?: {
    id: string;
    title: string;
    description: string;
  };
  params: Record<string, number | boolean>;
}

export type BingoTwist =
  | 'Classic'
  | 'Speed Blitz'
  | 'Double Call'
  | 'Locked Center'
  | 'Frozen Center'
  | 'Quick 3'
  | 'Bonus Gem Tiles';

export type StackStormMode = 'solo' | 'coop' | 'versus';

export type StackStormPieceId =
  | 'redBrick'
  | 'oakBeam'
  | 'riverStone'
  | 'tinCan'
  | 'mustardMug'
  | 'slateBlock'
  | 'watermelon'
  | 'oakLBlock';

export type StackStormTwist =
  | 'Calm Courtyard'
  | 'Monsoon Gusts'
  | 'Heavy Stones'
  | 'Fruit Frenzy'
  | 'Narrow Plank'
  | 'Slippery Tins';

export interface StackStormLevel {
  level: number;
  seed: number;
  chapter: number;
  chapterTitle: string;
  difficulty: number;
  isBossLevel: boolean;
  difficultyTier: number;
  activeTwist: LevelTwistSpec;
  targetHeightM: number;
  pieceLimit: number;
  seesawStiffness: number;
  plankWidthRatio: number;
  windMaxKmh: number;
  windCycleMs: number;
  frictionScale: number;
  massScale: number;
  twist: StackStormTwist;
  pieceSequence: StackStormPieceId[];
  botCount: number;
  botSkill: number;
  gemReward: number;
}

export interface StackStormDropRecord {
  id: string;
  pieceId: StackStormPieceId;
  playerId: string;
  xNorm: number;
  angleDeg: number;
  droppedAt: number;
}

export interface StackStormParticipantState {
  id: string;
  name: string;
  avatarId: AvatarId;
  isHuman: boolean;
  isBot: boolean;
  bestHeightM: number;
  dropsCount: number;
  eliminated?: boolean;
}

export interface StackStormMatchState {
  matchId: string;
  mode: StackStormMode;
  level: number;
  seed: number;
  startedAt?: number;
  targetHeightM: number;
  twist: StackStormTwist;
  currentPieceIndex: number;
  turnIndex: number;
  currentTurnIndex?: number;
  currentTurnUid?: string;
  turnOrder?: string[];
  turnStartedAt: number;
  turnDeadline?: number;
  drops: StackStormDropRecord[];
  participants: StackStormParticipantState[];
  scores?: Record<string, number>;
  status: 'active' | 'stabilizing' | 'won' | 'collapsed';
  winnerId: string | null;
  bestHeightM: number;
}

export type GlowTrailsTwist =
  | 'Lantern Courtyard'
  | 'Speed Surge'
  | 'Twin Pillars'
  | 'Hunter Swarm'
  | 'Golden Crown Zone'
  | 'Blitz Capture';

export type MonsoonLaneTwist =
  | 'Sunlit Steps'
  | 'Paper Boat Crossing'
  | 'Seesaw Vault'
  | 'Monsoon Breeze'
  | 'Golden Coin Rush'
  | 'Rooftop Relay';

export type MarbleRushTwist =
  | 'Marigold Aqueduct'
  | 'Water Vortex Express'
  | 'Bamboo Shortcuts'
  | 'Steep Plunge'
  | 'Temple Slalom'
  | 'Grand Garden Cup';

export interface MarbleControlPoint {
  x: number;
  y: number;
  z: number;
  bankingRad: number;
  unguarded: boolean;
}

export interface MarbleVortexSpec {
  id: string;
  sNorm: number;
  dCenter: number;
  radiusNorm: number;
}

export interface MarbleShortcutSpec {
  id: string;
  startSNorm: number;
  endSNorm: number;
  side: 1 | -1;
}

export interface MarbleGemSpec {
  id: string;
  sNorm: number;
  d: number;
}

export interface MarbleObstacleSpec {
  id: string;
  sNorm: number;
  d: number;
  radiusM: number;
}

export interface MarbleRushLevel {
  level: number;
  seed: number;
  chapter: number;
  chapterTitle: string;
  difficulty: number;
  isBossLevel: boolean;
  difficultyTier: number;
  activeTwist: LevelTwistSpec;
  twist: MarbleRushTwist;
  laps: number;
  trackLengthM: number;
  trackWidthM: number;
  curveIntensity: number;
  elevationRange: number;
  boostFunnelCount: number;
  shortcutBridgeCount: number;
  unguardedRatio: number;
  obstacleCount: number;
  bollardSlalomAmp: number;
  aiSkill: number;
  controlPoints: MarbleControlPoint[];
  vortexes: MarbleVortexSpec[];
  shortcuts: MarbleShortcutSpec[];
  gems: MarbleGemSpec[];
  obstacles: MarbleObstacleSpec[];
  gemReward: number;
}

export interface MarblePlayerPacket {
  playerId: string;
  name: string;
  avatarId: AvatarId;
  colorIdx: number;
  s: number;
  d: number;
  y: number;
  speed: number;
  boosting: boolean;
  lap: number;
  finished: boolean;
  finishTimeSec?: number;
  updatedAt: number;
}

export interface MarbleRushMatchState {
  matchId: string;
  level: number;
  seed: number;
  twist: MarbleRushTwist;
  laps: number;
  startedAt: number;
  packets: Record<string, MarblePlayerPacket>;
  participants: Array<{
    id: string;
    name: string;
    avatarId: AvatarId;
    isHuman: boolean;
    isBot: boolean;
    colorIdx: number;
  }>;
  scores?: Record<string, number>;
  finishOrder?: string[];
  winnerId: string | null;
  status: 'active' | 'finished';
}

export type MonsoonPlatformKind = 'stone' | 'terracotta' | 'crumble' | 'summit';

export interface MonsoonPlatformSpec {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: MonsoonPlatformKind;
}

export interface MonsoonSeesawSpec {
  id: string;
  cx: number;
  cy: number;
  width: number;
}

export interface MonsoonPuddleSpec {
  id: string;
  left: number;
  right: number;
  surfaceY: number;
}

export interface MonsoonBoatSpec {
  id: string;
  puddleLeft: number;
  puddleRight: number;
  y: number;
  w: number;
  startX: number;
  speed: number;
}

export interface MonsoonCoinSpec {
  id: string;
  x: number;
  y: number;
  value: number;
}

export interface MonsoonKiteSpec {
  id: string;
  x: number;
  y: number;
  colorVariant: 'gold_rose' | 'emerald_gold' | 'violet_sun';
}

export interface MonsoonLaneLevel {
  level: number;
  seed: number;
  chapter: number;
  chapterTitle: string;
  difficulty: number;
  isBossLevel: boolean;
  difficultyTier: number;
  activeTwist: LevelTwistSpec;
  twist: MonsoonLaneTwist;
  timeLimitSec: number;
  windGustStrength: number;
  crumbleDelaySec: number;
  crumbleRespawnSec: number;
  courseWidth: number;
  courseTopY: number;
  groundY: number;
  spawnX: number;
  spawnY: number;
  platforms: MonsoonPlatformSpec[];
  seesaws: MonsoonSeesawSpec[];
  puddles: MonsoonPuddleSpec[];
  boats: MonsoonBoatSpec[];
  coins: MonsoonCoinSpec[];
  kites: MonsoonKiteSpec[];
  gemReward: number;
}

export interface MonsoonPlayerPacket {
  playerId: string;
  name: string;
  heroId: HeroId;
  avatarId: AvatarId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  kitesRescued: number;
  totalKites: number;
  coinsCollected: number;
  progressPct: number;
  finished: boolean;
  updatedAt: number;
}

export interface MonsoonLaneMatchState {
  matchId: string;
  level: number;
  seed: number;
  twist: MonsoonLaneTwist;
  timeLimitSec: number;
  startedAt: number;
  packets: Record<string, MonsoonPlayerPacket>;
  scores?: Record<string, number>;
  finishOrder?: string[];
  winnerId: string | null;
  status: 'active' | 'finished';
}

export interface GlowObstacleRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface GlowSpeedPad {
  x: number;
  y: number;
  radiusCells: number;
}

export interface GlowTrailsLevel {
  level: number;
  seed: number;
  chapter: number;
  chapterTitle: string;
  difficulty: number;
  isBossLevel: boolean;
  difficultyTier: number;
  activeTwist: LevelTwistSpec;
  targetPercent: number;
  durationSec: number;
  botCount: number;
  botAggression: number;
  dashCooldownSec: number;
  livesCount: number;
  bonusGemsOnClear: number;
  obstacles: GlowObstacleRect[];
  speedPads: GlowSpeedPad[];
  twist: GlowTrailsTwist;
  gemReward: number;
}

export interface GlowSpiritPacket {
  playerId: string;
  name: string;
  avatarId: AvatarId;
  colorIdx: number;
  x: number;
  y: number;
  angle: number;
  dashing: boolean;
  territoryPct: number;
  alive: boolean;
}

export interface GlowTrailsMatchState {
  matchId: string;
  level: number;
  seed: number;
  twist: GlowTrailsTwist;
  targetPercent: number;
  durationSec: number;
  startedAt: number;
  packets: Record<string, GlowSpiritPacket>;
  participants: Array<{
    id: string;
    name: string;
    avatarId: AvatarId;
    isHuman: boolean;
    isBot: boolean;
    colorIdx: number;
  }>;
  scores?: Record<string, number>;
  winnerId: string | null;
  status: 'active' | 'finished';
}

export interface GameMeta {
  id: GameId;
  name: string;
  shortName: string;
  tagline: string;
  mode: 'solo' | 'friends' | 'both';
  playablePhase: 1 | 2;
  accentColor: string;
  chapterName: string;
}

export interface ProceduralLevel {
  gameId: GameId;
  level: number;
  seed: number;
  chapter: number;
  chapterTitle: string;
  difficulty: number;
  isBossLevel: boolean;
  difficultyTier: number;
  activeTwist: LevelTwistSpec;
  turnSeconds: number;
  targetLinesNeeded: number;
  botCount: number;
  botIQ: number;
  twist: BingoTwist;
  gemReward: number;
  bonusGemNumbers: number[];
}

export type PlayPassType = 'none' | 'welcome_trial' | 'day' | 'week';

export interface PlayPassData {
  type: PlayPassType;
  startedAt: number;
  expiresAt: number;
  trialUsed: boolean;
  trialExpiredHandled: boolean;
}

export interface DailyQuest {
  id: string;
  title: string;
  description: string;
  target: number;
  progress: number;
  gemReward: number;
  claimed: boolean;
  type: 'matches' | 'lines' | 'calls' | 'spin' | 'boxes';
}

export interface PlayerProgress {
  playerId: string;
  playerName: string;
  avatarId: AvatarId;
  unlockedAvatars: AvatarId[];
  equippedHero: HeroId;
  unlockedHeroes: HeroId[];
  equippedPet: PetId;
  unlockedPets: PetId[];
  unlockedThemes: ThemeId[];
  activeTheme: ThemeId;
  gems: number;
  level: number;
  wins: number;
  totalMatches: number;
  streakDay: number;
  lastStreakClaimDate: string | null;
  lastDailyBoxAt?: number;
  lastFreeSpinAt: number;
  luckySpinCount?: number;
  soundMuted: boolean;
  gameLevels: Record<GameId, number>;
  levelStars: Record<string, number>;
  claimedMilestones: number[];
  quests: DailyQuest[];
  questsDate: string;
  stackStormWins?: number;
  stackStormBestHeightM?: number;
  glowTrailsWins?: number;
  glowTrailsBestPct?: number;
  monsoonLaneWins?: number;
  monsoonLaneBestKites?: number;
  marbleRushWins?: number;
  marbleRushBestTimeSec?: number;
  shards?: Record<string, number>;
  trials?: TrialsDailyState;
  email?: string | null;
  authProvider?: 'email' | 'google' | string;
  wishlist?: Record<string, boolean>;
  playPass?: PlayPassData;
  permanentHeroes?: HeroId[];
  permanentPets?: PetId[];
  permanentThemes?: ThemeId[];
}

export interface OnlinePlayer {
  id: string;
  uid?: string;
  name: string;
  nickname?: string;
  avatarId: AvatarId;
  heroId?: HeroId;
  petId?: PetId;
  equippedHero?: HeroId;
  equippedPet?: PetId;
  level: number;
  wins: number;
  totalWins?: number;
  gamesPlayed?: number;
  gems: number;
  status: 'Home Hub' | 'In Lobby' | 'Bingo 25' | 'Stack Storm' | 'Glow Trails' | 'Monsoon Lane' | 'Marble Rush' | 'World Map' | 'Rewards';
  favoriteGame: GameId;
  isSelf?: boolean;
  lastSeen: number;
  updatedAt?: number;
  stackStormWins?: number;
  stackStormBestHeightM?: number;
  glowTrailsWins?: number;
  glowTrailsBestPct?: number;
  monsoonLaneWins?: number;
  monsoonLaneBestKites?: number;
  marbleRushWins?: number;
  marbleRushBestTimeSec?: number;
  shards?: Record<string, number>;
  trials?: TrialsDailyState;
  email?: string | null;
  authProvider?: 'email' | 'google' | string;
  wishlist?: Record<string, boolean>;
  hasPlayPass?: boolean;
  hasActivePass?: boolean;
  playPassType?: PlayPassType;
  online?: boolean;
  lastActiveAt?: number;
}

export interface RoomParticipant {
  id: string;
  uid?: string;
  name: string;
  nickname?: string;
  avatarId: AvatarId;
  heroId?: HeroId;
  petId?: PetId;
  level: number;
  ready: boolean;
  isHost: boolean;
  isBot?: boolean;
  team?: RoomTeamId;
  joinedAt?: number;
  connected?: boolean;
  isBotControlled?: boolean;
  leftAt?: number;
  rejoinedAt?: number;
}

export interface RoomRematchState {
  requestId: string;
  requestedByUid: string;
  requestedByName: string;
  status: 'pending' | 'accepted' | 'rejected';
  reason: 'none' | 'declined' | 'left' | 'timeout';
  rejectedByName: string;
  responses: Record<string, 'accepted' | 'rejected'>;
  createdAt: number;
  expiresAt: number;
}

export interface ActiveMatchRecovery {
  roomCode: string;
  gameId: GameId;
  gameTitle: string;
  mode: 'ffa' | 'team';
  level: number;
  updatedAt: number;
}

export interface BingoParticipantState {
  id: string;
  name: string;
  avatarId: AvatarId;
  portraitSrc?: string;
  isHuman: boolean;
  isBot: boolean;
  board: number[];
  linesCount: number;
  completedLineIndices: number[];
}

export interface BingoMatchState {
  matchId: string;
  level: number;
  seed?: number;
  startedAt?: number;
  twist: BingoTwist;
  turnSeconds: number;
  targetLinesNeeded?: number;
  frozenUnlocked?: boolean;
  calledNumbers: number[];
  turnIndex: number;
  currentTurnIndex?: number;
  currentTurnUid?: string;
  turnOrder?: string[];
  turnStartedAt: number;
  turnDeadline?: number;
  doubleCallRemaining: number;
  bonusGemNumbers: number[];
  lockedCenterNumber: number | null;
  participants: BingoParticipantState[];
  players?: Record<string, { score?: number; linesCount?: number; ready?: boolean }>;
  winners?: string[];
  winnerId: string | null;
  lastCalledBy?: string;
  lastCalledByUid?: string;
  lastCalledNumber?: number;
  calledNumberColors?: Record<string, string>;
}

export interface GameRoom {
  code: string;
  hostId: string;
  hostUid?: string;
  gameId: GameId;
  gameMode?: StackStormMode;
  roomFormat?: RoomFormat;
  mode?: 'ffa' | 'team';
  level: number;
  status: 'waiting' | 'starting' | 'playing' | 'finished' | 'abandoned';
  countdownStartedAt?: number | null;
  launchAt?: number | null;
  players: RoomParticipant[];
  rematch?: RoomRematchState | null;
  matchRound?: number;
  matchState?: BingoMatchState;
  stackStormMatch?: StackStormMatchState;
  glowTrailsMatch?: GlowTrailsMatchState;
  monsoonLaneMatch?: MonsoonLaneMatchState;
  marbleRushMatch?: MarbleRushMatchState;
  createdAt?: number;
  updatedAt: number;
}

export interface RoomInvite {
  id: string;
  fromUid?: string;
  fromName: string;
  fromNickname?: string;
  fromAvatar: AvatarId;
  fromHeroId?: HeroId;
  roomCode: string;
  gameId: GameId;
  gameTitle?: string;
  mode?: 'ffa' | 'team';
  createdAt: number;
  expiresAt?: number;
}

export interface BoxRewardResult {
  tier: BoxTier;
  gemsEarned: number;
  unlockedAvatar?: AvatarId;
  unlockedHero?: HeroId;
  unlockedPet?: PetId;
  unlockedTheme?: ThemeId;
  shardReward?: {
    key: string;
    targetId: HeroId | PetId;
    targetType: 'hero' | 'pet';
    name: string;
    amount: number;
  };
  isJackpot?: boolean;
  label: string;
}
