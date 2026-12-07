import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import {
  ActiveMatchRecovery,
  ActiveTrialContext,
  AuthGateStatus,
  BoxRewardResult,
  BoxTier,
  GameId,
  GameRoom,
  HeroId,
  MainTabId,
  OnlinePlayer,
  PetId,
  PlayerProgress,
  RivalModeConfig,
  RoomFormat,
  RoomInvite,
  ScreenId,
} from './types/game';
import { LaunchModalTab } from './components/GameLaunchModal';
import { ThemeProvider, ScenicBackdrop } from './theme/ThemeProvider';
import { GameProvider, ProgressUpdater } from './context/GameContext';
import { AmbientAtmosphere, ParticleBurstProvider } from './components/ParticleBurst';
import { FlyingGemsProvider, useFlyingGems } from './components/FlyingGemsOverlay';
import { backend, createDefaultProgress } from './services/backend';
import {
  creditGems,
  debitGems,
  getGemBalance,
  setLedgerBalance,
} from './services/gemLedger';
import {
  applyPlayPassExpiration,
  isPlayPassActive,
  isWelcomeTrialActive,
  normalizePermanentHeroes,
  normalizePermanentPets,
  normalizePermanentThemes,
} from './services/playPassService';
import {
  LUCKY_SPIN_TARGET,
  STREAK_REWARDS,
  SpinWedge,
  advanceQuestProgress,
  canClaimDailyBox,
  canClaimStreakToday,
  getSpinCooldownRemainingMs,
  getTodayKey,
  pickRandomShardReward,
  rollDailyFreeBox,
} from './engine/rewardsEngine';
import {
  ForgeItemStatus,
  GAUNTLET_FINAL_GEMS,
  GAUNTLET_FINAL_SHARDS,
  GAUNTLET_RETRY_COST_GEMS,
  applyShardRewardToRecord,
  ensureDailyTrialsState,
  hasTrialsNotificationBadge,
} from './engine/trialsEngine';
import { LAZY_GAME_MODULES } from './games/registry';
import { toRivalModeConfig } from './data/rivals';
import { LandingPage } from './screens/LandingPage';
import { SplashLoader } from './screens/SplashLoader';
import { AuthScreen } from './screens/AuthScreen';
import { NicknameSetupScreen } from './screens/NicknameSetupScreen';
import { InstallAppModal } from './components/InstallAppModal';
import { isRunningStandaloneOrNative } from './hooks/usePwaInstall';
import { HomeHub, ShopModalTab } from './screens/HomeHub';
import { TrialsScreen } from './screens/TrialsScreen';
import { GamesHub } from './screens/GamesHub';
import { WorldMap } from './screens/WorldMap';
import { RewardsHub } from './screens/RewardsHub';
import { DailySpinScreen } from './screens/DailySpinScreen';
import { AppDrawer } from './components/AppDrawer';
import {
  DailyBoxPreviewSheet,
  DailyQuestsSheet,
  StreakSheet,
} from './components/RewardSheets';
import { FramelessUnboxingStage } from './components/FramelessUnboxingStage';
import { LiveRanks } from './screens/LiveRanks';
import { RoomLobby } from './screens/RoomLobby';
import { BottomNav } from './components/BottomNav';
import { ShopSettingsModal } from './components/ShopSettingsModal';
import { PlayPassModal, WelcomePassExpiredModal } from './components/PlayPassModal';
import { InviteToast } from './components/InviteToast';
import { GameErrorBoundary } from './components/GameErrorBoundary';
import { NinjaPlayLogo } from './assets/svg/NinjaPlayLogo';
import { isPlayerLiveOnline } from './services/presenceService';
import {
  ParsedAppRoute,
  parseAppLocation,
  screenToRoute,
  syncBrowserUrl,
  tabToRoute,
} from './utils/appRouter';
import { sfx } from './utils/sfx';

export function App() {
  return (
    <FlyingGemsProvider>
      <NinjaPlayAppShell />
    </FlyingGemsProvider>
  );
}

function resolveInitialBootState(): {
  initialRoute: ParsedAppRoute;
  initialScreen: ScreenId;
  shouldRestoreSession: boolean;
} {
  if (typeof window === 'undefined') {
    return { initialRoute: { kind: 'home' }, initialScreen: 'splash', shouldRestoreSession: true };
  }
  const initialRoute = parseAppLocation(
    window.location.pathname,
    window.location.search,
    isRunningStandaloneOrNative()
  );
  if (initialRoute.kind === 'landing') {
    return { initialRoute, initialScreen: 'landing', shouldRestoreSession: false };
  }
  return { initialRoute, initialScreen: 'splash', shouldRestoreSession: true };
}

