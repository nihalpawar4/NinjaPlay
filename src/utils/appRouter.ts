import { GameId, MainTabId, ScreenId } from '../types/game';

export type ParsedAppRoute =
  | { kind: 'landing' }
  | { kind: 'home' }
  | { kind: 'trials' }
  | { kind: 'games' }
  | { kind: 'rewards' }
  | { kind: 'ranks' }
  | { kind: 'map'; gameId: GameId }
  | { kind: 'spin' }
  | { kind: 'room'; roomCode?: string }
  | { kind: 'auth' };

const VALID_GAME_IDS: readonly GameId[] = [
  'monsoonlane',
  'bingo25',
  'marblerush',
  'stackstorm',
  'glowtrails',
];

export function isValidGameId(value: string | undefined | null): value is GameId {
  return Boolean(value && (VALID_GAME_IDS as readonly string[]).includes(value));
}

export function normalizePathname(pathname: string): string {
  const trimmed = (pathname || '/').trim().replace(/\/+$/, '');
  return trimmed === '' ? '/' : trimmed;
}

/**
 * Parses window pathname + search into a typed route descriptor.
 * Paths under /app/... (or ?play=1 / standalone PWA) never resolve to LandingPage.
 */
export function parseAppLocation(
  pathname: string,
  search = '',
  isStandalone = false
): ParsedAppRoute {
  const clean = normalizePathname(pathname);
  const params = new URLSearchParams(search || '');
  const directPlay = params.get('play') === '1' || params.get('source') === 'pwa';

  if (clean === '/') {
    return directPlay || isStandalone ? { kind: 'home' } : { kind: 'landing' };
  }

  if (clean === '/app' || clean === '/app/home') return { kind: 'home' };
  if (clean === '/app/trials') return { kind: 'trials' };
  if (clean === '/app/games') return { kind: 'games' };
  if (clean === '/app/rewards') return { kind: 'rewards' };
  if (clean === '/app/ranks') return { kind: 'ranks' };
  if (clean === '/app/spin') return { kind: 'spin' };
  if (clean === '/app/auth') return { kind: 'auth' };

  if (clean === '/app/map' || clean.startsWith('/app/map/')) {
    const rawId = clean.slice('/app/map/'.length).split('/')[0]?.toLowerCase();
    return { kind: 'map', gameId: isValidGameId(rawId) ? rawId : 'bingo25' };
  }

  if (clean === '/app/room' || clean.startsWith('/app/room/')) {
    const rawCode = clean.slice('/app/room/'.length).split('/')[0]?.trim().toUpperCase();
    return rawCode && /^[A-Z0-9]{4,10}$/.test(rawCode)
      ? { kind: 'room', roomCode: rawCode }
      : { kind: 'room' };
  }

  if (clean.startsWith('/app')) {
    return { kind: 'home' };
  }

  return directPlay || isStandalone ? { kind: 'home' } : { kind: 'landing' };
}

export function routeToPath(route: ParsedAppRoute): string {
  switch (route.kind) {
    case 'landing':
      return '/';
    case 'home':
      return '/app/home';
    case 'trials':
      return '/app/trials';
    case 'games':
      return '/app/games';
    case 'rewards':
      return '/app/rewards';
    case 'ranks':
      return '/app/ranks';
    case 'map':
      return `/app/map/${route.gameId}`;
    case 'spin':
      return '/app/spin';
    case 'room':
      return route.roomCode ? `/app/room/${route.roomCode}` : '/app/room';
    case 'auth':
      return '/app/auth';
  }
}

export function tabToRoute(tab: MainTabId): ParsedAppRoute {
  switch (tab) {
    case 'home':
      return { kind: 'home' };
    case 'trials':
      return { kind: 'trials' };
    case 'games':
      return { kind: 'games' };
    case 'rewards':
      return { kind: 'rewards' };
    case 'ranks':
      return { kind: 'ranks' };
  }
}

export function screenToRoute(
  screen: ScreenId,
  selectedGame: GameId,
  roomCode?: string | null,
  showDailySpin = false
): ParsedAppRoute {
  if (showDailySpin) return { kind: 'spin' };
  switch (screen) {
    case 'landing':
      return { kind: 'landing' };
    case 'auth':
    case 'nickname':
      return { kind: 'auth' };
    case 'trials':
      return { kind: 'trials' };
    case 'games':
      return { kind: 'games' };
    case 'rewards':
      return { kind: 'rewards' };
    case 'ranks':
      return { kind: 'ranks' };
    case 'map':
      return { kind: 'map', gameId: selectedGame };
    case 'lobby':
      return roomCode ? { kind: 'room', roomCode } : { kind: 'room' };
    case 'playing':
      return { kind: 'map', gameId: selectedGame };
    case 'home':
    case 'splash':
    default:
      return { kind: 'home' };
  }
}

export function syncBrowserUrl(
  route: ParsedAppRoute,
  mode: 'push' | 'replace' = 'push'
): void {
  if (typeof window === 'undefined' || !window.history) return;
  const targetPath = routeToPath(route);
  const currentPath = normalizePathname(window.location.pathname);
  const hasSearch = Boolean(window.location.search);

  if (currentPath === targetPath && !hasSearch) return;
  if (mode === 'push' && currentPath !== targetPath) {
    window.history.pushState({ ninjaplayRoute: targetPath }, '', targetPath);
  } else {
    window.history.replaceState({ ninjaplayRoute: targetPath }, '', targetPath);
  }
}
