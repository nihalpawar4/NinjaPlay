import React from 'react';
import { createPortal } from 'react-dom';
import { AvatarSvg } from '../assets/svg/AnimalAvatars';
import { getHeroMeta } from '../data/catalog';
import { GAMES_CATALOG } from '../games/registry';
import { RoomInvite } from '../types/game';

interface InviteToastProps {
  invite: RoomInvite | null;
  busy?: boolean;
  onJoin: (invite: RoomInvite) => Promise<void> | void;
  onDecline: (invite: RoomInvite) => Promise<void> | void;
}

export const InviteToast: React.FC<InviteToastProps> = ({
  invite,
  busy = false,
  onJoin,
  onDecline,
}) => {
  if (!invite) return null;

  const senderName = (invite.fromNickname || invite.fromName || 'Ninja').trim();
  const gameTitle =
    invite.gameTitle ||
    GAMES_CATALOG.find((g) => g.id === invite.gameId)?.name ||
    'Arena Match';
  const modeLabel = invite.mode === 'team' ? 'TEAM 2V2' : 'FFA';
  const heroPreview = invite.fromHeroId ? getHeroMeta(invite.fromHeroId).previewImage : null;

  const card = (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-3 left-1/2 -translate-x-1/2 z-[98] w-[calc(100%-1.5rem)] max-w-[440px] rounded-2xl border border-[#DAB36C]/70 bg-[#12161E]/95 p-3 shadow-[0_14px_34px_rgba(0,0,0,0.68)]"
    >
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 rounded-full overflow-hidden border border-[#DAB36C]/70 bg-[#1A202B] shrink-0 flex items-center justify-center">
          {heroPreview ? (
            <img
              src={heroPreview}
              alt={senderName}
              draggable={false}
              className="w-full h-full object-contain object-top scale-110 select-none"
            />
          ) : (
            <AvatarSvg avatarId={invite.fromAvatar ?? 'rabbit'} className="w-full h-full" />
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="font-display font-black text-xs text-white truncate">
              {senderName}
            </span>
            <span className="shrink-0 rounded-md border border-[#DAB36C]/45 bg-[#261E11] px-1.5 py-0.5 text-[9px] font-black tracking-wider text-[#F4D284]">
              {modeLabel}
            </span>
          </div>
          <p className="text-[11px] font-semibold text-white/85 truncate mt-0.5">
            invited you to {gameTitle}
          </p>
          <p className="text-[10px] font-bold tracking-widest text-[#DAB36C] uppercase mt-0.5">
            Room {invite.roomCode}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={busy}
            onClick={() => void onJoin(invite)}
            className="btn-3d btn-gold px-3 py-1.5 rounded-lg text-[10px] font-black tracking-wider uppercase disabled:opacity-60"
          >
            {busy ? 'JOINING...' : 'JOIN'}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void onDecline(invite)}
            className="btn-3d btn-obsidian px-2.5 py-1.5 rounded-lg text-[10px] font-black tracking-wider uppercase text-white/85 border border-white/15 disabled:opacity-50"
          >
            DECLINE
          </button>
        </div>
      </div>
    </div>
  );

  if (typeof document !== 'undefined' && document.body) {
    return createPortal(card, document.body);
  }
  return card;
};
