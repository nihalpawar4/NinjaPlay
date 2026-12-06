import React, { useEffect, useId, useRef, useState } from 'react';
import { GameRoom } from '../types/game';
import { asArray } from '../utils/rtdbSafe';

/**
 * Geometric Matte-Obsidian & Brushed-Bronze Ninja Automaton Emblem
 * used whenever a disconnected / departed player is controlled by a Bot.
 */
export const BotAvatarIcon: React.FC<{
  className?: string;
  accentColor?: string;
}> = ({ className = 'w-6 h-6', accentColor = '#D4A853' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 40 40" className={className} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`bot-shell-${uid}`} x1="6" y1="4" x2="34" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#4A3820" />
          <stop offset="50%" stopColor="#1B2230" />
          <stop offset="100%" stopColor="#0D1119" />
        </linearGradient>
        <linearGradient id={`bot-rim-${uid}`} x1="8" y1="6" x2="32" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F6D365" />
          <stop offset="100%" stopColor="#9C712E" />
        </linearGradient>
      </defs>
      {/* Top antenna crest */}
      <line x1="20" y1="4" x2="20" y2="8.5" stroke={`url(#bot-rim-${uid})`} strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="20" cy="3.8" r="2" fill={accentColor} />
      {/* Angular obsidian-bronze helmet */}
      <path
        d="M9 13 C9 9.5, 13.5 8, 20 8 C26.5 8, 31 9.5, 31 13 L33 25 C33 30, 27.5 34.5, 20 34.5 C12.5 34.5, 7 30, 7 25 Z"
        fill={`url(#bot-shell-${uid})`}
        stroke={`url(#bot-rim-${uid})`}
        strokeWidth="1.8"
      />
      {/* Headband band */}
      <path d="M8.5 14 H31.5" stroke={accentColor} strokeWidth="1.5" strokeOpacity="0.85" />
      {/* Matte dark visor plate */}
      <rect x="11" y="16.5" width="18" height="8" rx="3.2" fill="#090D14" stroke="#6B5329" strokeWidth="1.2" />
      {/* Dual optical slits */}
      <rect x="13.5" y="19" width="4.6" height="2.8" rx="1.2" fill={accentColor} />
      <rect x="21.9" y="19" width="4.6" height="2.8" rx="1.2" fill={accentColor} />
      {/* Chin ventilator grille */}
      <line x1="15.5" y1="28.5" x2="24.5" y2="28.5" stroke="#94A3B8" strokeWidth="1.4" strokeLinecap="round" />
      <line x1="17" y1="31" x2="23" y2="31" stroke="#64748B" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
};

export const BotBadge: React.FC<{ className?: string }> = ({ className = '' }) => (
  <span
    className={`inline-flex items-center gap-0.5 px-1.5 py-[1px] rounded bg-[#231B0F] border border-[#DAB36C]/70 text-[#FDE68A] text-[8px] font-black uppercase tracking-wider leading-tight shrink-0 ${className}`}
  >
    BOT
  </span>
);

/**
 * Tracks bot takeover & player rejoin state transitions in a live room,
 * emitting a crisp 2-second non-blocking notice banner message.
 */
export function useRoomBotLifecycleNotice(
  room: GameRoom | null | undefined,
  currentUid: string
): string | null {
  const prevStateRef = useRef<Map<string, boolean>>(new Map());
  const timerRef = useRef<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!room || room.status !== 'playing') {
      prevStateRef.current.clear();
      return;
    }
    const players = asArray(room.players);
    let nextMessage: string | null = null;
    for (const p of players) {
      const uid = p.uid || p.id;
      if (!uid || uid === currentUid) continue;
      const nowBot = Boolean(p.isBotControlled);
      const prev = prevStateRef.current.get(uid);
      if (prev !== undefined && prev !== nowBot) {
        const displayName = p.nickname || p.name || 'Player';
        nextMessage = nowBot
          ? `${displayName} left — Bot took over`
          : `${displayName} rejoined the match!`;
      }
      prevStateRef.current.set(uid, nowBot);
    }

    if (nextMessage) {
      setNotice(nextMessage);
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        setNotice(null);
      }, 2200);
    }
  }, [currentUid, room]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  return notice;
}

export const BotTakeoverNoticePill: React.FC<{ message: string | null }> = ({ message }) => {
  if (!message) return null;
  return (
    <div className="pointer-events-none fixed top-14 left-1/2 -translate-x-1/2 z-[95] px-3">
      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#111622]/95 border border-[#DAB36C]/70 text-[10.5px] font-extrabold tracking-wide text-[#FDE68A] uppercase shadow-lg">
        <BotAvatarIcon className="w-4 h-4 shrink-0" />
        <span className="whitespace-nowrap">{message}</span>
      </div>
    </div>
  );
};
