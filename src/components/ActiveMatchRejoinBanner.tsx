import React from 'react';
import { ActiveMatchRecovery } from '../types/game';
import { sfx } from '../utils/sfx';

export interface ActiveMatchRejoinBannerProps {
  recovery: ActiveMatchRecovery | null | undefined;
  busy?: boolean;
  onRejoin: (recovery: ActiveMatchRecovery) => void;
  onLeave: (recovery: ActiveMatchRecovery) => void;
}

/**
 * Floating Obsidian-and-Gold Active Match Rejoin Banner displayed right
 * beneath the top HUD when a live multiplayer match has this user's slot.
 */
export const ActiveMatchRejoinBanner: React.FC<ActiveMatchRejoinBannerProps> = ({
  recovery,
  busy = false,
  onRejoin,
  onLeave,
}) => {
  if (!recovery) return null;

  return (
    <div className="relative z-20 shrink-0 mt-1.5 w-full">
      <div className="rounded-2xl bg-gradient-to-b from-[#171C28]/96 via-[#0F141E]/98 to-[#0A0E15]/98 border border-[#D4A853]/75 px-3 py-2 shadow-[0_8px_20px_rgba(0,0,0,0.65)] flex items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
            <span className="font-display font-black text-[11px] sm:text-xs tracking-wider text-[#FDE68A] uppercase truncate">
              ACTIVE MATCH &bull; {recovery.gameTitle}
            </span>
            <span className="px-1.5 py-[1px] rounded bg-[#1F2736] border border-[#D4A853]/45 text-[9px] font-black text-amber-200 tabular-nums shrink-0">
              Room {recovery.roomCode}
            </span>
            {recovery.mode === 'team' && (
              <span className="px-1.5 py-[1px] rounded bg-emerald-500/20 border border-emerald-400/50 text-[8.5px] font-black text-emerald-200 uppercase shrink-0">
                TEAM MATCH
              </span>
            )}
          </div>
          <p className="text-[10px] font-bold text-slate-300 truncate mt-0.5">
            Match in progress &bull; Tap Rejoin to resume from Bot
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              sfx.click();
              onRejoin(recovery);
            }}
            className="btn-gold-glow !py-1.5 px-3 rounded-xl text-xs tracking-wider uppercase"
          >
            {busy ? '...' : 'REJOIN'}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              sfx.click();
              onLeave(recovery);
            }}
            className="px-2.5 py-1.5 rounded-xl font-display font-black text-[11px] tracking-wider uppercase text-amber-100 bg-gradient-to-b from-[#3A2B1D] to-[#1A130C] border border-[#C6933E]/60 hover:border-amber-300 transition"
          >
            LEAVE
          </button>
        </div>
      </div>
    </div>
  );
};
