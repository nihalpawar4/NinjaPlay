import { useEffect, useMemo } from 'react';
import { onValue, ref } from 'firebase/database';
import { rtdb } from '../firebase/firebaseConfig';
import { GameRoom } from '../types/game';
import { backend } from '../services/backend';
import { asArray } from '../utils/rtdbSafe';
import { useRoomBotLifecycleNotice } from '../components/BotAvatarIcon';
import { getEffectiveHostUid, sortRoomPlayersDeterministically } from '../utils/playerIdentity';

/**
 * Shared live-match lifecycle hook across all 5 multiplayer games:
 * - Arms smart RTDB `onDisconnect({ connected: false, isBotControlled: true })`
 *   while playing and re-arms automatically on `.info/connected` reconnects.
 * - Computes deterministic `sortedRoomPlayers` and `effectiveHostUid`
 *   (automatically migrating host authority to the next connected human).
 * - Produces transient 2-second bot takeover / player rejoin notices.
 */
export function useRoomMatchLifecycle(
  liveRoom: GameRoom | null | undefined,
  playerId: string
) {
  const sortedRoomPlayers = useMemo(
    () => (liveRoom ? sortRoomPlayersDeterministically(asArray(liveRoom.players)) : []),
    [liveRoom]
  );

  const effectiveHostUid = useMemo(
    () => getEffectiveHostUid(sortedRoomPlayers),
    [sortedRoomPlayers]
  );

  const botNotice = useRoomBotLifecycleNotice(liveRoom, playerId);
  const roomCode = liveRoom?.code ?? '';
  const roomStatus = liveRoom?.status ?? 'waiting';
  const matchRound = liveRoom?.matchRound ?? 1;

  useEffect(() => {
    if (!roomCode || roomStatus !== 'playing' || !playerId) return;
    void backend.armPlayingDisconnect(roomCode, playerId);

    const connRef = ref(rtdb, '.info/connected');
    const unsubConn = onValue(
      connRef,
      (snap) => {
        if (snap.val() === true) {
          void backend.armPlayingDisconnect(roomCode, playerId);
        }
      },
      () => {}
    );
    return () => {
      unsubConn();
    };
  }, [matchRound, playerId, roomCode, roomStatus]);

  return {
    sortedRoomPlayers,
    effectiveHostUid,
    botNotice,
  };
}
