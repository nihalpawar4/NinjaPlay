import { GameRoom, RoomParticipant } from '../types/game';
import { asArray, asRecord } from './rtdbSafe';

export const FFA_IDENTITY_PALETTE: ReadonlyArray<{ hex: string; accent: string; name: string }> = [
  { hex: '#E6495C', accent: '#FDA4AF', name: 'Coral Crimson' },
  { hex: '#2B8AE2', accent: '#93C5FD', name: 'Royal Sapphire' },
  { hex: '#EAB308', accent: '#FEF08A', name: 'Sunlit Gold' },
  { hex: '#10B981', accent: '#A7F3D0', name: 'Jade Emerald' },
  { hex: '#8B5CF6', accent: '#DDD6FE', name: 'Royal Amethyst' },
  { hex: '#F97316', accent: '#FED7AA', name: 'Burnt Amber' },
];

export const TEAM_GOLD_PALETTE: ReadonlyArray<{ hex: string; accent: string }> = [
  { hex: '#F2B705', accent: '#FEF08A' },
  { hex: '#D97706', accent: '#FDE68A' },
];

export const TEAM_EMERALD_PALETTE: ReadonlyArray<{ hex: string; accent: string }> = [
  { hex: '#10B981', accent: '#A7F3D0' },
  { hex: '#0D9488', accent: '#99F6E4' },
];

export interface PlayerIdentity {
  colorHex: string;
  accentHex: string;
  label: string;
  isSelf: boolean;
  isTeammate: boolean;
  teamName: 'GOLD' | 'EMERALD' | null;
  slotIndex: number;
  isBotControlled: boolean;
  connected: boolean;
}

export function getEffectiveHostUid(sortedPlayers: RoomParticipant[]): string {
  const ordered = sortRoomPlayersDeterministically(sortedPlayers);
  const firstConnectedHuman = ordered.find(
    (p) => p.connected !== false && !p.isBotControlled && !p.isBot
  );
  return firstConnectedHuman?.id || firstConnectedHuman?.uid || ordered[0]?.id || ordered[0]?.uid || '';
}

export function sortRoomPlayersDeterministically(
  rawPlayers:
    | RoomParticipant[]
    | Record<string, RoomParticipant>
    | null
    | undefined
): RoomParticipant[] {
  const list = Array.isArray(rawPlayers)
    ? asArray<RoomParticipant>(rawPlayers)
    : Object.values(asRecord<RoomParticipant>(rawPlayers)).filter(
        (p): p is RoomParticipant => Boolean(p && (p.uid || p.id))
      );

  const normalized = list.map((p) => {
    const uid = String(p.uid || p.id || '');
    return {
      ...p,
      id: uid,
      uid,
      name: String(p.nickname || p.name || 'Ninja'),
      nickname: String(p.nickname || p.name || 'Ninja'),
    };
  });

  return normalized.sort((a, b) => {
    const aJoin = Number.isFinite(Number(a.joinedAt)) ? Number(a.joinedAt) : 0;
    const bJoin = Number.isFinite(Number(b.joinedAt)) ? Number(b.joinedAt) : 0;
    if (aJoin !== bJoin) return aJoin - bJoin;
    return String(a.uid || a.id).localeCompare(String(b.uid || b.id));
  });
}

export function getOrderedRoomPlayers(room?: GameRoom | null): RoomParticipant[] {
  if (!room) return [];
  return sortRoomPlayersDeterministically(
    room.players as RoomParticipant[] | Record<string, RoomParticipant>
  );
}

export function getPlayerIdentity(
  uid: string,
  currentUid: string,
  sortedPlayers: RoomParticipant[],
  roomMode: 'ffa' | 'team' | 'team_2v2' = 'ffa'
): PlayerIdentity {
  const ordered = sortRoomPlayersDeterministically(sortedPlayers);
  const idx = Math.max(
    0,
    ordered.findIndex((p) => (p.uid || p.id) === uid)
  );
  const player = ordered.find((p) => (p.uid || p.id) === uid);
  const label = (player?.nickname || player?.name || 'Ninja').trim();
  const isSelf = Boolean(uid && currentUid && uid === currentUid);
  const isTeamMatch = roomMode === 'team' || roomMode === 'team_2v2';

  if (isTeamMatch) {
    const selfPlayer = ordered.find((p) => (p.uid || p.id) === currentUid);
    const selfTeam: 'GOLD' | 'EMERALD' =
      selfPlayer?.team === 'emerald' ? 'EMERALD' : 'GOLD';
    const teamName: 'GOLD' | 'EMERALD' =
      player?.team === 'emerald' ? 'EMERALD' : 'GOLD';
    const teamMembers = ordered.filter(
      (p) => (p.team === 'emerald' ? 'EMERALD' : 'GOLD') === teamName
    );
    const teamPos = Math.max(
      0,
      teamMembers.findIndex((p) => (p.uid || p.id) === uid)
    );
    const swatch =
      teamName === 'EMERALD'
        ? TEAM_EMERALD_PALETTE[teamPos % TEAM_EMERALD_PALETTE.length]
        : TEAM_GOLD_PALETTE[teamPos % TEAM_GOLD_PALETTE.length];

    return {
      colorHex: swatch.hex,
      accentHex: swatch.accent,
      label,
      isSelf,
      isTeammate: !isSelf && teamName === selfTeam,
      teamName,
      slotIndex: idx,
      isBotControlled: Boolean(player?.isBotControlled),
      connected: player ? player.connected !== false : true,
    };
  }

  const ffaSwatch = FFA_IDENTITY_PALETTE[idx % FFA_IDENTITY_PALETTE.length];
  return {
    colorHex: ffaSwatch.hex,
    accentHex: ffaSwatch.accent,
    label,
    isSelf,
    isTeammate: false,
    teamName: null,
    slotIndex: idx,
    isBotControlled: Boolean(player?.isBotControlled),
    connected: player ? player.connected !== false : true,
  };
}
