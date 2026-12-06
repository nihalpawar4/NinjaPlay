import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GameComponentProps } from '../registry';
import { getRivalMeta } from '../../data/rivals';
import { resolveMatchOutcomeMeta } from '../../engine/trialsEngine';
import { getGlowTrailsLevel } from '../../engine/levelEngine';
import { GlowTrailsEngine, SPIRIT_PALETTES, resolveSpiritPalette } from './glowEngine';
import { GlowTrailsRenderer } from './glowRenderer';
import { AvatarId, GameRoom } from '../../types/game';
import { useGameContext } from '../../context/GameContext';
import { backend } from '../../services/backend';
import { asArray, asRecord } from '../../utils/rtdbSafe';
import { getPlayerIdentity } from '../../utils/playerIdentity';
import { BotAvatarIcon, BotBadge, BotTakeoverNoticePill } from '../../components/BotAvatarIcon';
import { useRoomMatchLifecycle } from '../../hooks/useRoomMatchLifecycle';
import { sfx } from '../../utils/sfx';
import { useParticleBurst } from '../../components/ParticleBurst';
import { MatchResultOverlay } from '../../components/MatchResultOverlay';
import { HelpGuideButton, HowToPlayModal } from '../../components/HowToPlayModal';
import { LevelTwistBanner } from '../../components/LevelTwistBanner';
import { hasSeenTutorial } from '../../data/gameInstructions';
import { BackRoundButton, PauseHudButton, SoundHudButton } from '../../components/HudChrome';
import { NinjaPlayLogo } from '../../assets/svg/Icons';
import {
  FloatingTouchRing,
  TouchControlHint,
  useAutoFadeControlHint,
  useControlModePreference,
  useGameTouchControls,
} from '../../hooks/useGameTouchControls';

interface HudSnapshot {
  remainingSec: number;
  livesRemaining: number;
  humanPct: number;
  eliminations: number;
  dashCooldown: number;
  dashActive: boolean;
  leaderSlots: Array<{
    slotId: number;
    id: string;
    name: string;
    label: string;
    pct: number;
    core: string;
    glow: string;
    isSelf: boolean;
    isBotControlled?: boolean;
    teamName: 'GOLD' | 'EMERALD' | null;
  }>;
}

interface GlowOutcome {
  won: boolean;
  reason: GlowTrailsEngine['endReason'];
  stars: number;
  gemsEarned: number;
  bestPct: number;
  eliminations: number;
}

const LifeGemSvg: React.FC<{ active: boolean }> = ({ active }) => (
  <svg viewBox="0 0 20 20" className="w-3.5 h-3.5" fill="none">
    <polygon
      points="10,2 17,9 10,18 3,9"
      fill={active ? '#FF7043' : 'rgba(15, 23, 36, 0.72)'}
      stroke={active ? '#FFE8D1' : 'rgba(148, 163, 184, 0.35)'}
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    {active && <polygon points="10,3.5 14,9 10,9.5 6,9" fill="#FFFFFF" fillOpacity="0.45" />}
  </svg>
);

