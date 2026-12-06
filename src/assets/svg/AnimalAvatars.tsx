import React from 'react';
import { AvatarId } from '../../types/game';
import { AVATAR_CATALOG } from '../../data/catalog';

export { AVATAR_CATALOG };

const PORTRAIT_MAP: Record<AvatarId, string> = {
  rabbit: '/assets/avatars/rabbit.png',
  fox: '/assets/avatars/fox.png',
  cat: '/assets/avatars/cat.png',
  owl: '/assets/avatars/owl.png',
  bear: '/assets/avatars/bear.png',
  parrot: '/assets/avatars/parrot.png',
};

/**
 * Compact circular realistic-stylized 3D animal portrait renderer (ZERO cartoon SVG circles).
 */
export const AvatarSvg: React.FC<{
  avatarId: AvatarId;
  className?: string;
}> = ({ avatarId, className = 'w-full h-full' }) => (
  <img
    src={PORTRAIT_MAP[avatarId] ?? PORTRAIT_MAP.rabbit}
    alt={`${avatarId} avatar`}
    draggable={false}
    className={`${className} object-cover object-center select-none`}
  />
);

/**
 * Ornate dark-bronze metallic medallion avatar frame for Bingo 25 player strip
 */
export const OrnateAvatarFrame: React.FC<{
  avatarId: AvatarId;
  active?: boolean;
  badgeText?: string;
  sizeClass?: string;
}> = ({ avatarId, active = false, badgeText, sizeClass = 'w-14 h-14' }) => (
  <div className="relative inline-flex flex-col items-center">
    {active && (
      <div className="pointer-events-none -mt-2 mb-0.5 w-11 h-2 rounded-full border border-amber-300/80 bg-amber-300/20" />
    )}

    <div
      className={`relative ${sizeClass} rounded-full p-[3px] transition-transform ${
        active
          ? 'bg-gradient-to-b from-amber-200 via-amber-400 to-amber-700 shadow-[0_6px_16px_rgba(0,0,0,0.5)] ring-1 ring-amber-200/70 scale-105'
          : 'bg-gradient-to-b from-amber-600 via-amber-800 to-stone-900 shadow-lg'
      }`}
    >
      <div className="w-full h-full rounded-full overflow-hidden border border-amber-950 bg-slate-900">
        <AvatarSvg avatarId={avatarId} />
      </div>
    </div>

    {badgeText && (
      <span
        className={`mt-1 px-2 py-0.5 rounded-md font-display font-black text-[10px] tracking-wider leading-none shadow ${
          active
            ? 'bg-gradient-to-b from-yellow-300 to-amber-500 border border-amber-100 text-amber-950'
            : 'bg-slate-900/90 border border-slate-700 text-slate-200'
        }`}
      >
        {badgeText}
      </span>
    )}
  </div>
);
