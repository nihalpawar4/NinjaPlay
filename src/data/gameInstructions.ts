import { GameId } from '../types/game';

export type TutorialDiagramId =
  | 'bingo_tap'
  | 'bingo_lines'
  | 'bingo_twists'
  | 'stack_drop'
  | 'stack_seesaw'
  | 'stack_goal'
  | 'glow_loop'
  | 'glow_cut'
  | 'glow_dash'
  | 'monsoon_hop'
  | 'monsoon_gust'
  | 'monsoon_finish'
  | 'marble_flick'
  | 'marble_knock'
  | 'marble_ring';

export interface GameInstructionStep {
  num: '01' | '02' | '03';
  title: string;
  description: string;
  diagram: TutorialDiagramId;
}

export interface GameInstructionGuide {
  gameId: GameId;
  badgeLabel: string;
  ctaLabel: string;
  steps: [GameInstructionStep, GameInstructionStep, GameInstructionStep];
}

export const TUTORIAL_SEEN_STORAGE_KEY = 'ninjaplay_tutorial_seen_v1';

export const GAME_INSTRUCTIONS: Record<GameId, GameInstructionGuide> = {
  glowtrails: {
    gameId: 'glowtrails',
    badgeLabel: 'GLOW TRAILS',
    ctaLabel: 'GOT IT • PLAY',
    steps: [
      {
        num: '01',
        title: 'STEER & LOOP',
        description:
          'Glide outside your home zone and return cleanly to enclose glowing territory.',
        diagram: 'glow_loop',
      },
      {
        num: '02',
        title: 'CUT RIVAL TRAILS',
        description:
          'Cross exposed enemy ribbon trails to eliminate rivals and claim bonus space.',
        diagram: 'glow_cut',
      },
      {
        num: '03',
        title: 'USE DASH & VORTEX',
        description:
          'Trigger Dash or ride golden vortex pads to escape danger and hit the target %.',
        diagram: 'glow_dash',
      },
    ],
  },
  bingo25: {
    gameId: 'bingo25',
    badgeLabel: 'BINGO 25',
    ctaLabel: 'GOT IT • PLAY',
    steps: [
      {
        num: '01',
        title: 'TAP & CALL NUMBERS',
        description:
          'Select any open tile on your 5x5 stone board and hit Call before your turn timer expires.',
        diagram: 'bingo_tap',
      },
      {
        num: '02',
        title: 'COMPLETE 5 LINES',
        description:
          'Match numbers called by rivals too — form 5 rows, columns, or diagonals first to win.',
        diagram: 'bingo_lines',
      },
      {
        num: '03',
        title: 'PLAY AROUND TWISTS',
        description:
          'Grab emerald Bonus Gem tiles, trigger Double Calls, or plan around Locked Center rounds.',
        diagram: 'bingo_twists',
      },
    ],
  },
  stackstorm: {
    gameId: 'stackstorm',
    badgeLabel: 'STACK STORM',
    ctaLabel: 'GOT IT • PLAY',
    steps: [
      {
        num: '01',
        title: 'AIM, TILT & DROP',
        description:
          'Drag across the sky to align the piece, tap Rotate if needed, and release or tap to drop.',
        diagram: 'stack_drop',
      },
      {
        num: '02',
        title: 'BALANCE THE SEESAW',
        description:
          'Offset weights evenly on both sides of the curved temple beam to survive heavy wind gusts.',
        diagram: 'stack_seesaw',
      },
      {
        num: '03',
        title: 'HOLD TARGET HEIGHT',
        description:
          'Push the stack past the dashed emerald height line and keep it steady for 2.2s to win.',
        diagram: 'stack_goal',
      },
    ],
  },
  monsoonlane: {
    gameId: 'monsoonlane',
    badgeLabel: 'MONSOON LANE',
    ctaLabel: 'GOT IT • PLAY',
    steps: [
      {
        num: '01',
        title: 'HOP SUNLIT STONES',
        description:
          'Time your jumps across mossy courtyard flagstones while avoiding deep monsoon puddles.',
        diagram: 'monsoon_hop',
      },
      {
        num: '02',
        title: 'CATCH KITE GUSTS',
        description:
          'Ride rising breeze currents to vault across multi-lane obstacles without breaking stride.',
        diagram: 'monsoon_gust',
      },
      {
        num: '03',
        title: 'REACH TEMPLE GATE',
        description:
          'Maintain speed multipliers and cross the golden finish banner before rival runners.',
        diagram: 'monsoon_finish',
      },
    ],
  },
  marblerush: {
    gameId: 'marblerush',
    badgeLabel: 'MARBLE RUSH',
    ctaLabel: 'GOT IT • PLAY',
    steps: [
      {
        num: '01',
        title: 'PULL BACK & FLICK',
        description:
          'Drag back from your jade orb to set launch power and bank clean angle shots.',
        diagram: 'marble_flick',
      },
      {
        num: '02',
        title: 'KNOCK RIVALS OUT',
        description:
          'Collide with rival marbles at high speed to send them tumbling off the stone arena.',
        diagram: 'marble_knock',
      },
      {
        num: '03',
        title: 'OWN THE INNER RING',
        description:
          'Be the last ninja marble standing inside the temple sanctum as the floor shrinks.',
        diagram: 'marble_ring',
      },
    ],
  },
};

export function hasSeenTutorial(gameId: GameId): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return true;
    const raw = window.localStorage.getItem(TUTORIAL_SEEN_STORAGE_KEY);
    if (!raw) return false;
    const map = JSON.parse(raw) as Record<string, boolean>;
    return Boolean(map?.[gameId]);
  } catch {
    return false;
  }
}

export function markTutorialSeen(gameId: GameId): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const raw = window.localStorage.getItem(TUTORIAL_SEEN_STORAGE_KEY);
    const map: Record<string, boolean> = raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    map[gameId] = true;
    window.localStorage.setItem(TUTORIAL_SEEN_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}
