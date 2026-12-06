import React from 'react';
import {
  ActiveTrialContext,
  GameId,
  GameMeta,
  GameRoom,
  PlayerProgress,
  RivalModeConfig,
  RoomFormat,
  UpcomingWorldMeta,
} from '../types/game';

export interface GameComponentProps {
  gameId: GameId;
  level: number;
  progress: PlayerProgress;
  room?: GameRoom | null;
  trialContext?: ActiveTrialContext | null;
  rivalMode?: RivalModeConfig | null;
  onExit: () => void;
  onSwitchRival?: () => void;
  onPlayVsBot?: (gameId: GameId, level: number) => void;
  onCreateNewRoom?: (gameId: GameId, level: number, roomFormat?: RoomFormat) => void;
  onReturnToLobby?: (room: GameRoom) => void;
  onWinLevel: (result: {
    gameId: GameId;
    level: number;
    stars: number;
    gemsEarned: number;
    linesCompleted: number;
    bestHeightM?: number;
    bestTerritoryPct?: number;
    bestTimeSec?: number;
    matchId?: string;
    rivalId?: string;
  }) => void;
  onTrialComplete?: (result: {
    won: boolean;
    stars: number;
    gemsEarned: number;
    elapsedSec?: number;
    metricValue?: number;
    matchId: string;
  }) => void;
  onProgressTick?: (
    type: 'calls' | 'lines' | 'matches',
    amount: number,
    consolationGems?: number,
    matchId?: string
  ) => void;
  onSelectNextLevel: (nextLevel: number) => void;
}

export const GAMES_CATALOG: GameMeta[] = [
  {
    id: 'monsoonlane',
    name: 'Monsoon Lane',
    shortName: 'Monsoon Lane',
    tagline: 'Hop across sunlit temple steps, boats & rescue kites',
    mode: 'both',
    playablePhase: 1,
    accentColor: '#38BDF8',
    chapterName: '1. Monsoon Lane',
  },
  {
    id: 'bingo25',
    name: 'Bingo 25',
    shortName: 'Bingo 25',
    tagline: 'Tactical 5x5 line races against clever animal ninjas',
    mode: 'both',
    playablePhase: 1,
    accentColor: '#FFC933',
    chapterName: '1. Monsoon Lane',
  },
  {
    id: 'marblerush',
    name: 'Marble Rush',
    shortName: 'Marble Rush',
    tagline: 'Carve rapid courtyard wood tracks with boost gems',
    mode: 'both',
    playablePhase: 1,
    accentColor: '#EF4444',
    chapterName: '3. Marble Garden',
  },
  {
    id: 'stackstorm',
    name: 'Stack Storm',
    shortName: 'Stack Storm',
    tagline: 'Balance pagoda blocks & giant fruits under gusting winds',
    mode: 'both',
    playablePhase: 1,
    accentColor: '#22C55E',
    chapterName: '2. Stack Rooftop',
  },
  {
    id: 'glowtrails',
    name: 'Glow Trails',
    shortName: 'Glow Trails',
    tagline: 'Trace luminous firefly paths through moonlit arenas',
    mode: 'both',
    playablePhase: 1,
    accentColor: '#C6FF00',
    chapterName: '4. Glow Arena',
  },
];