function NinjaPlayAppShell() {
  const { reservePendingGems, clearPendingDelta } = useFlyingGems();
  const initialBootRef = useRef<ReturnType<typeof resolveInitialBootState> | null>(null);
  if (!initialBootRef.current) {
    initialBootRef.current = resolveInitialBootState();
  }
  const [screen, setScreen] = useState<ScreenId>(() => initialBootRef.current!.initialScreen);
  const [bootRestoring, setBootRestoring] = useState<boolean>(
    () => initialBootRef.current!.shouldRestoreSession
  );
  const bootRestoringRef = useRef<boolean>(bootRestoring);
  bootRestoringRef.current = bootRestoring;
  const intendedRouteRef = useRef<ParsedAppRoute>(
    initialBootRef.current.initialRoute.kind === 'landing' ||
      initialBootRef.current.initialRoute.kind === 'auth'
      ? { kind: 'home' }
      : initialBootRef.current.initialRoute
  );
  const [authGate, setAuthGate] = useState<{
    status: AuthGateStatus;
    uid: string | null;
    email: string | null;
    displayName: string | null;
    progress: PlayerProgress | null;
  }>({ status: 'checking', uid: null, email: null, displayName: null, progress: null });
  const authGateRef = useRef(authGate);
  authGateRef.current = authGate;
  const pendingBootRef = useRef(false);
  const screenRef = useRef<ScreenId>(screen);
  screenRef.current = screen;
  const [progress, setProgress] = useState<PlayerProgress>(() => backend.loadLocalProgress());
  const progressRef = useRef<PlayerProgress>(progress);
  progressRef.current = progress;
  const [onlinePlayers, setOnlinePlayers] = useState<OnlinePlayer[]>([]);
  const [selectedGame, setSelectedGame] = useState<GameId>(() =>
    initialBootRef.current!.initialRoute.kind === 'map'
      ? initialBootRef.current!.initialRoute.gameId
      : 'bingo25'
  );
  const selectedGameRef = useRef<GameId>(selectedGame);
  selectedGameRef.current = selectedGame;
  const [activeLevel, setActiveLevel] = useState<number>(1);
  const [activeRoom, setActiveRoom] = useState<GameRoom | null>(null);
  const activeRoomRef = useRef<GameRoom | null>(activeRoom);
  activeRoomRef.current = activeRoom;
  const [activeTrial, setActiveTrial] = useState<ActiveTrialContext | null>(null);
  const [activeRival, setActiveRival] = useState<RivalModeConfig | null>(null);
  const activeRivalRef = useRef<RivalModeConfig | null>(activeRival);
  activeRivalRef.current = activeRival;
  const [launcherRequest, setLauncherRequest] = useState<{
    gameId: GameId;
    mode: LaunchModalTab;
  } | null>(null);
  const activeTrialRef = useRef<ActiveTrialContext | null>(null);
  activeTrialRef.current = activeTrial;
  const [pendingGauntletVault, setPendingGauntletVault] = useState<{
    result: BoxRewardResult;
  } | null>(null);
  const [ranksInitialMode, setRanksInitialMode] = useState<'online' | 'leaderboard'>('leaderboard');
  const [shopModalTab, setShopModalTab] = useState<ShopModalTab | null>(null);
  const [showDailySpin, setShowDailySpin] = useState(false);
  const [showDrawer, setShowDrawer] = useState(false);
  const [showInstallModal, setShowInstallModal] = useState(false);
  const [showPlayPass, setShowPlayPass] = useState(false);
  const [showWelcomePassExpiredModal, setShowWelcomePassExpiredModal] = useState(false);
  const [showStreakSheet, setShowStreakSheet] = useState(false);
  const [showQuestsSheet, setShowQuestsSheet] = useState(false);
  const [showDailyBoxPreview, setShowDailyBoxPreview] = useState(false);
  const [dailyBoxUnboxing, setDailyBoxUnboxing] = useState<{
    tier: BoxTier;
    result: BoxRewardResult;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [incomingInvite, setIncomingInvite] = useState<RoomInvite | null>(null);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [recoverableMatch, setRecoverableMatch] = useState<ActiveMatchRecovery | null>(null);
  const [rejoinBusy, setRejoinBusy] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2800);
  }, []);

  const persistProgress = useCallback(
    (updater: ProgressUpdater): PlayerProgress => {
      const prev = progressRef.current;
      const updated = typeof updater === 'function' ? updater(prev) : updater;
      const next: PlayerProgress = {
        ...updated,
        gems: getGemBalance(),
      };
      progressRef.current = next;
      setProgress(next);
      backend.saveProgress(next);
      return next;
    },
    []
  );

  useEffect(() => {
    const unsubProgress = backend.subscribeProgress((p) => {
      progressRef.current = p;
      setProgress(p);
    });
    const unsubPresence = backend.subscribeOnlineAndLeaderboard((list) => {
      setOnlinePlayers(list);
    });
    const unsubInvites = backend.subscribeInvites((inv) => {
      if (!inv) {
        setIncomingInvite(null);
        return;
      }
      sfx.reward();
      setIncomingInvite(inv);
    });
    const unsubPassExpired = backend.subscribePlayPassExpired(({ wasWelcomeTrial }) => {
      if (wasWelcomeTrial) {
        setShowPlayPass(false);
        setShowWelcomePassExpiredModal(true);
      }
    });
    return () => {
      unsubProgress();
      unsubPresence();
      unsubInvites();
      unsubPassExpired();
    };
  }, []);

  // Check if the authenticated player has an active live match to rejoin on boot / hub return
  useEffect(() => {
    if (authGate.status !== 'ready') {
      setRecoverableMatch(null);
      return;
    }
    if (screen === 'playing' || screen === 'lobby' || screen === 'landing' || screen === 'splash' || screen === 'auth' || screen === 'nickname') {
      return;
    }
    let cancelled = false;
    void backend.getRecoverableMatchForUser(progress.playerId).then((rec) => {
      if (!cancelled) {
        setRecoverableMatch(rec);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [authGate.status, progress.playerId, screen]);

  const handleRejoinActiveMatch = useCallback(
    async (rec: ActiveMatchRecovery) => {
      if (rejoinBusy) return;
      setRejoinBusy(true);
      try {
        const joined = await backend.rejoinActiveMatch(rec.roomCode, progressRef.current);
        if (!joined || joined.status !== 'playing') {
          setRecoverableMatch(null);
          showToast('Match ended or is no longer active.');
          return;
        }
        setRecoverableMatch(null);
        setActiveTrial(null);
        setActiveRival(null);
        activeRoomRef.current = joined;
        setActiveRoom(joined);
        selectedGameRef.current = joined.gameId;
        setSelectedGame(joined.gameId);
        setActiveLevel(joined.level);
        syncBrowserUrl({ kind: 'room', roomCode: joined.code }, 'push');
        setScreen('playing');
        showToast(`Rejoined ${rec.gameTitle} • Control restored!`);
      } catch {
        setRecoverableMatch(null);
        showToast('Could not rejoin match.');
      } finally {
        setRejoinBusy(false);
      }
    },
    [rejoinBusy, showToast]
  );

  const handleLeaveActiveMatch = useCallback(
    async (rec: ActiveMatchRecovery) => {
      setRecoverableMatch(null);
      await backend.dismissActiveRoomRejoin(progressRef.current.playerId, rec.roomCode);
      showToast(`Left Room ${rec.roomCode}`);
    },
    [showToast]
  );

  useEffect(() => {
    if (!isPlayPassActive(progress.playPass)) return;
    const timer = window.setInterval(() => {
      const cur = progressRef.current;
      const { expiredNow, wasWelcomeTrial, nextProgress } = applyPlayPassExpiration(cur, Date.now());
      if (expiredNow) {
        setLedgerBalance(nextProgress.gems);
        persistProgress(nextProgress);
        void backend.handleExpiredPlayPass(nextProgress.playerId, wasWelcomeTrial);
        if (wasWelcomeTrial) {
          setShowPlayPass(false);
          setShowWelcomePassExpiredModal(true);
        } else {
          showToast('Your Play Pass has expired. Renew anytime in Rewards!');
        }
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [persistProgress, progress.playPass, showToast]);

  useEffect(() => {
    if (
      screen === 'landing' ||
      screen === 'splash' ||
      screen === 'auth' ||
      screen === 'nickname'
    ) {
      return;
    }
    const statusMap: Record<ScreenId, OnlinePlayer['status']> = {
      landing: 'Home Hub',
      splash: 'Home Hub',
      auth: 'Home Hub',
      nickname: 'Home Hub',
      home: 'Home Hub',
      trials: 'Home Hub',
      games: 'Home Hub',
      map: 'World Map',
      rewards: 'Rewards',
      ranks: 'Home Hub',
      lobby: 'In Lobby',
      playing:
        selectedGame === 'stackstorm'
          ? 'Stack Storm'
          : selectedGame === 'glowtrails'
          ? 'Glow Trails'
          : selectedGame === 'monsoonlane'
          ? 'Monsoon Lane'
          : selectedGame === 'marblerush'
          ? 'Marble Rush'
          : 'Bingo 25',
    };
    backend.publishPresence(progress, statusMap[screen]);
  }, [screen, progress, selectedGame]);

  const reconnectRoomRoute = useCallback(
    async (roomCode: string, activeProg: PlayerProgress) => {
      const joined = await backend.joinRoom(roomCode, activeProg);
      setBootRestoring(false);
      bootRestoringRef.current = false;
      if (joined && joined.status !== 'finished') {
        activeRoomRef.current = joined;
        setActiveRoom(joined);
        selectedGameRef.current = joined.gameId;
        setSelectedGame(joined.gameId);
        if (joined.status === 'playing') {
          setActiveLevel(joined.level);
          setScreen('playing');
          return;
        }
        setScreen('lobby');
        syncBrowserUrl({ kind: 'room', roomCode: joined.code }, 'replace');
      } else {
        activeRoomRef.current = null;
        setActiveRoom(null);
        setScreen('games');
        syncBrowserUrl({ kind: 'games' }, 'replace');
        showToast(`Room ${roomCode} is closed or expired`);
      }
    },
    [showToast]
  );

  const applyParsedRoute = useCallback(
    (
      route: ParsedAppRoute,
      urlMode: 'push' | 'replace' | 'none' = 'push',
      progOverride?: PlayerProgress
    ) => {
      const activeProg = progOverride ?? progressRef.current;
      setShowDrawer(false);
      setShopModalTab(null);
      setShowStreakSheet(false);
      setShowQuestsSheet(false);
      setShowDailyBoxPreview(false);

      if (route.kind === 'landing') {
        setBootRestoring(false);
        bootRestoringRef.current = false;
        setShowDailySpin(false);
        activeRoomRef.current = null;
        setActiveRoom(null);
        setActiveTrial(null);
        setActiveRival(null);
        if (urlMode !== 'none') syncBrowserUrl(route, urlMode);
        setScreen('landing');
        return;
      }

      if (route.kind === 'auth') {
        setBootRestoring(false);
        bootRestoringRef.current = false;
        setShowDailySpin(false);
        if (urlMode !== 'none') syncBrowserUrl(route, urlMode);
        setScreen(authGateRef.current.status === 'needs_profile' ? 'nickname' : 'auth');
        return;
      }

      if (route.kind === 'spin') {
        setBootRestoring(false);
        bootRestoringRef.current = false;
        if (
          screenRef.current === 'landing' ||
          screenRef.current === 'splash' ||
          screenRef.current === 'auth' ||
          screenRef.current === 'nickname' ||
          screenRef.current === 'playing'
        ) {
          setScreen('rewards');
        }
        if (urlMode !== 'none') syncBrowserUrl(route, urlMode);
        setShowDailySpin(true);
        return;
      }

      setShowDailySpin(false);
      setActiveTrial(null);
      setActiveRival(null);

      if (route.kind === 'room') {
        setScreen('lobby');
        if (route.roomCode && activeRoomRef.current?.code !== route.roomCode) {
          if (urlMode !== 'none') syncBrowserUrl(route, urlMode);
          void reconnectRoomRoute(route.roomCode, activeProg);
          return;
        }
        setBootRestoring(false);
        bootRestoringRef.current = false;
        if (urlMode !== 'none') syncBrowserUrl(route, urlMode);
        return;
      }

      activeRoomRef.current = null;
      setActiveRoom(null);
      setBootRestoring(false);
      bootRestoringRef.current = false;
      if (urlMode !== 'none') syncBrowserUrl(route, urlMode);

      if (route.kind === 'map') {
        selectedGameRef.current = route.gameId;
        setSelectedGame(route.gameId);
        setActiveLevel(activeProg.gameLevels[route.gameId] ?? 1);
        setScreen('map');
      } else {
        setScreen(route.kind);
      }
    },
    [reconnectRoomRoute]
  );

  const navigateTo = useCallback(
    (route: ParsedAppRoute, mode: 'push' | 'replace' = 'push') => {
      applyParsedRoute(route, mode);
    },
    [applyParsedRoute]
  );

  const routeFromGate = useCallback(
    (status: AuthGateStatus, gateProgress: PlayerProgress | null) => {
      if (status === 'signed_out') {
        setBootRestoring(false);
        bootRestoringRef.current = false;
        setShowDailySpin(false);
        setScreen('auth');
        syncBrowserUrl({ kind: 'auth' }, 'replace');
        return;
      }
      if (status === 'needs_profile') {
        setBootRestoring(false);
        bootRestoringRef.current = false;
        setShowDailySpin(false);
        setScreen('nickname');
        syncBrowserUrl({ kind: 'auth' }, 'replace');
        return;
      }
      if (status === 'ready') {
        const nextProgress = gateProgress ?? progressRef.current;
        if (gateProgress) {
          progressRef.current = gateProgress;
          setProgress(gateProgress);
          sfx.setMuted(gateProgress.soundMuted);
        }
        const target = intendedRouteRef.current;
        intendedRouteRef.current = { kind: 'home' };
        applyParsedRoute(
          target.kind === 'landing' || target.kind === 'auth' ? { kind: 'home' } : target,
          'replace',
          nextProgress
        );
      }
    },
    [applyParsedRoute]
  );

  useEffect(() => {
    const unsubGate = backend.subscribeAuthGate((snap) => {
      authGateRef.current = snap;
      setAuthGate(snap);
      if (snap.status === 'ready' && snap.progress) {
        progressRef.current = snap.progress;
        setProgress(snap.progress);
      }
      const curScreen = screenRef.current;
      if (curScreen === 'landing') {
        return;
      }
      if (curScreen === 'splash') {
        if ((bootRestoringRef.current || pendingBootRef.current) && snap.status !== 'checking') {
          pendingBootRef.current = false;
          routeFromGate(snap.status, snap.progress);
        }
        return;
      }
      if (snap.status === 'signed_out') {
        intendedRouteRef.current = { kind: 'home' };
        setBootRestoring(false);
        bootRestoringRef.current = false;
        setShowDrawer(false);
        setShopModalTab(null);
        setShowDailySpin(false);
        setShowStreakSheet(false);
        setShowQuestsSheet(false);
        setShowDailyBoxPreview(false);
        activeRoomRef.current = null;
        setActiveRoom(null);
        setActiveTrial(null);
        setActiveRival(null);
        setPendingGauntletVault(null);
        const fresh = createDefaultProgress();
        progressRef.current = fresh;
        setProgress(fresh);
        setScreen('auth');
        syncBrowserUrl({ kind: 'auth' }, 'replace');
      } else if (snap.status === 'needs_profile') {
        setBootRestoring(false);
        bootRestoringRef.current = false;
        setShowDrawer(false);
        setShopModalTab(null);
        setShowDailySpin(false);
        setScreen('nickname');
        syncBrowserUrl({ kind: 'auth' }, 'replace');
      } else if (
        snap.status === 'ready' &&
        (curScreen === 'auth' || curScreen === 'nickname')
      ) {
        routeFromGate('ready', snap.progress);
      }
    });
    return () => unsubGate();
  }, [routeFromGate]);

  useEffect(() => {
    const handlePopState = () => {
      const parsed = parseAppLocation(
        window.location.pathname,
        window.location.search,
        isRunningStandaloneOrNative()
      );
      setLauncherRequest(null);
      if (parsed.kind === 'landing') {
        applyParsedRoute({ kind: 'landing' }, 'none');
        return;
      }
      const gateStatus = authGateRef.current.status;
      if (gateStatus === 'checking') {
        intendedRouteRef.current = parsed.kind === 'auth' ? { kind: 'home' } : parsed;
        setBootRestoring(true);
        bootRestoringRef.current = true;
        setScreen('splash');
        return;
      }
      if (gateStatus !== 'ready') {
        intendedRouteRef.current = parsed.kind === 'auth' ? { kind: 'home' } : parsed;
        setBootRestoring(false);
        bootRestoringRef.current = false;
        setShowDailySpin(false);
        setScreen(gateStatus === 'needs_profile' ? 'nickname' : 'auth');
        syncBrowserUrl({ kind: 'auth' }, 'replace');
        return;
      }
      if (parsed.kind === 'auth') {
        applyParsedRoute({ kind: 'home' }, 'replace');
        return;
      }
      applyParsedRoute(parsed, 'none');
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [applyParsedRoute]);

  const handleBootReady = (loaded: PlayerProgress) => {
    if (authGate.status === 'checking') {
      pendingBootRef.current = true;
      return;
    }
    routeFromGate(authGate.status, authGate.progress ?? loaded);
  };

  const handleSignOut = async () => {
    intendedRouteRef.current = { kind: 'home' };
    await backend.signOutUser();
    setBootRestoring(false);
    bootRestoringRef.current = false;
    setShowDrawer(false);
    setShopModalTab(null);
    setShowDailySpin(false);
    setShowStreakSheet(false);
    setShowQuestsSheet(false);
    setShowDailyBoxPreview(false);
    activeRoomRef.current = null;
    setActiveRoom(null);
    setActiveTrial(null);
    setActiveRival(null);
    setPendingGauntletVault(null);
    const fresh = createDefaultProgress();
    progressRef.current = fresh;
    setProgress(fresh);
    setScreen('auth');
    syncBrowserUrl({ kind: 'auth' }, 'replace');
    showToast('Signed out cleanly');
  };

  const handleToggleSound = () => {
    const muted = sfx.toggleMute();
    persistProgress((prev) => ({ ...prev, soundMuted: muted }));
  };

  useEffect(() => {
    clearPendingDelta();
  }, [clearPendingDelta, screen]);

  const handleTabSelect = (tab: MainTabId) => {
    clearPendingDelta();
    if (tab === 'ranks') {
      setRanksInitialMode('leaderboard');
    }
    navigateTo(tabToRoute(tab), 'push');
  };

  const handleClaimQuest = (questId: string) => {
    const q = progressRef.current.quests.find((item) => item.id === questId);
    if (!q || q.claimed || q.progress < q.target) return;
    const txId = `quest_${questId}_${getTodayKey()}`;
    const res = creditGems(q.gemReward, `quest:${questId}`, txId);
    if (!res.applied) return;
    sfx.win();
    persistProgress((prev) => ({
      ...prev,
      gems: res.balance,
      quests: prev.quests.map((item) =>
        item.id === questId ? { ...item, claimed: true } : item
      ),
    }));
    showToast(`Claimed +${q.gemReward} Gems from ${q.title}!`);
  };

  const applySurpriseUnlocks = (base: PlayerProgress, result: BoxRewardResult): PlayerProgress => {
    const inTrial = isWelcomeTrialActive(base.playPass);
    const unlockedHeroes =
      result.unlockedHero && !base.unlockedHeroes.includes(result.unlockedHero)
        ? [...base.unlockedHeroes, result.unlockedHero]
        : base.unlockedHeroes;

    const permanentHeroes =
      !inTrial && result.unlockedHero
        ? normalizePermanentHeroes([...(base.permanentHeroes ?? []), result.unlockedHero])
        : normalizePermanentHeroes(base.permanentHeroes);

    const unlockedPets =
      result.unlockedPet && !base.unlockedPets.includes(result.unlockedPet)
        ? [...base.unlockedPets, result.unlockedPet]
        : base.unlockedPets;

    const permanentPets =
      !inTrial && result.unlockedPet
        ? normalizePermanentPets([...(base.permanentPets ?? []), result.unlockedPet])
        : normalizePermanentPets(base.permanentPets);

    const unlockedAvatars =
      result.unlockedAvatar && !base.unlockedAvatars.includes(result.unlockedAvatar)
        ? [...base.unlockedAvatars, result.unlockedAvatar]
        : base.unlockedAvatars;

    const unlockedThemes =
      result.unlockedTheme && !base.unlockedThemes.includes(result.unlockedTheme)
        ? [...base.unlockedThemes, result.unlockedTheme]
        : base.unlockedThemes;

    const permanentThemes =
      !inTrial && result.unlockedTheme
        ? normalizePermanentThemes([...(base.permanentThemes ?? []), result.unlockedTheme])
        : normalizePermanentThemes(base.permanentThemes);

    const nextShards = applyShardRewardToRecord(base.shards, result.shardReward);

    return {
      ...base,
      permanentHeroes,
      permanentPets,
      permanentThemes,
      unlockedHeroes,
      equippedHero: result.unlockedHero ?? base.equippedHero,
      unlockedPets,
      equippedPet: result.unlockedPet ?? base.equippedPet,
      unlockedAvatars,
      avatarId: result.unlockedAvatar ?? base.avatarId,
      unlockedThemes,
      activeTheme: result.unlockedTheme ?? base.activeTheme,
      shards: nextShards,
    };
  };

  const handleClaimStreak = (chestResult?: BoxRewardResult) => {
    const cur = progressRef.current;
    if (!canClaimStreakToday(cur)) return;
    const todayKey = getTodayKey();
    const nextDay = (cur.streakDay % 7) + 1;
    const reward = STREAK_REWARDS[nextDay - 1] ?? STREAK_REWARDS[0];
    const txId = `streak_${todayKey}`;

    if (chestResult) {
      const res = creditGems(chestResult.gemsEarned, `streak_chest_d${nextDay}`, txId);
      if (!res.applied) return;
      persistProgress((prev) =>
        applySurpriseUnlocks(
          {
            ...prev,
            gems: res.balance,
            streakDay: nextDay,
            lastStreakClaimDate: todayKey,
            quests: advanceQuestProgress(prev.quests, 'boxes', 1),
          },
          chestResult
        )
      );
      showToast(`Day ${nextDay} Streak Chest: ${chestResult.label}!`);
      return;
    }

    const res = creditGems(reward.gems, `streak_d${nextDay}`, txId);
    if (!res.applied) return;
    persistProgress((prev) => ({
      ...prev,
      gems: res.balance,
      streakDay: nextDay,
      lastStreakClaimDate: todayKey,
    }));
    showToast(`Day ${nextDay} Streak Claimed: +${reward.gems} Gems!`);
  };

  const handleClaimDailyBox = useCallback(
    (result: BoxRewardResult) => {
      if (!canClaimDailyBox(progressRef.current)) return;
      const txId = `daily_box_${getTodayKey()}`;
      const res = creditGems(result.gemsEarned, 'daily_box', txId);
      if (!res.applied) return;
      persistProgress((prev) =>
        applySurpriseUnlocks(
          {
            ...prev,
            gems: res.balance,
            lastDailyBoxAt: Date.now(),
            quests: advanceQuestProgress(prev.quests, 'boxes', 1),
          },
          result
        )
      );
      showToast(`Daily Login Box: ${result.label}!`);
    },
    [persistProgress, showToast]
  );

  const handleRecordFreeSpinStart = useCallback(() => {
    persistProgress((prev) => ({
      ...prev,
      lastFreeSpinAt: Date.now(),
    }));
  }, [persistProgress]);

  const handleCommitSpinOutcome = useCallback(
    (wedge: SpinWedge, txId?: string): { luckyTriggered: boolean } => {
      const addedGems = wedge.bonusBox ? 0 : wedge.gems;
      const effectiveTxId = txId ?? `spin_win_${Date.now()}_${wedge.id}`;
      const res = creditGems(addedGems, `daily_spin:${wedge.id}`, effectiveTxId);
      if (!res.applied) {
        return { luckyTriggered: false };
      }

      let triggered = false;
      persistProgress((prev) => {
        const nextLucky = (prev.luckySpinCount ?? 0) + 1;
        triggered = nextLucky >= LUCKY_SPIN_TARGET;
        return {
          ...prev,
          gems: res.balance,
          luckySpinCount: triggered ? 0 : nextLucky,
          quests: advanceQuestProgress(prev.quests, 'spin', 1),
        };
      });
      if (!wedge.bonusBox) {
        showToast(`Daily Spin: ${wedge.label}!`);
      }
      return { luckyTriggered: triggered };
    },
    [persistProgress, showToast]
  );

  const handleOpenSurpriseBox = (_cost: number, result: BoxRewardResult, txId?: string) => {
    const effectiveTxId = txId ?? `box_open_${result.tier}_${Date.now()}`;
    const res = creditGems(result.gemsEarned, `surprise_box:${result.tier}`, effectiveTxId);
    if (!res.applied) return;
    persistProgress((prev) =>
      applySurpriseUnlocks(
        {
          ...prev,
          gems: res.balance,
          quests: advanceQuestProgress(prev.quests, 'boxes', 1),
        },
        result
      )
    );
    showToast(result.label);
  };

  const handleTriggerDailyBox = useCallback(() => {
    const cur = progressRef.current;
    if (!canClaimDailyBox(cur)) {
      setShowDailyBoxPreview(true);
      return;
    }
    const result = rollDailyFreeBox(cur.unlockedHeroes, cur.unlockedPets);
    handleClaimDailyBox(result);
    setDailyBoxUnboxing({ tier: 'paper', result });
  }, [handleClaimDailyBox]);

  const handleClaimMilestone = (milestoneId: number, gems: number) => {
    if (progressRef.current.claimedMilestones.includes(milestoneId)) return;
    const txId = `milestone_${milestoneId}`;
    const res = creditGems(gems, `milestone:${milestoneId}`, txId);
    if (!res.applied) return;
    persistProgress((prev) => {
      if (prev.claimedMilestones.includes(milestoneId)) return prev;
      return {
        ...prev,
        gems: res.balance,
        claimedMilestones: [...prev.claimedMilestones, milestoneId],
      };
    });
    showToast(`Milestone Chest Opened: +${gems} Gems!`);
  };

  const handleCreateRoomFlow = async (
    gameId: GameId,
    format: RoomFormat = 'ffa',
    levelOverride?: number
  ) => {
    const prevCode = activeRoomRef.current?.code;
    activeRoomRef.current = null;
    setActiveRoom(null);
    if (prevCode) {
      backend.clearCachedRoom(prevCode);
      void backend.leaveRoom(prevCode, progress.playerId);
    }
    setSelectedGame(gameId);
    setActiveRival(null);
    setActiveTrial(null);
    const lv = levelOverride ?? progress.gameLevels[gameId] ?? 1;
    const created = await backend.createRoom(progress, gameId, lv, undefined, format);
    activeRoomRef.current = created;
    setActiveRoom(created);
    navigateTo({ kind: 'room', roomCode: created.code }, 'push');
  };

  const handleJoinRoomCodeFlow = async (code: string): Promise<boolean> => {
    const upper = code.trim().toUpperCase();
    const prevCode = activeRoomRef.current?.code;
    activeRoomRef.current = null;
    setActiveRoom(null);
    if (prevCode && prevCode !== upper) {
      void backend.leaveRoom(prevCode, progress.playerId);
    }
    backend.clearCachedRoom(upper);
    const joined = await backend.joinRoom(upper, progress);
    if (!joined) return false;
    setActiveRival(null);
    setActiveTrial(null);
    activeRoomRef.current = joined;
    setActiveRoom(joined);
    selectedGameRef.current = joined.gameId;
    setSelectedGame(joined.gameId);
    if (joined.status === 'playing') {
      syncBrowserUrl({ kind: 'room', roomCode: joined.code }, 'push');
      setActiveLevel(joined.level);
      setScreen('playing');
    } else {
      navigateTo({ kind: 'room', roomCode: joined.code }, 'push');
    }
    return true;
  };

  const handleInvitePlayer = async (player: OnlinePlayer) => {
    if (player.isSelf || player.id === progress.playerId) return;
    let room = activeRoomRef.current ?? activeRoom;
    let createdFresh = false;
    try {
      if (!room) {
        const gameId = selectedGameRef.current || 'marblerush';
        room = await backend.createRoom(
          progress,
          gameId,
          progress.gameLevels[gameId] ?? 1,
          undefined,
          'ffa'
        );
        activeRoomRef.current = room;
        setActiveRoom(room);
        createdFresh = true;
      }
      await backend.sendInvite(
        progress,
        room.code,
        room.gameId,
        player.id,
        room.mode ?? (room.roomFormat === 'team_2v2' ? 'team' : 'ffa')
      );
      if (createdFresh) {
        navigateTo({ kind: 'room', roomCode: room.code }, 'push');
      }
      showToast(`Invited ${player.name} to Room ${room.code}!`);
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : `Could not invite ${player.name}.`;
      showToast(msg);
      throw err instanceof Error ? err : new Error(msg);
    }
  };

  const handleAcceptInvite = async (inviteArg?: RoomInvite) => {
    const inv = inviteArg ?? incomingInvite;
    if (!inv || inviteBusy) return;
    setInviteBusy(true);
    const targetCode = inv.roomCode.trim().toUpperCase();
    const prevCode = activeRoomRef.current?.code;
    activeRoomRef.current = null;
    setActiveRoom(null);
    try {
      if (prevCode && prevCode !== targetCode) {
        void backend.leaveRoom(prevCode, progress.playerId);
      }
      backend.clearCachedRoom(targetCode);
      const joined = await backend.joinRoom(targetCode, progress);
      setIncomingInvite(null);
      backend.dismissInvite(progress.playerId, inv.id).catch(() => {});
      if (!joined) {
        sfx.error();
        showToast('Room not found or already ended.');
        return;
      }
      setActiveRival(null);
      setActiveTrial(null);
      activeRoomRef.current = joined;
      setActiveRoom(joined);
      selectedGameRef.current = joined.gameId;
      setSelectedGame(joined.gameId);
      if (joined.status === 'playing') {
        syncBrowserUrl({ kind: 'room', roomCode: joined.code }, 'push');
        setActiveLevel(joined.level);
        setScreen('playing');
      } else {
        navigateTo({ kind: 'room', roomCode: joined.code }, 'push');
      }
    } catch (err) {
      setIncomingInvite(null);
      backend.dismissInvite(progress.playerId, inv.id).catch(() => {});
      sfx.error();
      showToast(
        err instanceof Error && err.message
          ? err.message
          : 'Could not join room right now.'
      );
    } finally {
      setInviteBusy(false);
    }
  };

  const handleDeclineInvite = async (inviteArg?: RoomInvite) => {
    const inv = inviteArg ?? incomingInvite;
    if (!inv) return;
    setIncomingInvite(null);
    await backend.dismissInvite(progress.playerId, inv.id).catch(() => {});
  };

  const handleWinLevel = useCallback(
    (result: {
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
    }) => {
      const txId = result.rivalId && result.matchId
        ? `duel_${result.matchId}`
        : result.matchId
        ? `match_${result.matchId}`
        : `match_${result.gameId}_${result.level}_${Date.now()}`;
      const res = creditGems(
        result.gemsEarned,
        result.rivalId ? `duel:${result.rivalId}:${result.gameId}` : `match:${result.gameId}:lv${result.level}`,
        txId
      );
      if (!res.applied) return;

      if (res.delta > 0) {
        reservePendingGems(res.delta);
      }

      persistProgress((prev) => {
        const starKey = `${result.gameId}:${result.level}`;
        const prevStars = prev.levelStars[starKey] ?? 0;
        const prevUnlocked = prev.gameLevels[result.gameId] ?? 1;

        return {
          ...prev,
          gems: res.balance,
          wins: prev.wins + 1,
          totalMatches: prev.totalMatches + 1,
          stackStormWins:
            result.gameId === 'stackstorm'
              ? (prev.stackStormWins ?? 0) + 1
              : prev.stackStormWins,
          stackStormBestHeightM:
            result.gameId === 'stackstorm'
              ? Math.max(prev.stackStormBestHeightM ?? 0, result.bestHeightM ?? 0)
              : prev.stackStormBestHeightM,
          glowTrailsWins:
            result.gameId === 'glowtrails'
              ? (prev.glowTrailsWins ?? 0) + 1
              : prev.glowTrailsWins,
          glowTrailsBestPct:
            result.gameId === 'glowtrails'
              ? Math.max(prev.glowTrailsBestPct ?? 0, result.bestTerritoryPct ?? 0)
              : prev.glowTrailsBestPct,
          monsoonLaneWins:
            result.gameId === 'monsoonlane'
              ? (prev.monsoonLaneWins ?? 0) + 1
              : prev.monsoonLaneWins,
          monsoonLaneBestKites:
            result.gameId === 'monsoonlane'
              ? Math.max(prev.monsoonLaneBestKites ?? 0, result.linesCompleted ?? 0)
              : prev.monsoonLaneBestKites,
          marbleRushWins:
            result.gameId === 'marblerush'
              ? (prev.marbleRushWins ?? 0) + 1
              : prev.marbleRushWins,
          marbleRushBestTimeSec:
            result.gameId === 'marblerush' && typeof result.bestTimeSec === 'number' && result.bestTimeSec > 0
              ? prev.marbleRushBestTimeSec && prev.marbleRushBestTimeSec > 0
                ? Math.min(prev.marbleRushBestTimeSec, result.bestTimeSec)
                : result.bestTimeSec
              : prev.marbleRushBestTimeSec,
          gameLevels: result.rivalId
            ? prev.gameLevels
            : {
                ...prev.gameLevels,
                [result.gameId]: Math.max(prevUnlocked, result.level + 1),
              },
          levelStars: result.rivalId
            ? prev.levelStars
            : {
                ...prev.levelStars,
                [starKey]: Math.max(prevStars, result.stars),
              },
          quests: advanceQuestProgress(prev.quests, 'matches', 1),
        };
      });
    },
    [persistProgress, reservePendingGems]
  );

  const handleProgressTick = useCallback(
    (type: 'calls' | 'lines' | 'matches', amount: number, consolationGems = 0, matchId?: string) => {
      let creditedBalance: number | undefined;
      if (consolationGems > 0 && matchId) {
        const res = creditGems(consolationGems, 'match_consolation', `match_loss_${matchId}`);
        if (!res.applied) return;
        creditedBalance = res.balance;
        if (res.delta > 0) {
          reservePendingGems(res.delta);
        }
      }
      persistProgress((prev) => ({
        ...prev,
        gems: creditedBalance ?? getGemBalance(),
        totalMatches: type === 'matches' ? prev.totalMatches + 1 : prev.totalMatches,
        quests: advanceQuestProgress(
          prev.quests,
          type === 'lines' ? 'lines' : type === 'matches' ? 'matches' : 'calls',
          amount
        ),
      }));
    },
    [persistProgress, reservePendingGems]
  );

  const handleStartTrialMatch = useCallback(
    (ctx: ActiveTrialContext) => {
      if (ctx.mode === 'bounty') {
        const deb = debitGems(ctx.stakeGems, `bounty_stake:${ctx.bountyId}`, `bounty_stake_${ctx.runId}`);
        if (!deb.ok) {
          sfx.error();
          showToast(`Need ${ctx.stakeGems} Gems to duel ${ctx.rivalName}!`);
          return;
        }
        persistProgress((prev) => ({
          ...prev,
          gems: deb.balance,
        }));
        showToast(`Staked ${ctx.stakeGems} Gems vs ${ctx.rivalName}!`);
      }
      setActiveRoom(null);
      setActiveRival(null);
      setActiveTrial(ctx);
      setSelectedGame(ctx.gameId);
      setActiveLevel(ctx.level);
      setScreen('playing');
    },
    [persistProgress, showToast]
  );

  const handleRetryGauntlet = useCallback(() => {
    const todayKey = getTodayKey();
    const deb = debitGems(
      GAUNTLET_RETRY_COST_GEMS,
      'gauntlet_retry',
      `gauntlet_retry_${todayKey}_${Date.now()}`
    );
    if (!deb.ok) {
      sfx.error();
      showToast(`Need ${GAUNTLET_RETRY_COST_GEMS} Gems to restore 3 Gauntlet Hearts`);
      return;
    }
    sfx.reward();
    persistProgress((prev) => {
      const t = ensureDailyTrialsState(prev.trials, todayKey);
      return {
        ...prev,
        gems: deb.balance,
        trials: {
          ...t,
          gauntletLives: 3,
          gauntletRetryCount: t.gauntletRetryCount + 1,
        },
      };
    });
    showToast('3 Gauntlet Hearts Restored!');
  }, [persistProgress, showToast]);

  const handleTrialComplete = useCallback(
    (result: {
      won: boolean;
      stars: number;
      gemsEarned: number;
      elapsedSec?: number;
      metricValue?: number;
      matchId: string;
    }) => {
      const ctx = activeTrialRef.current;
      if (!ctx) return;
      const todayKey = getTodayKey();

      if (ctx.mode === 'bounty') {
        if (result.won && result.gemsEarned > 0) {
          const res = creditGems(
            result.gemsEarned,
            `bounty_win:${ctx.bountyId}`,
            `bounty_win_${ctx.runId}`
          );
          if (!res.applied) return;
          if (res.delta > 0) reservePendingGems(res.delta);
          persistProgress((prev) => {
            const t = ensureDailyTrialsState(prev.trials, todayKey);
            return {
              ...prev,
              gems: res.balance,
              wins: prev.wins + 1,
              trials: {
                ...t,
                claimedBountyIds: t.claimedBountyIds.includes(ctx.bountyId)
                  ? t.claimedBountyIds
                  : [...t.claimedBountyIds, ctx.bountyId],
              },
            };
          });
          showToast(`Bounty Won! +${result.gemsEarned} Gems vs ${ctx.rivalName}`);
        } else {
          showToast(`Benchmark missed vs ${ctx.rivalName}.`);
        }
        return;
      }

      // 5-Game Gauntlet Mode
      const curState = ensureDailyTrialsState(progressRef.current.trials, todayKey);
      let newBalance = getGemBalance();

      if (result.won && result.gemsEarned > 0) {
        const res = creditGems(
          result.gemsEarned,
          `gauntlet_s${ctx.stageIndex}`,
          `gauntlet_s${ctx.stageIndex}_${ctx.runId}`
        );
        if (res.applied) {
          newBalance = res.balance;
          if (res.delta > 0) reservePendingGems(res.delta);
        }
      }

      if (result.won && ctx.stageIndex === 5 && !curState.gauntletCompletedToday) {
        const curProg = progressRef.current;
        const vaultTx = creditGems(
          GAUNTLET_FINAL_GEMS,
          'gauntlet_final_vault',
          `gauntlet_vault_${todayKey}`
        );
        if (vaultTx.applied) {
          newBalance = vaultTx.balance;
        }
        const shardDrop = pickRandomShardReward(
          curProg.unlockedHeroes,
          curProg.unlockedPets,
          GAUNTLET_FINAL_SHARDS,
          GAUNTLET_FINAL_SHARDS
        );
        const vaultResult: BoxRewardResult = {
          tier: 'royal',
          gemsEarned: GAUNTLET_FINAL_GEMS,
          shardReward: shardDrop,
          isJackpot: true,
          label: shardDrop
            ? `Gauntlet Grand Vault: +${GAUNTLET_FINAL_GEMS} Gems & +${shardDrop.amount} ${shardDrop.name} Shards!`
            : `Gauntlet Grand Vault: +${GAUNTLET_FINAL_GEMS} Gems!`,
        };
        setPendingGauntletVault({ result: vaultResult });
        persistProgress((prev) => {
          const t = ensureDailyTrialsState(prev.trials, todayKey);
          return {
            ...prev,
            gems: newBalance,
            wins: prev.wins + 1,
            shards: applyShardRewardToRecord(prev.shards, shardDrop),
            trials: {
              ...t,
              gauntletStage: 5,
              gauntletCompletedToday: true,
            },
          };
        });
        return;
      }

      persistProgress((prev) => {
        const t = ensureDailyTrialsState(prev.trials, todayKey);
        if (t.gauntletCompletedToday) {
          return { ...prev, gems: newBalance };
        }
        return {
          ...prev,
          gems: newBalance,
          wins: result.won ? prev.wins + 1 : prev.wins,
          trials: {
            ...t,
            gauntletStage: result.won
              ? Math.max(t.gauntletStage, Math.min(5, ctx.stageIndex + 1))
              : t.gauntletStage,
            gauntletLives: result.won ? t.gauntletLives : Math.max(0, t.gauntletLives - 1),
          },
        };
      });
    },
    [persistProgress, reservePendingGems, showToast]
  );

  const handleForgeUnlock = useCallback(
    (item: ForgeItemStatus): BoxRewardResult | null => {
      const cur = progressRef.current;
      const curShards = cur.shards?.[item.key] ?? 0;
      if (curShards < item.requiredShards) {
        sfx.error();
        showToast(`Need ${item.requiredShards - curShards} more Shards!`);
        return null;
      }

      const remaining = curShards - item.requiredShards;
      const nextShards = { ...(cur.shards ?? {}), [item.key]: remaining };

      const forgedResult: BoxRewardResult = {
        tier: 'royal',
        gemsEarned: 0,
        unlockedHero: item.targetType === 'hero' ? (item.targetId as HeroId) : undefined,
        unlockedPet: item.targetType === 'pet' ? (item.targetId as PetId) : undefined,
        isJackpot: true,
        label: `Forged ${item.name} from Relic Shards!`,
      };

      persistProgress((prev) => ({
        ...prev,
        shards: nextShards,
        permanentHeroes:
          item.targetType === 'hero'
            ? normalizePermanentHeroes([...(prev.permanentHeroes ?? []), item.targetId as HeroId])
            : normalizePermanentHeroes(prev.permanentHeroes),
        unlockedHeroes:
          item.targetType === 'hero' && !prev.unlockedHeroes.includes(item.targetId as HeroId)
            ? [...prev.unlockedHeroes, item.targetId as HeroId]
            : prev.unlockedHeroes,
        equippedHero: item.targetType === 'hero' ? (item.targetId as HeroId) : prev.equippedHero,
        permanentPets:
          item.targetType === 'pet'
            ? normalizePermanentPets([...(prev.permanentPets ?? []), item.targetId as PetId])
            : normalizePermanentPets(prev.permanentPets),
        unlockedPets:
          item.targetType === 'pet' && !prev.unlockedPets.includes(item.targetId as PetId)
            ? [...prev.unlockedPets, item.targetId as PetId]
            : prev.unlockedPets,
        equippedPet: item.targetType === 'pet' ? (item.targetId as PetId) : prev.equippedPet,
      }));

      return forgedResult;
    },
    [persistProgress, showToast]
  );

  const activeNavTab: MainTabId =
    screen === 'trials'
      ? 'trials'
      : screen === 'games'
      ? 'games'
      : screen === 'rewards'
      ? 'rewards'
      : screen === 'ranks'
      ? 'ranks'
      : 'home';

  const hasAnyRewardReady =
    canClaimStreakToday(progress) ||
    canClaimDailyBox(progress) ||
    getSpinCooldownRemainingMs(progress) === 0;

  const showBottomBar =
    (screen === 'home' ||
      screen === 'trials' ||
      screen === 'games' ||
      screen === 'rewards' ||
      screen === 'ranks') &&
    !showDailySpin &&
    !shopModalTab &&
    !showDrawer &&
    !showStreakSheet &&
    !showQuestsSheet &&
    !showDailyBoxPreview &&
    !dailyBoxUnboxing &&
    !pendingGauntletVault &&
    !showPlayPass &&
    !showWelcomePassExpiredModal;

  const ActiveGameComponent = LAZY_GAME_MODULES[selectedGame];

  return (
    <ThemeProvider
      theme={progress.activeTheme}
      onChangeTheme={(theme) => persistProgress((prev) => ({ ...prev, activeTheme: theme }))}
    >
      <GameProvider
        progress={progress}
        onUpdateProgress={persistProgress}
        onNotify={showToast}
      >
        <ParticleBurstProvider>
          {screen === 'landing' ? (
            <LandingPage
              isSignedIn={authGate.status === 'ready'}
              onPlayWeb={(preselectGameId) => {
                const target: ParsedAppRoute = preselectGameId
                  ? { kind: 'map', gameId: preselectGameId }
                  : { kind: 'home' };
                intendedRouteRef.current = target;
                syncBrowserUrl(target, 'push');
                const curStatus = authGateRef.current.status;
                if (curStatus === 'ready') {
                  applyParsedRoute(
                    target,
                    'replace',
                    authGateRef.current.progress ?? progressRef.current
                  );
                } else if (curStatus === 'checking') {
                  setBootRestoring(true);
                  bootRestoringRef.current = true;
                  setScreen('splash');
                } else {
                  setBootRestoring(false);
                  bootRestoringRef.current = false;
                  syncBrowserUrl({ kind: 'auth' }, 'replace');
                  setScreen(curStatus === 'needs_profile' ? 'nickname' : 'auth');
                }
              }}
            />
          ) : (
          <div className="min-h-[100dvh] w-full flex items-center justify-center bg-[#060A10]">
            {/* Mobile Portrait Shell (strictly scoped to active game app only) */}
            <div className="max-w-[430px] w-full ninjaplay-app-shell mx-auto relative shadow-2xl flex flex-col bg-[#0F1724]">
              {/* Switchable Scenic Backdrop + Ambient Dust/Lantern Atmosphere */}
              {screen !== 'splash' &&
                screen !== 'auth' &&
                screen !== 'nickname' &&
                screen !== 'map' && (
                <>
                  <ScenicBackdrop
                    theme={progress.activeTheme}
                    variant={screen === 'home' ? 'home' : 'courtyard'}
                  />
                  <AmbientAtmosphere theme={progress.activeTheme} />
                </>
              )}

              {/* Main Active Screen */}
              <div className="relative z-10 flex-1 overflow-hidden">
                {screen === 'splash' &&
                  (bootRestoring ? (
                    <div className="relative flex flex-col items-center justify-center h-full w-full px-6 text-center bg-[#0A0E17]">
                      <ScenicBackdrop theme={progress.activeTheme} variant="splash" />
                      <div className="relative z-10 flex flex-col items-center gap-4 max-w-[280px] w-full rounded-3xl bg-[#0E131E]/92 border border-[#DAB36C]/40 px-6 py-7 shadow-[0_24px_48px_rgba(0,0,0,0.65)]">
                        <NinjaPlayLogo className="w-16 h-16 drop-shadow-[0_10px_20px_rgba(0,0,0,0.65)]" />
                        <div>
                          <h1 className="font-display font-black text-3xl tracking-wider text-embossed-gold leading-none">
                            NINJAPLAY
                          </h1>
                          <p className="mt-1.5 text-[11px] font-extrabold tracking-[0.2em] text-[#DAB36C] uppercase">
                            RESTORING SESSION...
                          </p>
                        </div>
                        <div className="w-full h-2 rounded-full bg-slate-950 border border-[#DAB36C]/30 p-[1px] overflow-hidden">
                          <div
                            className="h-full w-2/3 rounded-full animate-pulse"
                            style={{
                              background:
                                'linear-gradient(90deg, #D97706 0%, #FACC15 55%, #84CC16 100%)',
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  ) : (
                    <SplashLoader onReady={handleBootReady} />
                  ))}

                {screen === 'auth' && (
                  <AuthScreen
                    onAuthComplete={() => {
                      backend.recheckAuthGate();
                    }}
                  />
                )}

                {screen === 'nickname' && authGate.uid && (
                  <NicknameSetupScreen
                    uid={authGate.uid}
                    email={authGate.email}
                    suggestedName={authGate.displayName}
                    onComplete={() => {
                      const target = intendedRouteRef.current;
                      intendedRouteRef.current = { kind: 'home' };
                      navigateTo(
                        target.kind === 'landing' || target.kind === 'auth'
                          ? { kind: 'home' }
                          : target,
                        'replace'
                      );
                    }}
                    onSwitchAccount={handleSignOut}
                  />
                )}

                {screen === 'home' && (
                  <HomeHub
                    progress={progress}
                    onlineCount={onlinePlayers.filter((p) => isPlayerLiveOnline(p)).length}
                    recoverableMatch={recoverableMatch}
                    rejoinBusy={rejoinBusy}
                    onRejoinActiveMatch={handleRejoinActiveMatch}
                    onLeaveActiveMatch={handleLeaveActiveMatch}
                    onNavigateTab={handleTabSelect}
                    onOpenOnline={() => {
                      setRanksInitialMode('online');
                      navigateTo({ kind: 'ranks' }, 'push');
                    }}
                    onOpenShop={(t) => setShopModalTab(t ?? 'heroes')}
                    onOpenCreateRoom={() => {
                      activeRoomRef.current = null;
                      setActiveRoom(null);
                      navigateTo({ kind: 'room' }, 'push');
                    }}
                    onQuickSelectGame={(gameId) => navigateTo({ kind: 'map', gameId }, 'push')}
                    onClaimQuest={handleClaimQuest}
                    onToggleSound={handleToggleSound}
                    onOpenDailySpin={() => navigateTo({ kind: 'spin' }, 'push')}
                    onOpenDrawer={() => setShowDrawer(true)}
                    onOpenQuests={() => setShowQuestsSheet(true)}
                    onOpenPlayPass={() => setShowPlayPass(true)}
                  />
                )}

                {screen === 'trials' && (
                  <TrialsScreen
                    progress={progress}
                    players={onlinePlayers}
                    onBack={() => navigateTo({ kind: 'home' }, 'push')}
                    onOpenShop={() => setShopModalTab('gems')}
                    onStartTrialMatch={handleStartTrialMatch}
                    onRetryGauntlet={handleRetryGauntlet}
                    onForgeUnlock={handleForgeUnlock}
                    pendingGauntletVault={pendingGauntletVault}
                    onClearGauntletVault={() => setPendingGauntletVault(null)}
                  />
                )}

                {screen === 'games' && (
                  <GamesHub
                    progress={progress}
                    onlineCount={onlinePlayers.filter((p) => isPlayerLiveOnline(p)).length}
                    recoverableMatch={recoverableMatch}
                    rejoinBusy={rejoinBusy}
                    onRejoinActiveMatch={handleRejoinActiveMatch}
                    onLeaveActiveMatch={handleLeaveActiveMatch}
                    selectedGame={selectedGame}
                    onSelectGame={setSelectedGame}
                    onBack={() => navigateTo({ kind: 'home' }, 'push')}
                    onOpenShop={() => setShopModalTab('gems')}
                    onOpenOnline={() => {
                      setRanksInitialMode('online');
                      navigateTo({ kind: 'ranks' }, 'push');
                    }}
                    onCreateRoom={handleCreateRoomFlow}
                    onJoinRoomCode={handleJoinRoomCodeFlow}
                    onStartSoloLevel={(gameId, lv) => {
                      setActiveTrial(null);
                      activeRoomRef.current = null;
                      setActiveRoom(null);
                      setActiveRival(null);
                      selectedGameRef.current = gameId;
                      setSelectedGame(gameId);
                      setActiveLevel(lv);
                      setScreen('playing');
                    }}
                    onStartRivalDuel={(gameId, lv, rival) => {
                      setActiveTrial(null);
                      activeRoomRef.current = null;
                      setActiveRoom(null);
                      setActiveRival(rival);
                      selectedGameRef.current = gameId;
                      setSelectedGame(gameId);
                      setActiveLevel(lv);
                      setScreen('playing');
                    }}
                    onPlaySoloMap={(gameId) => navigateTo({ kind: 'map', gameId }, 'push')}
                    launcherRequest={launcherRequest}
                    onClearLauncherRequest={() => setLauncherRequest(null)}
                  />
                )}

                {screen === 'map' && (
                  <WorldMap
                    progress={progress}
                    gameId={selectedGame}
                    onBack={() => navigateTo({ kind: 'games' }, 'push')}
                    onOpenShop={() => setShopModalTab('gems')}
                    onOpenSettings={() => setShopModalTab('themes')}
                    onOpenOnline={() => {
                      setRanksInitialMode('online');
                      navigateTo({ kind: 'ranks' }, 'push');
                    }}
                    onNavigateTab={handleTabSelect}
                    onOpenRivalMode={(gameId) => {
                      selectedGameRef.current = gameId;
                      setSelectedGame(gameId);
                      setLauncherRequest({ gameId, mode: 'rival' });
                      navigateTo({ kind: 'games' }, 'push');
                    }}
                    onPlayLevel={(gameId, lv) => {
                      setActiveTrial(null);
                      activeRoomRef.current = null;
                      setActiveRoom(null);
                      setActiveRival(null);
                      selectedGameRef.current = gameId;
                      setSelectedGame(gameId);
                      setActiveLevel(lv);
                      setScreen('playing');
                    }}
                    onClaimMilestone={handleClaimMilestone}
                  />
                )}

                {screen === 'rewards' && (
                  <RewardsHub
                    progress={progress}
                    onBack={() => navigateTo({ kind: 'home' }, 'push')}
                    onOpenShop={() => setShopModalTab('gems')}
                    onOpenDrawer={() => setShowDrawer(true)}
                    onOpenDailySpin={() => navigateTo({ kind: 'spin' }, 'push')}
                    onOpenStreakSheet={() => setShowStreakSheet(true)}
                    onTriggerDailyBox={handleTriggerDailyBox}
                    onOpenSurpriseBox={handleOpenSurpriseBox}
                    onOpenPlayPass={() => setShowPlayPass(true)}
                  />
                )}

                {screen === 'ranks' && (
                  <LiveRanks
                    initialMode={ranksInitialMode}
                    progress={progress}
                    players={onlinePlayers}
                    onBack={() => navigateTo({ kind: 'home' }, 'push')}
                    onOpenShop={() => setShopModalTab('gems')}
                    onInvitePlayer={handleInvitePlayer}
                  />
                )}

                {screen === 'lobby' && (
                  <RoomLobby
                    progress={progress}
                    initialRoom={activeRoom}
                    defaultGameId={selectedGame}
                    onlinePlayers={onlinePlayers}
                    onBack={() => {
                      const prevCode = activeRoomRef.current?.code;
                      activeRoomRef.current = null;
                      setActiveRoom(null);
                      if (prevCode) {
                        void backend.leaveRoom(prevCode, progress.playerId);
                      }
                      navigateTo({ kind: 'games' }, 'push');
                    }}
                    onRoomActive={(r) => {
                      activeRoomRef.current = r;
                      setActiveRoom(r);
                      syncBrowserUrl({ kind: 'room', roomCode: r.code }, 'replace');
                    }}
                    onLaunchMatch={(room) => {
                      setActiveTrial(null);
                      setActiveRival(null);
                      activeRoomRef.current = room;
                      setActiveRoom(room);
                      selectedGameRef.current = room.gameId;
                      setSelectedGame(room.gameId);
                      setActiveLevel(room.level);
                      setScreen('playing');
                    }}
                    onNotify={showToast}
                  />
                )}

                {screen === 'playing' && (
                  <GameErrorBoundary
                    resetKey={`${selectedGame}_${activeLevel}_${activeRoom?.code ?? 'solo'}`}
                    gameName={selectedGame.toUpperCase()}
                    onReturnToLobby={() => {
                      const prevCode = activeRoomRef.current?.code;
                      activeRoomRef.current = null;
                      setActiveRoom(null);
                      setActiveTrial(null);
                      setActiveRival(null);
                      if (prevCode) {
                        navigateTo({ kind: 'room', roomCode: prevCode }, 'replace');
                      } else {
                        navigateTo({ kind: 'games' }, 'replace');
                      }
                    }}
                  >
                    <Suspense
                      fallback={
                        <div className="flex h-full items-center justify-center">
                          <div className="hud-panel rounded-2xl px-5 py-3 font-display font-black text-xl text-amber-300 animate-pulse">
                            LOADING ARENA...
                          </div>
                        </div>
                      }
                    >
                      <ActiveGameComponent
                        gameId={selectedGame}
                        level={activeLevel}
                        progress={progress}
                        room={activeRoom}
                        trialContext={activeTrial}
                        rivalMode={activeRival}
                        onExit={() => {
                          const wasTrial = Boolean(activeTrialRef.current);
                          const wasRival = Boolean(activeRival);
                          const exitingRoom = activeRoomRef.current;
                          const roomCode = exitingRoom?.code;
                          activeRoomRef.current = null;
                          setActiveRoom(null);
                          if (roomCode) {
                            void backend.exitRoomSmart(roomCode, progress.playerId).then(() => {
                              void backend.getRecoverableMatchForUser(progress.playerId).then((rec) => {
                                setRecoverableMatch(rec);
                              });
                            });
                          }
                          setActiveTrial(null);
                          setActiveRival(null);
                          navigateTo(
                            wasTrial
                              ? { kind: 'trials' }
                              : wasRival
                              ? { kind: 'games' }
                              : roomCode
                              ? { kind: 'home' }
                              : { kind: 'map', gameId: selectedGame },
                            'push'
                          );
                        }}
                        onSwitchRival={() => {
                          activeRoomRef.current = null;
                          setActiveRoom(null);
                          setActiveTrial(null);
                          setActiveRival(null);
                          setLauncherRequest({ gameId: selectedGame, mode: 'rival' });
                          navigateTo({ kind: 'games' }, 'push');
                        }}
                        onPlayVsBot={(gId, lv) => {
                          activeRoomRef.current = null;
                          setActiveRoom(null);
                          setActiveTrial(null);
                          setActiveRival(toRivalModeConfig('roko'));
                          selectedGameRef.current = gId;
                          setSelectedGame(gId);
                          setActiveLevel(lv);
                          setScreen('playing');
                        }}
                        onCreateNewRoom={(gId, lv, fmt) => {
                          void handleCreateRoomFlow(gId, fmt ?? 'ffa', lv).catch((err) => {
                            showToast(
                              err instanceof Error && err.message
                                ? err.message
                                : 'Could not create new room right now.'
                            );
                          });
                        }}
                        onReturnToLobby={(finishedRoom) => {
                          void backend
                            .returnRoomToLobby(finishedRoom.code, progress.playerId)
                            .then((resetRoom) => {
                              const nextLobbyRoom: GameRoom =
                                resetRoom ?? {
                                  ...finishedRoom,
                                  status: 'waiting',
                                  rematch: null,
                                };
                              activeRoomRef.current = nextLobbyRoom;
                              setActiveRoom(nextLobbyRoom);
                              setActiveTrial(null);
                              setActiveRival(null);
                              selectedGameRef.current = nextLobbyRoom.gameId;
                              setSelectedGame(nextLobbyRoom.gameId);
                              setScreen('lobby');
                              syncBrowserUrl(
                                { kind: 'room', roomCode: nextLobbyRoom.code },
                                'replace'
                              );
                            });
                        }}
                        onWinLevel={handleWinLevel}
                        onTrialComplete={handleTrialComplete}
                        onProgressTick={handleProgressTick}
                        onSelectNextLevel={(nextLv) => {
                          if (
                            selectedGame !== 'bingo25' &&
                            selectedGame !== 'stackstorm' &&
                            selectedGame !== 'glowtrails' &&
                            selectedGame !== 'monsoonlane' &&
                            selectedGame !== 'marblerush'
                          ) {
                            setSelectedGame('bingo25');
                            setActiveLevel(progress.gameLevels.bingo25 ?? 1);
                            return;
                          }
                          setActiveLevel(nextLv);
                        }}
                      />
                    </Suspense>
                  </GameErrorBoundary>
                )}
              </div>

              {/* Persistent Floating Curved Bottom Nav */}
              {showBottomBar && (
                <BottomNav
                  activeTab={activeNavTab}
                  onSelectTab={handleTabSelect}
                  hasRewardBadge={hasAnyRewardReady}
                  hasTrialsBadge={hasTrialsNotificationBadge(progress)}
                />
              )}

              {/* Expanded Armory & Shop Modal */}
              {shopModalTab && (
                <ShopSettingsModal
                  initialTab={shopModalTab}
                  progress={progress}
                  onClose={() => setShopModalTab(null)}
                  onUpdateProgress={persistProgress}
                  onToggleSound={handleToggleSound}
                  onOpenSurpriseBox={handleOpenSurpriseBox}
                  onNotify={showToast}
                  onSignOut={handleSignOut}
                />
              )}

              {/* Live Global Room Invite Portal Toast (z-[98]) */}
              <InviteToast
                invite={incomingInvite}
                busy={inviteBusy}
                onJoin={handleAcceptInvite}
                onDecline={handleDeclineInvite}
              />

              {/* Floating Notification Toast */}
              {toast && (
                <div className="pointer-events-none fixed top-16 left-1/2 -translate-x-1/2 z-[105] w-max max-w-[90%]">
                  <div className="hud-panel rounded-full px-4 py-1.5 border-amber-300/70 text-xs font-extrabold text-amber-200 shadow-2xl animate-pop-in">
                    {toast}
                  </div>
                </div>
              )}

              {/* Full-Screen Daily Spin Wheel Screen (z-[75], strictly above BottomNavBar) */}
              {showDailySpin && (
                <DailySpinScreen
                  progress={progress}
                  onClose={() => {
                    setShowDailySpin(false);
                    const baseRoute = screenToRoute(
                      screenRef.current,
                      selectedGameRef.current,
                      activeRoomRef.current?.code,
                      false
                    );
                    syncBrowserUrl(baseRoute, 'replace');
                  }}
                  onOpenShop={() => {
                    setShowDailySpin(false);
                    const baseRoute = screenToRoute(
                      screenRef.current,
                      selectedGameRef.current,
                      activeRoomRef.current?.code,
                      false
                    );
                    syncBrowserUrl(baseRoute, 'replace');
                    setShopModalTab('gems');
                  }}
                  onRecordFreeSpinStart={handleRecordFreeSpinStart}
                  onCommitSpinOutcome={handleCommitSpinOutcome}
                  onCommitBoxReward={(res, txId) => handleOpenSurpriseBox(0, res, txId)}
                  onNotify={showToast}
                />
              )}

              {/* Slide-Up 7-Day Streak Sheet (z-[75] above BottomNavBar) */}
              {showStreakSheet && (
                <StreakSheet
                  progress={progress}
                  onClose={() => setShowStreakSheet(false)}
                  onClaimStreak={handleClaimStreak}
                  onLaunchChestUnboxing={(tier, res) =>
                    setDailyBoxUnboxing({ tier, result: res })
                  }
                />
              )}

              {/* Slide-Up Daily Quests Sheet (z-[75] above BottomNavBar) */}
              {showQuestsSheet && (
                <DailyQuestsSheet
                  progress={progress}
                  onClose={() => setShowQuestsSheet(false)}
                  onClaimQuest={handleClaimQuest}
                />
              )}

              {/* Daily Supply Box Cooldown Preview Sheet (z-[75]) */}
              {showDailyBoxPreview && (
                <DailyBoxPreviewSheet
                  progress={progress}
                  onClose={() => setShowDailyBoxPreview(false)}
                />
              )}

              {/* Slide-Out Utility AppDrawer (fixed inset-0 z-[85]) */}
              {showDrawer && (
                <AppDrawer
                  progress={progress}
                  onClose={() => setShowDrawer(false)}
                  onOpenStreakSheet={() => setShowStreakSheet(true)}
                  onTriggerDailyBox={handleTriggerDailyBox}
                  onOpenDailySpin={() => navigateTo({ kind: 'spin' }, 'push')}
                  onOpenQuestsSheet={() => setShowQuestsSheet(true)}
                  onOpenWorldMap={() => navigateTo({ kind: 'map', gameId: selectedGame }, 'push')}
                  onOpenShopThemes={() => setShopModalTab('themes')}
                  onOpenInstallApp={() => setShowInstallModal(true)}
                  onOpenLandingPage={() => {
                    setShowDrawer(false);
                    navigateTo({ kind: 'landing' }, 'push');
                  }}
                  onOpenPlayPass={() => setShowPlayPass(true)}
                  onToggleSound={handleToggleSound}
                  onSignOut={handleSignOut}
                />
              )}

              {/* NinjaPlay Pass Modal (z-[90]) & 10-Min Trial Expired Notice (z-[95]) */}
              <PlayPassModal
                isOpen={showPlayPass}
                progress={progress}
                onClose={() => setShowPlayPass(false)}
                onPurchasePlan={(planId) => backend.purchasePlayPass(planId)}
                onOpenGemStore={() => setShopModalTab('gems')}
              />

              <WelcomePassExpiredModal
                isOpen={showWelcomePassExpiredModal}
                onClose={() => setShowWelcomePassExpiredModal(false)}
                onOpenPlayPass={() => setShowPlayPass(true)}
              />

              {/* Cross-Platform Install Modal (z-[95]) */}
              <InstallAppModal
                isOpen={showInstallModal}
                onClose={() => setShowInstallModal(false)}
              />

              {/* Frameless Unboxing launched directly from Daily Box or Streak Day 6/7 */}
              {dailyBoxUnboxing && (
                <FramelessUnboxingStage
                  tier={dailyBoxUnboxing.tier}
                  result={dailyBoxUnboxing.result}
                  progress={progress}
                  onClose={() => setDailyBoxUnboxing(null)}
                />
              )}

              {/* Full-Viewport Overlay Portal Root (z-[85], strictly above DailySpinScreen z-[75] & BottomNavBar z-30) */}
              <div
                id="ninja-overlay-root"
                className="pointer-events-none absolute inset-0 z-[85]"
              />
            </div>
          </div>
          )}
        </ParticleBurstProvider>
      </GameProvider>
    </ThemeProvider>
  );
}

export default App;
