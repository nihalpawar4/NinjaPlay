import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import {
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
import { creditGems, debitGems, getGemBalance } from './services/gemLedger';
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
import { AvatarSvg } from './assets/svg/AnimalAvatars';
import { sfx } from './utils/sfx';

export function App() {
  return (
    <FlyingGemsProvider>
      <NinjaPlayAppShell />
    </FlyingGemsProvider>
  );
}

function getInitialBootScreen(): ScreenId {
  if (typeof window === 'undefined') return 'splash';
  const params = new URLSearchParams(window.location.search);
  const directPlay = params.get('play') === '1' || params.get('source') === 'pwa';
  if (directPlay || isRunningStandaloneOrNative()) {
    return 'splash';
  }
  return 'landing';
}

function NinjaPlayAppShell() {
  const { reservePendingGems, clearPendingDelta } = useFlyingGems();
  const [screen, setScreen] = useState<ScreenId>(() => getInitialBootScreen());
  const [authGate, setAuthGate] = useState<{
    status: AuthGateStatus;
    uid: string | null;
    email: string | null;
    displayName: string | null;
    progress: PlayerProgress | null;
  }>({ status: 'checking', uid: null, email: null, displayName: null, progress: null });
  const pendingBootRef = useRef(false);
  const screenRef = useRef<ScreenId>(screen);
  screenRef.current = screen;
  const [progress, setProgress] = useState<PlayerProgress>(() => backend.loadLocalProgress());
  const progressRef = useRef<PlayerProgress>(progress);
  progressRef.current = progress;
  const [onlinePlayers, setOnlinePlayers] = useState<OnlinePlayer[]>([]);
  const [selectedGame, setSelectedGame] = useState<GameId>('bingo25');
  const [activeLevel, setActiveLevel] = useState<number>(1);
  const [activeRoom, setActiveRoom] = useState<GameRoom | null>(null);
  const [activeTrial, setActiveTrial] = useState<ActiveTrialContext | null>(null);
  const [activeRival, setActiveRival] = useState<RivalModeConfig | null>(null);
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
  const [showStreakSheet, setShowStreakSheet] = useState(false);
  const [showQuestsSheet, setShowQuestsSheet] = useState(false);
  const [showDailyBoxPreview, setShowDailyBoxPreview] = useState(false);
  const [dailyBoxUnboxing, setDailyBoxUnboxing] = useState<{
    tier: BoxTier;
    result: BoxRewardResult;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [incomingInvite, setIncomingInvite] = useState<RoomInvite | null>(null);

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
      sfx.reward();
      setIncomingInvite(inv);
    });
    return () => {
      unsubProgress();
      unsubPresence();
      unsubInvites();
    };
  }, []);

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

  const routeFromGate = useCallback(
    (status: AuthGateStatus, gateProgress: PlayerProgress | null) => {
      if (status === 'signed_out') {
        setScreen('auth');
        return;
      }
      if (status === 'needs_profile') {
        setScreen('nickname');
        return;
      }
      if (status === 'ready') {
        if (gateProgress) {
          progressRef.current = gateProgress;
          setProgress(gateProgress);
          sfx.setMuted(gateProgress.soundMuted);
        }
        setScreen('home');
      }
    },
    []
  );

  useEffect(() => {
    const unsubGate = backend.subscribeAuthGate((snap) => {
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
        if (pendingBootRef.current && snap.status !== 'checking') {
          pendingBootRef.current = false;
          routeFromGate(snap.status, snap.progress);
        }
        return;
      }
      if (snap.status === 'signed_out') {
        setShowDrawer(false);
        setShopModalTab(null);
        setShowDailySpin(false);
        setShowStreakSheet(false);
        setShowQuestsSheet(false);
        setShowDailyBoxPreview(false);
        setActiveRoom(null);
        setActiveTrial(null);
        setActiveRival(null);
        setPendingGauntletVault(null);
        const fresh = createDefaultProgress();
        progressRef.current = fresh;
        setProgress(fresh);
        setScreen('auth');
      } else if (snap.status === 'needs_profile') {
        setShowDrawer(false);
        setShopModalTab(null);
        setScreen('nickname');
      } else if (
        snap.status === 'ready' &&
        (curScreen === 'auth' || curScreen === 'nickname')
      ) {
        routeFromGate('ready', snap.progress);
      }
    });
    return () => unsubGate();
  }, [routeFromGate]);

  const handleBootReady = (loaded: PlayerProgress) => {
    if (authGate.status === 'checking') {
      pendingBootRef.current = true;
      return;
    }
    routeFromGate(authGate.status, authGate.progress ?? loaded);
  };

  const handleSignOut = async () => {
    await backend.signOutUser();
    setShowDrawer(false);
    setShopModalTab(null);
    setShowDailySpin(false);
    setShowStreakSheet(false);
    setShowQuestsSheet(false);
    setShowDailyBoxPreview(false);
    setActiveRoom(null);
    setActiveTrial(null);
    setActiveRival(null);
    setPendingGauntletVault(null);
    const fresh = createDefaultProgress();
    progressRef.current = fresh;
    setProgress(fresh);
    setScreen('auth');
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
    if (tab === 'home') setScreen('home');
    else if (tab === 'trials') setScreen('trials');
    else if (tab === 'games') setScreen('games');
    else if (tab === 'rewards') {
      setScreen('rewards');
    } else if (tab === 'ranks') {
      setRanksInitialMode('leaderboard');
      setScreen('ranks');
    }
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
    const unlockedHeroes =
      result.unlockedHero && !base.unlockedHeroes.includes(result.unlockedHero)
        ? [...base.unlockedHeroes, result.unlockedHero]
        : base.unlockedHeroes;

    const unlockedPets =
      result.unlockedPet && !base.unlockedPets.includes(result.unlockedPet)
        ? [...base.unlockedPets, result.unlockedPet]
        : base.unlockedPets;

    const unlockedAvatars =
      result.unlockedAvatar && !base.unlockedAvatars.includes(result.unlockedAvatar)
        ? [...base.unlockedAvatars, result.unlockedAvatar]
        : base.unlockedAvatars;

    const unlockedThemes =
      result.unlockedTheme && !base.unlockedThemes.includes(result.unlockedTheme)
        ? [...base.unlockedThemes, result.unlockedTheme]
        : base.unlockedThemes;

    const nextShards = applyShardRewardToRecord(base.shards, result.shardReward);

    return {
      ...base,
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
    setSelectedGame(gameId);
    setActiveRival(null);
    setActiveTrial(null);
    const lv = levelOverride ?? progress.gameLevels[gameId] ?? 1;
    const created = await backend.createRoom(progress, gameId, lv, undefined, format);
    setActiveRoom(created);
    setScreen('lobby');
  };

  const handleJoinRoomCodeFlow = async (code: string): Promise<boolean> => {
    const joined = await backend.joinRoom(code, progress);
    if (!joined) return false;
    setActiveRival(null);
    setActiveTrial(null);
    setActiveRoom(joined);
    setSelectedGame(joined.gameId);
    if (joined.status === 'playing') {
      setActiveLevel(joined.level);
      setScreen('playing');
    } else {
      setScreen('lobby');
    }
    return true;
  };

  const handleInvitePlayer = async (player: OnlinePlayer) => {
    let room = activeRoom;
    if (!room) {
      room = await backend.createRoom(progress, 'bingo25', progress.gameLevels.bingo25 ?? 1);
      setActiveRoom(room);
    }
    await backend.sendInvite(progress, room.code, room.gameId, player.id);
    showToast(`Invited ${player.name} to Room ${room.code}!`);
  };

  const handleAcceptInvite = async () => {
    if (!incomingInvite) return;
    const inv = incomingInvite;
    const joined = await backend.joinRoom(inv.roomCode, progress);
    setIncomingInvite(null);
    backend.dismissInvite(progress.playerId, inv.id).catch(() => {});
    if (joined) {
      setActiveRoom(joined);
      setSelectedGame(joined.gameId);
      setScreen('lobby');
    }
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
        unlockedHeroes:
          item.targetType === 'hero' && !prev.unlockedHeroes.includes(item.targetId as HeroId)
            ? [...prev.unlockedHeroes, item.targetId as HeroId]
            : prev.unlockedHeroes,
        equippedHero: item.targetType === 'hero' ? (item.targetId as HeroId) : prev.equippedHero,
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
    !pendingGauntletVault;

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
              onPlayWeb={(preselectGameId) => {
                if (preselectGameId) {
                  setSelectedGame(preselectGameId);
                }
                setScreen('splash');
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
                {screen === 'splash' && <SplashLoader onReady={handleBootReady} />}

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
                    onComplete={() => setScreen('home')}
                    onSwitchAccount={handleSignOut}
                  />
                )}

                {screen === 'home' && (
                  <HomeHub
                    progress={progress}
                    onlineCount={onlinePlayers.length}
                    onNavigateTab={handleTabSelect}
                    onOpenOnline={() => {
                      setRanksInitialMode('online');
                      setScreen('ranks');
                    }}
                    onOpenShop={(t) => setShopModalTab(t ?? 'heroes')}
                    onOpenCreateRoom={() => {
                      setActiveRoom(null);
                      setScreen('lobby');
                    }}
                    onQuickSelectGame={(gameId) => {
                      setSelectedGame(gameId);
                      setActiveLevel(progress.gameLevels[gameId] ?? 1);
                      setScreen('map');
                    }}
                    onClaimQuest={handleClaimQuest}
                    onToggleSound={handleToggleSound}
                    onOpenDailySpin={() => setShowDailySpin(true)}
                    onOpenDrawer={() => setShowDrawer(true)}
                    onOpenQuests={() => setShowQuestsSheet(true)}
                  />
                )}

                {screen === 'trials' && (
                  <TrialsScreen
                    progress={progress}
                    players={onlinePlayers}
                    onBack={() => setScreen('home')}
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
                    onlineCount={onlinePlayers.length}
                    selectedGame={selectedGame}
                    onSelectGame={setSelectedGame}
                    onBack={() => setScreen('home')}
                    onOpenShop={() => setShopModalTab('gems')}
                    onOpenOnline={() => {
                      setRanksInitialMode('online');
                      setScreen('ranks');
                    }}
                    onCreateRoom={handleCreateRoomFlow}
                    onJoinRoomCode={handleJoinRoomCodeFlow}
                    onStartSoloLevel={(gameId, lv) => {
                      setActiveTrial(null);
                      setActiveRoom(null);
                      setActiveRival(null);
                      setSelectedGame(gameId);
                      setActiveLevel(lv);
                      setScreen('playing');
                    }}
                    onStartRivalDuel={(gameId, lv, rival) => {
                      setActiveTrial(null);
                      setActiveRoom(null);
                      setActiveRival(rival);
                      setSelectedGame(gameId);
                      setActiveLevel(lv);
                      setScreen('playing');
                    }}
                    onPlaySoloMap={(gameId) => {
                      setSelectedGame(gameId);
                      setActiveLevel(progress.gameLevels[gameId] ?? 1);
                      setScreen('map');
                    }}
                    launcherRequest={launcherRequest}
                    onClearLauncherRequest={() => setLauncherRequest(null)}
                  />
                )}

                {screen === 'map' && (
                  <WorldMap
                    progress={progress}
                    gameId={selectedGame}
                    onBack={() => setScreen('games')}
                    onOpenShop={() => setShopModalTab('gems')}
                    onOpenSettings={() => setShopModalTab('themes')}
                    onOpenOnline={() => {
                      setRanksInitialMode('online');
                      setScreen('ranks');
                    }}
                    onNavigateTab={handleTabSelect}
                    onOpenRivalMode={(gameId) => {
                      setSelectedGame(gameId);
                      setLauncherRequest({ gameId, mode: 'rival' });
                      setScreen('games');
                    }}
                    onPlayLevel={(gameId, lv) => {
                      setActiveTrial(null);
                      setActiveRoom(null);
                      setActiveRival(null);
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
                    onBack={() => setScreen('home')}
                    onOpenShop={() => setShopModalTab('gems')}
                    onOpenDrawer={() => setShowDrawer(true)}
                    onOpenDailySpin={() => setShowDailySpin(true)}
                    onOpenStreakSheet={() => setShowStreakSheet(true)}
                    onTriggerDailyBox={handleTriggerDailyBox}
                    onOpenSurpriseBox={handleOpenSurpriseBox}
                  />
                )}

                {screen === 'ranks' && (
                  <LiveRanks
                    initialMode={ranksInitialMode}
                    progress={progress}
                    players={onlinePlayers}
                    onBack={() => setScreen('home')}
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
                    onBack={() => setScreen('games')}
                    onLaunchMatch={(room) => {
                      setActiveTrial(null);
                      setActiveRival(null);
                      setActiveRoom(room);
                      setSelectedGame(room.gameId);
                      setActiveLevel(room.level);
                      setScreen('playing');
                    }}
                    onNotify={showToast}
                  />
                )}

                {screen === 'playing' && (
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
                        setActiveRoom(null);
                        setActiveTrial(null);
                        setActiveRival(null);
                        setScreen(wasTrial ? 'trials' : wasRival ? 'games' : 'map');
                      }}
                      onSwitchRival={() => {
                        setActiveRoom(null);
                        setActiveTrial(null);
                        setActiveRival(null);
                        setLauncherRequest({ gameId: selectedGame, mode: 'rival' });
                        setScreen('games');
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

              {/* Live Room Invite Toast Banner (z-[105] above BottomNav & Sheets) */}
              {incomingInvite && (
                <div className="fixed top-3 left-1/2 -translate-x-1/2 w-[calc(100%-24px)] max-w-[406px] z-[105] hud-panel rounded-2xl p-2.5 flex items-center justify-between gap-2 border-lime-400/70 animate-pop-in">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-9 h-9 rounded-full border border-amber-300 overflow-hidden shrink-0">
                      <AvatarSvg avatarId={incomingInvite.fromAvatar} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-white truncate">
                        {incomingInvite.fromName} invited you!
                      </p>
                      <p className="text-[10px] font-bold text-lime-300">
                        Room {incomingInvite.roomCode} &bull; {incomingInvite.gameId.toUpperCase()}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={handleAcceptInvite}
                      className="btn-gold-glow px-3 py-1 rounded-xl text-xs"
                    >
                      JOIN
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const inv = incomingInvite;
                        setIncomingInvite(null);
                        backend.dismissInvite(progress.playerId, inv.id).catch(() => {});
                      }}
                      className="px-2 py-1 rounded-lg bg-slate-800 text-[10px] font-bold text-slate-300"
                    >
                      X
                    </button>
                  </div>
                </div>
              )}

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
                  onClose={() => setShowDailySpin(false)}
                  onOpenShop={() => {
                    setShowDailySpin(false);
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
                  onOpenDailySpin={() => setShowDailySpin(true)}
                  onOpenQuestsSheet={() => setShowQuestsSheet(true)}
                  onOpenWorldMap={() => {
                    setActiveLevel(progress.gameLevels[selectedGame] ?? 1);
                    setScreen('map');
                  }}
                  onOpenShopThemes={() => setShopModalTab('themes')}
                  onOpenInstallApp={() => setShowInstallModal(true)}
                  onOpenLandingPage={() => {
                    setShowDrawer(false);
                    setScreen('landing');
                  }}
                  onToggleSound={handleToggleSound}
                  onSignOut={handleSignOut}
                />
              )}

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