export const UPCOMING_WORLDS: UpcomingWorldMeta[] = [
  {
    id: 'frostbound',
    name: 'Frostbound Odyssey',
    genre: 'Ice Survival Co-op',
    tagline: 'Scale frozen peaks, manage hearth embers, and guide your squad across shimmering glacial bridges.',
    bannerImage: '/assets/games/frostbound.webp',
    accentColor: '#38BDF8',
    steps: [
      {
        title: 'KINDLE HEARTH BRAZIERS',
        detail: 'Light amber temple beacons along frozen cliff paths to thaw squad warmth meters.',
      },
      {
        title: 'TETHER GLACIAL CROSSINGS',
        detail: 'Anchor rope lines across swaying ice chasms and pull teammates safely over gusts.',
      },
      {
        title: 'SUMMIT THE CITADEL',
        detail: 'Reach the frost-crowned temple peak before blizzards extinguish your final ember.',
      },
    ],
  },
  {
    id: 'sanctumsprint',
    name: 'Sanctum Sprint',
    genre: 'Rooftop Parkour',
    tagline: 'Chain rhythmic lantern hooks and roof-to-roof vaults across twilight temple skylines at blazing speed.',
    bannerImage: '/assets/games/sanctumsprint.webp',
    accentColor: '#F59E0B',
    steps: [
      {
        title: 'VAULT PAGODA EAVES',
        detail: 'Time double-leaps along wet twilight slate tiles to build unbroken momentum chains.',
      },
      {
        title: 'HOOK GOLDEN LANTERNS',
        detail: 'Grapple swinging paper lanterns mid-air to skip deep courtyard drops cleanly.',
      },
      {
        title: 'BEAT SHADOW RECORDS',
        detail: 'Trigger sprint slipstreams cleanly to clear dusk shrines inside par gold times.',
      },
    ],
  },
  {
    id: 'cloudburst',
    name: 'Cloudburst Rescue',
    genre: 'Monsoon Logistics',
    tagline: 'Direct wind currents, raise storm levees, and rescue drifting kites across emerald valleys.',
    bannerImage: '/assets/games/cloudburst.webp',
    accentColor: '#10B981',
    steps: [
      {
        title: 'DIVERT TERRACE STREAMS',
        detail: 'Rotate bamboo sluice gates quickly to shield lower courtyard shrines from rising water.',
      },
      {
        title: 'GUIDE DRIFTING KITES',
        detail: 'Catch swirling monsoon updrafts to steer stranded kites home to lantern towers.',
      },
      {
        title: 'HOLD THE VALLEY LINE',
        detail: 'Coordinate levee shields across squall waves to protect every terrace lantern.',
      },
    ],
  },
  {
    id: 'lifelinerapids',
    name: 'Lifeline Rapids',
    genre: 'Whitewater Rescue',
    tagline: 'Steer tethered bamboo rafts through carved jungle canyons and dodge jagged river whirlpools.',
    bannerImage: '/assets/games/lifelinerapids.webp',
    accentColor: '#34D399',
    steps: [
      {
        title: 'CARVE THROUGH CURRENTS',
        detail: 'Paddle left or right across emerald cascades while balancing fragile bamboo rafts.',
      },
      {
        title: 'COLLECT JADE BUOYS',
        detail: 'Scoop luminous rescue buoys in canyon bends to repair hull integrity mid-run.',
      },
      {
        title: 'RIDE CANYON LOCKS',
        detail: 'Hit calm brass-lit eddy gates cleanly while dodging swirling moss whirlpools.',
      },
    ],
  },
  {
    id: 'skyforgesiege',
    name: 'Skyforge Siege',
    genre: 'Citadel Defense',
    tagline: 'Fortify floating golden sky-bastions and repel relentless tempest waves from cloud-bridge approaches.',
    bannerImage: '/assets/games/skyforgesiege.webp',
    accentColor: '#FBBF24',
    steps: [
      {
        title: 'FORGE RUNE BASTIONS',
        detail: 'Raise brass rune turrets across suspended cloud bridges before approaching waves.',
      },
      {
        title: 'SYNC ANVIL VOLLEYS',
        detail: 'Chain molten pulse blasts between neighboring sky islands to hold the gate.',
      },
      {
        title: 'DEFEND THE SKY CORE',
        detail: 'Keep the floating citadel hearth lit through every grand sunset tempest surge.',
      },
    ],
  },
];

export const LAZY_GAME_MODULES: Record<
  GameId,
  React.LazyExoticComponent<React.ComponentType<GameComponentProps>>
> = {
  bingo25: React.lazy(() => import('./bingo25/Bingo25Game')),
  monsoonlane: React.lazy(() => import('./monsoonlane/MonsoonLaneGame')),
  marblerush: React.lazy(() => import('./marblerush/MarbleRushGame')),
  stackstorm: React.lazy(() => import('./stackstorm/StackStormGame')),
  glowtrails: React.lazy(() => import('./glowtrails/GlowTrailsGame')),
};