const DoubleChevronSvg: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 28 24" className={className} fill="none">
    <path
      d="M5 4 L13 12 L5 20"
      stroke="currentColor"
      strokeWidth="3.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M15 4 L23 12 L15 20"
      stroke="currentColor"
      strokeWidth="3.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const GlowTrailsGame: React.FC<GameComponentProps> = ({
  level,
  progress,
  room: initialRoom,
  trialContext,
  rivalMode,
  onExit,
  onSwitchRival,
  onPlayVsBot,
  onCreateNewRoom,
  onReturnToLobby,
  onWinLevel,
  onTrialComplete,
  onProgressTick,
  onSelectNextLevel,
}) => {
  const { progress: ctxProgress, updateProgress } = useGameContext();
  const activeProgress = ctxProgress ?? progress;
  const [controlMode] = useControlModePreference();
  const levelCfg = useMemo(() => getGlowTrailsLevel(level), [level]);
  const { burst, burstCenter } = useParticleBurst();

  const [liveRoom, setLiveRoom] = useState<GameRoom | null>(initialRoom ?? null);
  const isRoomMatch = Boolean(liveRoom?.code || initialRoom?.code);
  const effectiveRivalMode = isRoomMatch ? null : rivalMode;
  const { sortedRoomPlayers, effectiveHostUid, botNotice } = useRoomMatchLifecycle(
    isRoomMatch ? liveRoom : null,
    progress.playerId
  );
  const effectiveHostUidRef = useRef<string>(effectiveHostUid);
  effectiveHostUidRef.current = effectiveHostUid;
  const lastRoomMatchIdRef = useRef<string | null>(
    initialRoom?.glowTrailsMatch?.matchId ?? null
  );

  const [runSeed, setRunSeed] = useState(1);
  const [outcome, setOutcome] = useState<GlowOutcome | null>(null);
  const [modalMode, setModalMode] = useState<'guide' | 'pause' | null>(() =>
    hasSeenTutorial('glowtrails') ? null : 'guide'
  );
  const showHowToPlay = modalMode !== null;
  const pausedRef = useRef<boolean>(showHowToPlay);
  pausedRef.current = showHowToPlay;
  const { visible: hintVisible, dismissHint } = useAutoFadeControlHint(
    `${levelCfg.level}_${runSeed}_${controlMode}`,
    controlMode === 'touch'
  );
  const handleToggleSound = useCallback(() => {
    const muted = sfx.toggleMute();
    updateProgress?.((prev) => ({ ...prev, soundMuted: muted }));
  }, [updateProgress]);
  const runSeedRef = useRef(runSeed);
  runSeedRef.current = runSeed;
  const [joyVec, setJoyVec] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [hud, setHud] = useState<HudSnapshot>({
    remainingSec: levelCfg.durationSec,
    livesRemaining: levelCfg.livesCount ?? 3,
    humanPct: 1.5,
    eliminations: 0,
    dashCooldown: 0,
    dashActive: false,
    leaderSlots: [],
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GlowTrailsEngine | null>(null);
  const rendererRef = useRef<GlowTrailsRenderer | null>(null);
  const outcomeLockedRef = useRef(false);
  const lastHudSyncRef = useRef(0);
  const lastRoomSyncRef = useRef(0);
  const liveRoomRef = useRef<GameRoom | null>(liveRoom);
  liveRoomRef.current = liveRoom;

  // Steering refs (joystick pointer + desktop keys)
  const joyDragRef = useRef<{
    active: boolean;
    pointerId: number;
    originX: number;
    originY: number;
  }>({ active: false, pointerId: -1, originX: 0, originY: 0 });
  const pressedKeysRef = useRef<Set<string>>(new Set());

  // Build participant roster when running inside Live Room (Strictly real players, ZERO bots!) OR Vs Rival Duel
  const roomParticipants = useMemo(() => {
    if (effectiveRivalMode && !isRoomMatch) {
      const rivalMeta = getRivalMeta(effectiveRivalMode.rivalId);
      return [
        {
          id: progress.playerId,
          name: progress.playerName,
          avatarId: progress.avatarId as AvatarId,
          isHuman: true,
          isBot: false,
          colorIdx: 0,
          colorHex: '#E6495C',
          accentHex: '#FDA4AF',
          isTeammate: false,
          teamName: null as 'GOLD' | 'EMERALD' | null,
        },
        {
          id: `rival_${effectiveRivalMode.rivalId}`,
          name: effectiveRivalMode.name,
          avatarId: rivalMeta.avatarId,
          isHuman: false,
          isBot: true,
          colorIdx: 1,
          colorHex: '#2B8AE2',
          accentHex: '#93C5FD',
          isTeammate: false,
          teamName: null as 'GOLD' | 'EMERALD' | null,
        },
      ];
    }
    if (!isRoomMatch || !liveRoom) return undefined;

    const ordered = sortedRoomPlayers;
    if (ordered.length === 0) return undefined;

    const mode = liveRoom.roomFormat === 'team_2v2' ? 'team' : 'ffa';
    return ordered.map((p) => {
      const identity = getPlayerIdentity(p.id, progress.playerId, ordered, mode);
      return {
        id: p.id,
        name: identity.label,
        avatarId: p.avatarId,
        isHuman: p.id === progress.playerId,
        isBot: false,
        colorIdx: identity.slotIndex % SPIRIT_PALETTES.length,
        colorHex: identity.colorHex,
        accentHex: identity.accentHex,
        isTeammate: identity.isTeammate,
        teamName: identity.teamName,
      };
    });
  }, [isRoomMatch, liveRoom, progress.avatarId, progress.playerId, progress.playerName, effectiveRivalMode, sortedRoomPlayers]);

  // Keep engine bot-takeover flags & host authority synchronized whenever players disconnect/rejoin
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng || !isRoomMatch) return;
    const botIds = new Set(
      sortedRoomPlayers
        .filter((p) => p.isBotControlled && p.id !== progress.playerId)
        .map((p) => p.id)
    );
    eng.setRoomBotTakeoverState(botIds, effectiveHostUid === progress.playerId);
  }, [effectiveHostUid, isRoomMatch, progress.playerId, sortedRoomPlayers]);

  // Publish live courtyard presence
  useEffect(() => {
    backend.publishPresence(progress, 'Glow Trails');
  }, [progress]);

  // Subscribe to Room updates (15-20Hz spirit packets + Rematch relaunch)
  useEffect(() => {
    if (!initialRoom?.code) return;
    const unsub = backend.subscribeRoom(initialRoom.code, (updated) => {
      if (!updated) return;
      setLiveRoom(updated);
      const match = updated.glowTrailsMatch;
      if (
        match &&
        lastRoomMatchIdRef.current &&
        match.matchId !== lastRoomMatchIdRef.current &&
        updated.status === 'playing'
      ) {
        lastRoomMatchIdRef.current = match.matchId;
        outcomeLockedRef.current = false;
        setOutcome(null);
        setRunSeed((s) => s + 1);
        return;
      }
      if (match?.matchId) {
        lastRoomMatchIdRef.current = match.matchId;
      }
      const safePackets = asRecord(match?.packets);
      if (Object.keys(safePackets).length > 0 && engineRef.current) {
        engineRef.current.applyRemotePackets(safePackets);
      }
    });
    return unsub;
  }, [initialRoom?.code]);

  const finishMatch = useCallback(
    (eng: GlowTrailsEngine) => {
      if (outcomeLockedRef.current) return;
      outcomeLockedRef.current = true;

      const human = eng.getHumanSpirit();
      const peakPct = Math.max(eng.bestTerritoryPct, human.territoryPct);
      const won = eng.victory;

      let stars = 0;
      if (won) {
        stars =
          peakPct >= levelCfg.targetPercent + 10 ||
          eng.totalEliminations >= 2 ||
          eng.livesRemaining === 3
            ? 3
            : peakPct >= levelCfg.targetPercent || eng.totalEliminations >= 1
            ? 2
            : 1;
      }

      const isTeam2v2 = liveRoomRef.current?.roomFormat === 'team_2v2';
      let effectiveWon = eng.victory;
      if (isTeam2v2 && liveRoomRef.current) {
        const roomPlayers = asArray(liveRoomRef.current.players);
        const myTeam = roomPlayers.find((rp) => rp.id === progress.playerId)?.team ?? 'gold';
        const goldTotal = eng.spirits
          .filter((s) => (roomPlayers.find((rp) => rp.id === s.id)?.team ?? 'gold') === 'gold')
          .reduce((acc, s) => acc + s.territoryPct, 0);
        const emeraldTotal = eng.spirits
          .filter((s) => roomPlayers.find((rp) => rp.id === s.id)?.team === 'emerald')
          .reduce((acc, s) => acc + s.territoryPct, 0);
        effectiveWon = myTeam === 'gold' ? goldTotal >= emeraldTotal : emeraldTotal >= goldTotal;
      }

      const meta = resolveMatchOutcomeMeta({
        gameId: 'glowtrails',
        level,
        baseWon: effectiveWon,
        stars,
        progress,
        inMatchBonus: eng.totalEliminations + (effectiveWon ? levelCfg.bonusGemsOnClear ?? 0 : 0),
        closeEffort: peakPct >= 15,
        metricValue: peakPct,
        trialContext,
        rivalMode: effectiveRivalMode,
      });

      const matchId = liveRoomRef.current?.code
        ? `${liveRoomRef.current.code}_${runSeedRef.current}`
        : effectiveRivalMode
        ? `glow_${effectiveRivalMode.rivalId}_${runSeedRef.current}_${Date.now()}`
        : `glow_${level}_${runSeedRef.current}`;

      setOutcome({
        won: meta.won,
        reason: eng.endReason,
        stars: meta.stars,
        gemsEarned: meta.gemsEarned,
        bestPct: peakPct,
        eliminations: eng.totalEliminations,
      });

      if (meta.isTrial) {
        if (meta.won) {
          sfx.win();
          burstCenter('gold', 46);
        } else {
          sfx.lose();
        }
        onTrialComplete?.({
          won: meta.won,
          stars: meta.stars,
          gemsEarned: meta.gemsEarned,
          metricValue: peakPct,
          matchId,
        });
        onProgressTick?.('matches', 1);
      } else if (meta.won) {
        sfx.win();
        burstCenter('gold', 46);
        onWinLevel({
          gameId: 'glowtrails',
          level,
          stars: meta.stars,
          gemsEarned: meta.gemsEarned,
          linesCompleted: Math.max(1, eng.totalEliminations + 1),
          bestTerritoryPct: peakPct,
          matchId,
          rivalId: effectiveRivalMode?.rivalId,
        });
      } else {
        sfx.lose();
        onProgressTick?.('matches', 1, meta.gemsEarned, matchId);
      }

      const r = liveRoomRef.current;
      if (r && effectiveHostUidRef.current === progress.playerId && r.glowTrailsMatch) {
        backend
          .updateRoom({
            ...r,
            status: 'finished',
            glowTrailsMatch: {
              ...r.glowTrailsMatch,
              status: 'finished',
              winnerId: effectiveWon ? progress.playerId : null,
            },
            updatedAt: Date.now(),
          })
          .catch(() => {});
      }
    },
    [burstCenter, effectiveRivalMode, level, onProgressTick, onTrialComplete, onWinLevel, progress, trialContext]
  );

  // Main 60 FPS Courtyard Game Loop
  useEffect(() => {
    outcomeLockedRef.current = false;
    setOutcome(null);
    setJoyVec({ x: 0, y: 0 });

    const eng = new GlowTrailsEngine(
      levelCfg,
      {
        id: progress.playerId,
        name: progress.playerName,
        avatarId: progress.avatarId as AvatarId,
      },
      roomParticipants,
      {
        onCapture: (slotId, addedPct) => {
          const mySlot = engineRef.current?.getHumanSpirit().slotId ?? 1;
          if (slotId === mySlot) {
            if (addedPct >= 0.8) {
              sfx.playTerritoryCapture(addedPct >= 6.5);
              onProgressTick?.('lines', 1);
            }
            if (addedPct >= 6.5) {
              burstCenter('gold', 18);
            }
          }
        },
        onElimination: (killerSlotId, victimSlotId) => {
          const mySlot = engineRef.current?.getHumanSpirit().slotId ?? 1;
          if (killerSlotId === mySlot || victimSlotId === mySlot) {
            sfx.playTrailCut();
            if (killerSlotId === mySlot) {
              burstCenter('emerald', 16);
              onProgressTick?.('calls', 1);
            }
          }
        },
        onDash: (slotId) => {
          const mySlot = engineRef.current?.getHumanSpirit().slotId ?? 1;
          if (slotId === mySlot) sfx.playDash();
        },
        onPadBoost: (slotId) => {
          const mySlot = engineRef.current?.getHumanSpirit().slotId ?? 1;
          if (slotId === mySlot) sfx.reward();
        },
      },
      effectiveRivalMode?.skillFactor
    );

    const ren = new GlowTrailsRenderer(levelCfg, eng.gridW, eng.gridH);
    if (isRoomMatch) {
      const botIds = new Set(
        sortedRoomPlayers
          .filter((p) => p.isBotControlled && p.id !== progress.playerId)
          .map((p) => p.id)
      );
      eng.setRoomBotTakeoverState(botIds, effectiveHostUidRef.current === progress.playerId);
    }
    engineRef.current = eng;
    rendererRef.current = ren;

    let rafId = 0;
    let lastNow = performance.now();

    const frame = (now: number) => {
      const dtSec = Math.min(0.05, Math.max(0.002, (now - lastNow) / 1000));
      lastNow = now;

      if (!pausedRef.current) {
        // Apply continuous keyboard steering vector if held
        if (pressedKeysRef.current.size > 0 && !joyDragRef.current.active) {
          let kx = 0;
          let ky = 0;
          const ks = pressedKeysRef.current;
          if (ks.has('ArrowLeft') || ks.has('KeyA')) kx -= 1;
          if (ks.has('ArrowRight') || ks.has('KeyD')) kx += 1;
          if (ks.has('ArrowUp') || ks.has('KeyW')) ky -= 1;
          if (ks.has('ArrowDown') || ks.has('KeyS')) ky += 1;
          if (kx !== 0 || ky !== 0) {
            eng.setHumanDirection(Math.atan2(ky, kx));
          }
        }

        eng.step(dtSec);
      }

      // Render high-DPI Canvas scene cleanly
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const cssW = canvas.clientWidth || 360;
          const cssH = canvas.clientHeight || 560;
          const targetW = Math.round(cssW * dpr);
          const targetH = Math.round(cssH * dpr);
          if (canvas.width !== targetW || canvas.height !== targetH) {
            canvas.width = targetW;
            canvas.height = targetH;
          }
          ctx.save();
          ctx.scale(dpr, dpr);
          ren.render(ctx, eng, cssW, cssH, dpr);
          ctx.restore();
        }
      }

      // Sync React HUD counters smoothly (~15 Hz)
      if (now - lastHudSyncRef.current > 66) {
        lastHudSyncRef.current = now;
        const human = eng.getHumanSpirit();
        const sorted = [...eng.spirits].sort((a, b) => b.territoryPct - a.territoryPct);
        const topRival = sorted.find((s) => !s.isHuman) ?? sorted[0];
        const hudSpirits = eng.isRoomMode
          ? sorted
          : [human, ...(topRival && topRival.slotId !== human.slotId ? [topRival] : [])];
        setHud({
          remainingSec: Math.ceil(eng.remainingSec),
          livesRemaining: eng.livesRemaining,
          humanPct: human.territoryPct,
          eliminations: eng.totalEliminations,
          dashCooldown: human.dashCooldown,
          dashActive: human.dashTimer > 0,
          leaderSlots: hudSpirits.map((s) => {
            const pal = resolveSpiritPalette(s);
            return {
              slotId: s.slotId,
              id: s.id,
              name: eng.isRoomMode ? (s.isHuman ? `YOU • ${s.name}` : s.name) : pal.label,
              label: `${eng.isRoomMode ? s.name : pal.label} ${Math.round(s.territoryPct)}%`,
              pct: s.territoryPct,
              core: pal.core,
              glow: pal.glow,
              isSelf: s.isHuman,
              isBotControlled: Boolean(s.isBotControlled),
              teamName: s.teamName ?? null,
            };
          }),
        });
      }

      // Throttled 8.5 Hz Multiplayer Room Packet Sync (self + host-driven bot takeover spirits)
      const currentRoom = liveRoomRef.current;
      if (
        currentRoom &&
        !eng.ended &&
        currentRoom.status === 'playing' &&
        currentRoom.glowTrailsMatch &&
        now - lastRoomSyncRef.current > 115
      ) {
        lastRoomSyncRef.current = now;
        const packet = eng.exportHumanPacket();
        backend.updateGlowPacket(currentRoom.code, progress.playerId, packet).catch(() => {});
        if (effectiveHostUidRef.current === progress.playerId) {
          for (const s of eng.spirits) {
            if (s.isBotControlled && s.id !== progress.playerId) {
              backend
                .updateGlowPacket(currentRoom.code, s.id, eng.exportSpiritPacket(s))
                .catch(() => {});
            }
          }
        }
      }

      if (eng.ended && !outcomeLockedRef.current) {
        finishMatch(eng);
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      ren.dispose();
      engineRef.current = null;
      rendererRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [levelCfg, runSeed, rivalMode?.rivalId]);

  // Desktop Keyboard Steering & Space Dash
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (outcomeLockedRef.current) return;
      if (
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'KeyW' ||
        e.code === 'KeyA' ||
        e.code === 'KeyS' ||
        e.code === 'KeyD'
      ) {
        e.preventDefault();
        dismissHint();
        pressedKeysRef.current.add(e.code);
      } else if (e.code === 'Space') {
        e.preventDefault();
        dismissHint();
        engineRef.current?.triggerHumanDash();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      pressedKeysRef.current.delete(e.code);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [dismissHint]);

  const triggerDashAt = useCallback(
    (clientX: number, clientY: number) => {
      if (pausedRef.current || outcomeLockedRef.current) return;
      if (engineRef.current?.triggerHumanDash()) {
        burst(clientX, clientY, 'gold', 12);
      } else {
        sfx.softTap();
      }
    },
    [burst]
  );

  const { ring, handlers: touchHandlers } = useGameTouchControls<HTMLDivElement>({
    disabled: controlMode !== 'touch' || showHowToPlay || Boolean(outcome),
    maxRadius: 16,
    recenterDistance: 44,
    onAnyInput: dismissHint,
    onPrimaryMove: ({ dx, dy }) => {
      if (Math.hypot(dx, dy) > 4) {
        engineRef.current?.setHumanDirection(Math.atan2(dy, dx));
      }
    },
    onSecondaryDown: ({ clientX, clientY }) => {
      triggerDashAt(clientX, clientY);
    },
    onDoubleTap: ({ clientX, clientY }) => {
      triggerDashAt(clientX, clientY);
    },
  });

  // Analog Joystick & Left-Half Arena Drag Handlers
  const updateJoystickFromPointer = (clientX: number, clientY: number) => {
    const dx = clientX - joyDragRef.current.originX;
    const dy = clientY - joyDragRef.current.originY;
    const maxR = 28;
    const dist = Math.hypot(dx, dy);
    if (dist > 3) {
      const clampedR = Math.min(maxR, dist);
      const ang = Math.atan2(dy, dx);
      setJoyVec({
        x: (Math.cos(ang) * clampedR) / maxR,
        y: (Math.sin(ang) * clampedR) / maxR,
      });
      engineRef.current?.setHumanDirection(ang);
    }
  };

  const handleJoystickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pausedRef.current || outcomeLockedRef.current) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    joyDragRef.current = {
      active: true,
      pointerId: e.pointerId,
      originX: rect.left + rect.width * 0.5,
      originY: rect.top + rect.height * 0.5,
    };
    updateJoystickFromPointer(e.clientX, e.clientY);
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (outcomeLockedRef.current || pausedRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    joyDragRef.current = {
      active: true,
      pointerId: e.pointerId,
      originX: e.clientX,
      originY: e.clientY,
    };
  };

  const handlePointerMoveShared = (e: React.PointerEvent<HTMLElement>) => {
    if (!joyDragRef.current.active || joyDragRef.current.pointerId !== e.pointerId) return;
    updateJoystickFromPointer(e.clientX, e.clientY);
  };

  const handlePointerUpShared = (e: React.PointerEvent<HTMLElement>) => {
    if (joyDragRef.current.pointerId !== e.pointerId) return;
    joyDragRef.current.active = false;
    setJoyVec({ x: 0, y: 0 });
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleDashClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (pausedRef.current || outcomeLockedRef.current) return;
    if (engineRef.current?.triggerHumanDash()) {
      burst(e.clientX, e.clientY, 'gold', 12);
    } else {
      sfx.softTap();
    }
  };

  const handleRetry = () => {
    sfx.click();
    setRunSeed((s) => s + 1);
  };

  const mins = Math.floor(hud.remainingSec / 60);
  const secs = hud.remainingSec % 60;
  const formattedTime = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  const isUrgent = hud.remainingSec <= 10;
  const dashCooldownPct = Math.max(0, Math.min(1, 1 - hud.dashCooldown / 4.2));
  const targetRatioPct = Math.min(100, (hud.humanPct / Math.max(1, levelCfg.targetPercent)) * 100);

  const displayedLeaderSlots = useMemo(() => {
    if (hud.leaderSlots.length > 0) return hud.leaderSlots;
    if (!isRoomMatch || !roomParticipants) return [];
    return roomParticipants.map((p) => {
      const pal = resolveSpiritPalette({
        colorIdx: p.colorIdx,
        colorHex: p.colorHex,
        accentHex: p.accentHex,
      });
      return {
        id: p.id,
        name: p.name,
        label: `${p.name} 2%`,
        pct: 2,
        core: pal.core,
        glow: pal.glow,
        isSelf: p.id === progress.playerId,
        isBotControlled: sortedRoomPlayers.some((rp) => rp.id === p.id && rp.isBotControlled),
        isTeammate: p.isTeammate,
        teamName: p.teamName,
      };
    });
  }, [hud.leaderSlots, isRoomMatch, progress.playerId, roomParticipants, sortedRoomPlayers]);

  const leadingTwo = displayedLeaderSlots.slice(0, 2);
  const leftSlot = leadingTwo[0] ?? {
    label: `Coral ${Math.round(hud.humanPct)}%`,
    pct: hud.humanPct,
    core: '#FF7A59',
    glow: '#FFAA8E',
  };
  const rightSlot = leadingTwo[1] ?? {
    label: 'Mint 1%',
    pct: 1,
    core: '#34D399',
    glow: '#A7F3D0',
  };

  return (
    <div
      {...(controlMode === 'touch' ? touchHandlers : {})}
      className="fixed inset-0 z-[40] max-w-[430px] w-full mx-auto h-[100dvh] overflow-hidden select-none touch-none bg-[#090E17]"
      style={{ touchAction: 'none', WebkitUserSelect: 'none', userSelect: 'none' }}
    >
      <BotTakeoverNoticePill message={botNotice} />
      {/* Full-Bleed High-DPI Glow Trails Courtyard Canvas */}
      <canvas
        ref={canvasRef}
        {...(controlMode === 'classic'
          ? {
              onPointerDown: handleCanvasPointerDown,
              onPointerMove: handlePointerMoveShared,
              onPointerUp: handlePointerUpShared,
              onPointerCancel: handlePointerUpShared,
            }
          : {})}
        className="w-full h-full block touch-none"
      />
      {controlMode === 'touch' && <FloatingTouchRing ring={ring} />}

      {/* Top Floating Dark-Frosted Gold-Rimmed HUD Bar (Zero Black Bars) */}
      <header
        data-hud-control="true"
        className="pointer-events-none absolute top-0 inset-x-0 z-20 px-2.5 pt-[max(10px,env(safe-area-inset-top))]"
      >
        <div className="pointer-events-auto hud-panel rounded-2xl px-2 py-1.5 flex items-center justify-between gap-1.5 border border-amber-300/35 bg-slate-950/70 backdrop-blur-md shadow-[0_8px_24px_rgba(0,0,0,0.65)]">
          {/* Left: Back Arrow + Logo + Compact Lv. X Pill */}
          <div className="flex items-center gap-1.5 shrink-0">
            <div className="scale-90 origin-left -mr-1">
              <BackRoundButton
                onClick={() => {
                  sfx.click();
                  onExit();
                }}
              />
            </div>
            <NinjaPlayLogo className="w-8 h-8 shrink-0 rounded-lg shadow" />
            <div className="px-2 py-0.5 rounded-full bg-slate-900/90 border border-amber-300/45 shadow-inner">
              <span className="font-sans text-[11px] font-extrabold tracking-tight text-amber-100 tabular-nums whitespace-nowrap">
                {trialContext
                  ? trialContext.mode === 'gauntlet'
                    ? `G${trialContext.stageIndex}/5 • Lv. ${levelCfg.level}`
                    : `DUEL • Lv. ${levelCfg.level}`
                  : isRoomMatch
                  ? `R${liveRoom?.code} • Lv. ${levelCfg.level}`
                  : `Lv. ${levelCfg.level}`}
              </span>
            </div>
          </div>

          {/* Center: 3 Coral Diamond Lives above Segmented Progress Pill */}
          <div className="flex flex-col items-center gap-1 min-w-0">
            <div className="flex items-center gap-1">
              {Array.from({ length: levelCfg.livesCount ?? 3 }, (_, i) => (
                <LifeGemSvg key={i} active={i < hud.livesRemaining} />
              ))}
            </div>

            <div className="relative rounded-full bg-slate-900/95 border border-amber-300/40 p-0.5 flex items-center overflow-hidden shadow-inner">
              <span
                className="px-2 py-[1px] rounded-l-full text-[9.5px] font-extrabold tabular-nums text-white whitespace-nowrap"
                style={{
                  background: `linear-gradient(90deg, ${leftSlot.core}CC, ${leftSlot.core}88)`,
                }}
              >
                {leftSlot.label}
              </span>
              <span
                className="px-2 py-[1px] rounded-r-full text-[9.5px] font-extrabold tabular-nums text-white whitespace-nowrap border-l border-white/15"
                style={{
                  background: `linear-gradient(90deg, ${rightSlot.core}88, ${rightSlot.core}AA)`,
                }}
              >
                {rightSlot.label}
              </span>
            </div>
          </div>

          {/* Right: Pause + Help Guide + Countdown Timer */}
          <div className="flex items-center gap-1 shrink-0">
            <PauseHudButton
              onClick={() => setModalMode('pause')}
              sizeClass="w-7 h-7"
              ariaLabel="Pause Glow Trails"
            />
            <HelpGuideButton
              onClick={() => setModalMode('guide')}
              sizeClass="w-7 h-7 text-xs"
              ariaLabel="Glow Trails How to Play"
            />
            <div
              className={`px-2.5 py-1 rounded-full border-2 shrink-0 transition-colors ${
                isUrgent
                  ? 'border-red-400/90 bg-red-950/90 shadow-[0_6px_16px_rgba(0,0,0,0.58)]'
                  : 'border-amber-300/65 bg-gradient-to-b from-amber-900/75 to-slate-950/90 shadow-[0_6px_14px_rgba(0,0,0,0.48)]'
              }`}
            >
              <span
                className={`font-sans font-extrabold text-[13px] tabular-nums leading-none ${
                  isUrgent ? 'text-red-200' : 'text-amber-100'
                }`}
              >
                {formattedTime}
              </span>
            </div>
          </div>
        </div>

        {/* Subtle Target Capture Goal + Sound + Compact Dash Readiness beneath bar */}
        <div className="mt-1 flex items-center justify-center gap-1.5">
          <div className="px-2.5 py-0.5 rounded-full bg-slate-950/65 backdrop-blur-sm border border-amber-300/25 flex items-center gap-1.5">
            <div className="w-16 h-1.5 rounded-full bg-slate-900 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-150"
                style={{
                  width: `${targetRatioPct}%`,
                  background: 'linear-gradient(90deg, #FF7A59 0%, #FACC15 100%)',
                }}
              />
            </div>
            <span className="text-[9.5px] font-extrabold tabular-nums text-amber-200/90">
              Goal {Math.round(hud.humanPct)}/{levelCfg.targetPercent}%
            </span>
          </div>
          {controlMode === 'touch' && (
            <div className="px-2.5 py-0.5 rounded-full bg-slate-950/75 border border-amber-300/30 flex items-center gap-1.5">
              <span
                className={`text-[9.5px] font-black tracking-wider uppercase tabular-nums ${
                  hud.dashCooldown <= 0 ? 'text-emerald-300' : 'text-amber-200/75'
                }`}
              >
                {hud.dashActive
                  ? 'DASHING'
                  : hud.dashCooldown <= 0
                  ? 'DASH READY'
                  : `DASH ${hud.dashCooldown.toFixed(1)}s`}
              </span>
            </div>
          )}
          <div className="pointer-events-auto">
            <SoundHudButton
              muted={Boolean(activeProgress.soundMuted)}
              onToggle={handleToggleSound}
              sizeClass="w-6 h-6"
            />
          </div>
        </div>

        {/* Live Multiplayer Real-Player Territory Scoreboard */}
        {isRoomMatch && displayedLeaderSlots.length > 0 && (
          <div className="mt-1 flex items-center justify-center gap-1 flex-wrap">
            {displayedLeaderSlots.map((slot) => (
              <div
                key={slot.id}
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 border text-[9.5px] font-bold backdrop-blur-sm ${
                  slot.isSelf
                    ? 'bg-[#211A0D]/90 border-[#DAB36C]/70 text-[#FDE68A]'
                    : 'bg-slate-950/80 border-white/15 text-slate-200'
                }`}
              >
                {slot.isBotControlled ? (
                  <BotAvatarIcon className="w-3.5 h-3.5 shrink-0" accentColor={slot.core} />
                ) : (
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: slot.core }}
                  />
                )}
                {slot.isBotControlled && <BotBadge />}
                <span className="truncate max-w-[74px]">{slot.name}</span>
                {slot.isSelf && (
                  <span className="px-1 rounded bg-[#D4AF37] text-[#17120A] text-[8px] font-black leading-tight">
                    YOU
                  </span>
                )}
                {slot.teamName && (
                  <span
                    className={`text-[8px] font-black ${
                      slot.teamName === 'GOLD' ? 'text-amber-300' : 'text-emerald-300'
                    }`}
                  >
                    {slot.teamName}
                  </span>
                )}
                <span className="tabular-nums text-white/90">{Math.round(slot.pct)}%</span>
              </div>
            ))}
          </div>
        )}
      </header>

      <LevelTwistBanner
        level={levelCfg.level}
        twist={levelCfg.activeTwist}
        isBossLevel={levelCfg.isBossLevel}
        triggerKey={`${levelCfg.level}_${runSeed}`}
      />

      {/* Auto-fading full-screen gesture hint OR Classic Analog Joystick + DASH */}
      {controlMode === 'touch' ? (
        <TouchControlHint
          text="DRAG ANYWHERE TO STEER • DOUBLE-TAP TO DASH"
          visible={hintVisible && !showHowToPlay && !outcome}
        />
      ) : (
        <div
          data-hud-control="true"
          className="pointer-events-none absolute bottom-0 pb-[max(14px,env(safe-area-inset-bottom))] inset-x-3.5 z-20 flex items-end justify-between"
        >
          {/* Translucent Dark-Bronze 360 Analog Thumb Joystick */}
          <div
            data-hud-control="true"
            onPointerDown={handleJoystickDown}
            onPointerMove={handlePointerMoveShared}
            onPointerUp={handlePointerUpShared}
            onPointerCancel={handlePointerUpShared}
            role="application"
            aria-label="360 analog steering joystick"
            className="pointer-events-auto relative w-[86px] h-[86px] rounded-full bg-gradient-to-b from-[#4B3923]/88 via-[#251C12]/88 to-[#120D08]/92 backdrop-blur-sm border-2 border-[#D4A138]/85 shadow-[0_6px_20px_rgba(0,0,0,0.72),inset_0_2px_6px_rgba(0,0,0,0.8)] flex items-center justify-center touch-none cursor-grab active:cursor-grabbing"
          >
            {/* Directional SVG Micro-Chevrons */}
            <svg viewBox="0 0 8 5" className="absolute top-1.5 w-2 h-1.5 text-amber-200/75" fill="currentColor">
              <polygon points="4,0 8,5 0,5" />
            </svg>
            <svg viewBox="0 0 8 5" className="absolute bottom-1.5 w-2 h-1.5 text-amber-200/75" fill="currentColor">
              <polygon points="4,5 8,0 0,0" />
            </svg>
            <svg viewBox="0 0 5 8" className="absolute left-1.5 w-1.5 h-2 text-amber-200/75" fill="currentColor">
              <polygon points="0,4 5,0 5,8" />
            </svg>
            <svg viewBox="0 0 5 8" className="absolute right-1.5 w-1.5 h-2 text-amber-200/75" fill="currentColor">
              <polygon points="5,4 0,0 0,8" />
            </svg>

            {/* Inner Bronze Ring */}
            <div className="w-[46px] h-[46px] rounded-full border border-amber-200/35 bg-slate-950/60 flex items-center justify-center">
              {/* Glowing Amber-Bronze Thumb Knob */}
              <div
                className="w-9 h-9 rounded-full bg-gradient-to-b from-[#FFE680] via-[#B47829] to-[#4A2E0D] border-2 border-[#FFF1A8]/85 shadow-[0_3px_10px_rgba(0,0,0,0.8)] transition-transform duration-75"
                style={{
                  transform: `translate(${joyVec.x * 20}px, ${joyVec.y * 20}px)`,
                }}
              />
            </div>
          </div>

          {/* Glossy Golden Circular DASH Button with Cooldown Ring */}
          <button
            type="button"
            data-hud-control="true"
            onClick={handleDashClick}
            className={`pointer-events-auto relative w-[86px] h-[86px] rounded-full flex flex-col items-center justify-center transition-all active:scale-95 ${
              hud.dashCooldown <= 0
                ? 'bg-gradient-to-b from-[#FFE169] via-[#F59E0B] to-[#B45309] border-2 border-[#FEF9C3] text-[#2A1503] shadow-[0_5px_0_#78350F,0_8px_20px_rgba(0,0,0,0.65)]'
                : 'bg-gradient-to-b from-[#4B3923]/90 to-[#1E160E]/92 border-2 border-amber-300/35 text-amber-200/65 shadow-[0_4px_0_#0D0906]'
            }`}
          >
            {/* Radial Cooldown Ring SVG */}
            {hud.dashCooldown > 0 && (
              <svg viewBox="0 0 88 88" className="absolute -inset-[3px] w-[90px] h-[90px] -rotate-90 pointer-events-none">
                <circle
                  cx="44"
                  cy="44"
                  r="40"
                  fill="none"
                  stroke="#FACC15"
                  strokeWidth="3.5"
                  strokeDasharray={2 * Math.PI * 40}
                  strokeDashoffset={2 * Math.PI * 40 * (1 - dashCooldownPct)}
                  strokeLinecap="round"
                />
              </svg>
            )}
            <DoubleChevronSvg
              className={`w-6 h-6 -mb-0.5 ${hud.dashActive ? 'animate-pulse text-amber-950' : ''}`}
            />
            <span className="font-display text-lg font-black uppercase tracking-wider leading-none">
              {hud.dashCooldown > 0 ? `${hud.dashCooldown.toFixed(1)}s` : 'DASH'}
            </span>
          </button>
        </div>
      )}

      {/* FRAMELESS SPATIAL VICTORY / DEFEAT OVERLAY */}
      {outcome && (
        <MatchResultOverlay
          won={outcome.won}
          title={
            trialContext
              ? outcome.won
                ? trialContext.mode === 'bounty'
                  ? 'BOUNTY CLAIMED!'
                  : trialContext.stageIndex === 5
                  ? 'GAUNTLET CLEARED!'
                  : `STAGE ${trialContext.stageIndex} CLEARED!`
                : trialContext.mode === 'bounty'
                ? 'STAKE LOST'
                : 'STAGE FAILED'
              : effectiveRivalMode
              ? outcome.won
                ? 'VICTORY!'
                : `${effectiveRivalMode.name.toUpperCase()} WON!`
              : outcome.won
              ? outcome.reason === 'eliminated_rivals'
                ? 'COURTYARD CLEARED!'
                : 'VICTORY!'
              : outcome.reason === 'no_lives'
              ? 'ROUND COMPLETE'
              : 'TIME UP!'
          }
          subtitle={
            trialContext
              ? trialContext.mode === 'bounty'
                ? outcome.won
                  ? `Defeated ${trialContext.rivalName} • ${trialContext.targetDesc}`
                  : `Missed ${trialContext.targetDesc} • Stake forfeited`
                : `Gauntlet Stage ${trialContext.stageIndex}/5 • Territory ${outcome.bestPct.toFixed(1)}%`
              : effectiveRivalMode
              ? outcome.won
                ? `DEFEATED ${effectiveRivalMode.name.toUpperCase()}!`
                : `${effectiveRivalMode.name} claimed this duel • Rematch!`
              : outcome.won
              ? `Glow Trails • Level ${level} Cleared`
              : `Peak Territory ${outcome.bestPct.toFixed(1)}% / Goal ${levelCfg.targetPercent}%`
          }
          stars={outcome.stars}
          gemsEarned={outcome.gemsEarned}
          statLabel="TERRITORY"
          statValue={`${outcome.bestPct.toFixed(1)}%`}
          statSublabel={
            trialContext
              ? trialContext.targetDesc
              : effectiveRivalMode
              ? `Duel vs ${effectiveRivalMode.name}`
              : `Goal ${levelCfg.targetPercent}%`
          }
          gameId="glowtrails"
          level={level}
          progress={progress}
          room={isRoomMatch ? liveRoom : undefined}
          primaryActionLabel={
            trialContext
              ? trialContext.mode === 'gauntlet' && outcome.won && trialContext.stageIndex === 5
                ? 'CLAIM GAUNTLET VAULT'
                : 'BACK TO TRIALS'
              : effectiveRivalMode
              ? 'REMATCH'
              : outcome.won
              ? `NEXT LEVEL (LV. ${level + 1})`
              : 'TRY AGAIN'
          }
          onPrimaryAction={() => {
            if (trialContext) {
              onExit();
            } else if (effectiveRivalMode) {
              handleRetry();
            } else if (outcome.won) {
              onSelectNextLevel(level + 1);
              setRunSeed((s) => s + 1);
            } else {
              handleRetry();
            }
          }}
          secondaryActionLabel={
            effectiveRivalMode ? 'SWITCH RIVAL' : !trialContext && outcome.won ? 'REPLAY' : undefined
          }
          onSecondaryAction={
            effectiveRivalMode
              ? () => (onSwitchRival ? onSwitchRival() : onExit())
              : !trialContext && outcome.won
              ? handleRetry
              : undefined
          }
          onPlayVsBot={onPlayVsBot}
          onCreateNewRoom={onCreateNewRoom}
          onReturnToLobby={onReturnToLobby}
          onExitHome={onExit}
          exitHomeLabel={trialContext ? 'BACK TO TRIALS' : effectiveRivalMode ? 'BACK TO GAMES' : 'WORLD MAP'}
        />
      )}

      {showHowToPlay && (
        <HowToPlayModal
          gameId="glowtrails"
          titleOverride={modalMode === 'pause' ? 'PAUSED' : undefined}
          soundMuted={Boolean(activeProgress.soundMuted)}
          onToggleSound={handleToggleSound}
          onExitMatch={onExit}
          onClose={() => setModalMode(null)}
        />
      )}
    </div>
  );
};

export default GlowTrailsGame;
