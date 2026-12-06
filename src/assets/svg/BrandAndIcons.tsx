import React, { useId } from 'react';
import { BoxTier } from '../../types/game';
import { RealisticLootBoxModel } from '../../components/RoyalBoxArt';

/**
 * Exact 1:1 NinjaPlay Studio App Icon Logo:
 * Obsidian rounded squircle, electric lime-green inner rim (#C6FF00),
 * brushed antique gold outer bevel, and coral-lime Play triangle ninja mark.
 */
export const NinjaPlayLogo: React.FC<{ className?: string; size?: number }> = ({
  className = 'w-11 h-11',
  size,
}) => (
  <img
    src="/icons/logo-master.png"
    alt="NinjaPlay"
    width={size}
    height={size}
    style={size ? { width: size, height: size } : undefined}
    draggable={false}
    className={`rounded-[22%] object-cover select-none ${className}`}
  />
);

/** Precision faceted emerald/amethyst/gold Gem */
export const GemIcon: React.FC<{
  className?: string;
  variant?: 'emerald' | 'amethyst' | 'gold';
}> = ({ className = 'w-5 h-5', variant = 'emerald' }) => {
  const uid = useId().replace(/:/g, '');
  const p =
    variant === 'amethyst'
      ? { hi: '#F5D0FE', mid: '#A855F7', deep: '#4C1D95', rim: '#FAE8FF' }
      : variant === 'gold'
      ? { hi: '#FEF9C3', mid: '#F59E0B', deep: '#78350F', rim: '#FEF08A' }
      : { hi: '#A7F3D0', mid: '#10B981', deep: '#064E3B', rim: '#D1FAE5' };

  return (
    <svg viewBox="0 0 40 40" className={className} fill="none">
      <defs>
        <linearGradient id={`gm-${uid}`} x1="6" y1="4" x2="34" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={p.hi} />
          <stop offset="50%" stopColor={p.mid} />
          <stop offset="100%" stopColor={p.deep} />
        </linearGradient>
      </defs>
      <polygon points="12,4 28,4 36,15 20,37 4,15" fill={`url(#gm-${uid})`} stroke={p.rim} strokeWidth="1.4" strokeLinejoin="round" />
      <polygon points="12,4 28,4 24,14 16,14" fill="#FFFFFF" fillOpacity="0.48" />
      <polygon points="4,15 16,14 20,37" fill="#FFFFFF" fillOpacity="0.16" />
      <polygon points="24,14 36,15 20,37" fill="#000000" fillOpacity="0.28" />
      <polygon points="16,14 24,14 20,37" fill="#000000" fillOpacity="0.12" />
    </svg>
  );
};

/** Volumetric 3D Brushed-Gold Trophy */
export const TrophyIcon: React.FC<{ className?: string }> = ({ className = 'w-7 h-7' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 44 44" className={`${className} drop-shadow-[0_4px_6px_rgba(0,0,0,0.6)]`} fill="none">
      <defs>
        <linearGradient id={`tr-m-${uid}`} x1="9" y1="5" x2="35" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFBE0" />
          <stop offset="35%" stopColor="#FDE047" />
          <stop offset="72%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#92400E" />
        </linearGradient>
        <linearGradient id={`tr-b-${uid}`} x1="12" y1="33" x2="32" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#B45309" />
          <stop offset="50%" stopColor="#78350F" />
          <stop offset="100%" stopColor="#451A03" />
        </linearGradient>
      </defs>
      <path d="M12.5 10.5 H6.5 C5.8 15 7.5 21 13.5 22" stroke="#FBBF24" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M31.5 10.5 H37.5 C38.2 15 36.5 21 30.5 22" stroke="#D97706" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M11 6.5 H33 L30.2 23.5 C29.5 27.5 26 29.8 22 30.2 C18 29.8 14.5 27.5 13.8 23.5 Z" fill={`url(#tr-m-${uid})`} stroke="#78350F" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M13.5 8.5 H21 L19.2 25.5 C17 24.5 15.8 22.8 15 20.2 Z" fill="#FFFFFF" fillOpacity="0.45" />
      <path d="M11.5 7.5 H32.5" stroke="#FEF9C3" strokeWidth="1.8" strokeLinecap="round" />
      <rect x="19" y="29" width="6" height="5.5" rx="1" fill="#B45309" stroke="#78350F" strokeWidth="1" />
      <polygon points="12,34.5 32,34.5 34.5,40.5 9.5,40.5" fill={`url(#tr-b-${uid})`} stroke="#FDE047" strokeWidth="1.2" strokeLinejoin="round" />
      <rect x="16" y="36" width="12" height="2.4" rx="1" fill="#FDE047" fillOpacity="0.8" />
    </svg>
  );
};

/** Realistic 3D Chest Icon delegating Paper/Jade/Royal to real 3D studio renders */
export const ChestIcon: React.FC<{
  className?: string;
  tier?: BoxTier | 'silver' | 'gold';
}> = ({ className = 'w-8 h-8', tier = 'gold' }) => {
  if (
    tier === 'paper' ||
    tier === 'jade' ||
    tier === 'solar' ||
    tier === 'royal' ||
    tier === 'mythic'
  ) {
    return <RealisticLootBoxModel tier={tier} className={`${className} rounded-lg`} />;
  }
  return (
    <img
      src="/art/chest-3d.png"
      alt="Treasure Chest"
      className={`${className} object-contain ${tier === 'silver' ? 'grayscale brightness-110' : ''}`}
      draggable={false}
    />
  );
};

export const FlameIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none">
      <defs>
        <linearGradient id={`fl-${uid}`} x1="16" y1="3" x2="16" y2="29" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="50%" stopColor="#FB923C" />
          <stop offset="100%" stopColor="#DC2626" />
        </linearGradient>
      </defs>
      <polygon points="16,3 25,16 21,28 11,28 7,16" fill={`url(#fl-${uid})`} stroke="#7C2D12" strokeWidth="1.2" strokeLinejoin="round" />
      <polygon points="16,12 20,20 16,27 12,20" fill="#FEF08A" />
    </svg>
  );
};

export const StarIcon: React.FC<{ className?: string; filled?: boolean }> = ({
  className = 'w-5 h-5',
  filled = true,
}) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none">
      <defs>
        <linearGradient id={`st-${uid}`} x1="16" y1="2" x2="16" y2="29" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF7B2" />
          <stop offset="50%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
      </defs>
      <path
        d="M16 3 L19.8 11 L28.6 12.2 L22.2 18.4 L23.8 27.2 L16 23 L8.2 27.2 L9.8 18.4 L3.4 12.2 L12.2 11 Z"
        fill={filled ? `url(#st-${uid})` : 'rgba(15, 23, 36, 0.72)'}
        stroke={filled ? '#92400E' : 'rgba(148, 163, 184, 0.45)'}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
};

export const PadlockIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 32 32" className={className} fill="none">
    <path d="M10 14 V10 C10 6.5 12.7 4 16 4 C19.3 4 22 6.5 22 10 V14" stroke="#E2E8F0" strokeWidth="2.8" strokeLinecap="square" />
    <rect x="6.5" y="13" width="19" height="15" rx="3" fill="#1E293B" stroke="#94A3B8" strokeWidth="1.6" />
    <polygon points="16,17 18,20 17,24.5 15,24.5 14,20" fill="#F8FAFC" />
  </svg>
);

export const CrownIcon: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 36 32" className={className} fill="none">
      <defs>
        <linearGradient id={`cr-${uid}`} x1="18" y1="3" x2="18" y2="27" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF7B2" />
          <stop offset="55%" stopColor="#FBBF24" />
          <stop offset="100%" stopColor="#92400E" />
        </linearGradient>
      </defs>
      <polygon points="4,23 6,9 13,16 18,5 23,16 30,9 32,23" fill={`url(#cr-${uid})`} stroke="#78350F" strokeWidth="1.3" strokeLinejoin="round" />
      <rect x="5" y="23" width="26" height="4" rx="1.5" fill="#92400E" stroke="#FDE047" strokeWidth="1" />
      <polygon points="18,14 20,17 18,20 16,17" fill="#10B981" />
    </svg>
  );
};

export const SpinWheelIcon: React.FC<{ className?: string }> = ({ className = 'w-9 h-9' }) => (
  <svg viewBox="0 0 44 44" className={className} fill="none">
    <circle cx="22" cy="22" r="19.5" fill="#0F172A" stroke="#FBBF24" strokeWidth="3" />
    <path d="M22 22 L22 4 A18 18 0 0 1 34.7 9.3 Z" fill="#1E293B" />
    <path d="M22 22 L34.7 9.3 A18 18 0 0 1 40 22 Z" fill="#D97706" />
    <path d="M22 22 L40 22 A18 18 0 0 1 34.7 34.7 Z" fill="#065F46" />
    <path d="M22 22 L34.7 34.7 A18 18 0 0 1 22 40 Z" fill="#1E293B" />
    <path d="M22 22 L22 40 A18 18 0 0 1 9.3 34.7 Z" fill="#D97706" />
    <path d="M22 22 L9.3 34.7 A18 18 0 0 1 4 22 Z" fill="#065F46" />
    <path d="M22 22 L4 22 A18 18 0 0 1 9.3 9.3 Z" fill="#1E293B" />
    <path d="M22 22 L9.3 9.3 A18 18 0 0 1 22 4 Z" fill="#D97706" />
    <circle cx="22" cy="22" r="5" fill="#FDE047" stroke="#78350F" strokeWidth="1.5" />
    <polygon points="19,2 25,2 22,8" fill="#FEF08A" stroke="#78350F" strokeWidth="1" />
  </svg>
);

/* Studio-3D Beveled Side Rail & Bottom Nav Icons */
export const StreakCalendarIcon: React.FC<{ className?: string }> = ({ className = 'w-9 h-9' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 40 40" className={`${className} drop-shadow-[0_4px_6px_rgba(0,0,0,0.65)]`} fill="none">
      <defs>
        <linearGradient id={`sc-p-${uid}`} x1="6" y1="12" x2="34" y2="35" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F8FAFC" />
          <stop offset="65%" stopColor="#CBD5E1" />
          <stop offset="100%" stopColor="#94A3B8" />
        </linearGradient>
        <linearGradient id={`sc-h-${uid}`} x1="6" y1="7" x2="34" y2="15" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="45%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
      </defs>
      <rect x="5" y="10" width="30" height="25" rx="5" fill="#475569" />
      <rect x="5" y="8" width="30" height="24" rx="5" fill={`url(#sc-p-${uid})`} stroke="#FEF08A" strokeWidth="1.4" />
      <path d="M5 13 C5 10.2 7.2 8 10 8 H30 C32.8 8 35 10.2 35 13 V16 H5 V13 Z" fill={`url(#sc-h-${uid})`} />
      <rect x="10.5" y="4" width="4" height="7" rx="1.8" fill="#FEF08A" stroke="#78350F" strokeWidth="1.1" />
      <rect x="25.5" y="4" width="4" height="7" rx="1.8" fill="#FEF08A" stroke="#78350F" strokeWidth="1.1" />
      <circle cx="20" cy="24" r="7.2" fill="#10B981" stroke="#065F46" strokeWidth="1.3" />
      <path d="M16.2 24 L19 26.8 L24.2 21.2" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};

export const ShopAwningIcon: React.FC<{ className?: string }> = ({ className = 'w-9 h-9' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 40 40" className={`${className} drop-shadow-[0_4px_6px_rgba(0,0,0,0.65)]`} fill="none">
      <defs>
        <linearGradient id={`sh-b-${uid}`} x1="8" y1="15" x2="32" y2="35" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#334155" />
          <stop offset="100%" stopColor="#0F172A" />
        </linearGradient>
        <linearGradient id={`sh-r-${uid}`} x1="4" y1="6" x2="36" y2="17" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="55%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
      </defs>
      <polygon points="7,16 33,16 31,34 9,34" fill={`url(#sh-b-${uid})`} stroke="#FBBF24" strokeWidth="1.5" strokeLinejoin="round" />
      <rect x="13" y="21" width="14" height="13" rx="2" fill="#10B981" stroke="#A7F3D0" strokeWidth="1.3" />
      <rect x="15" y="22.5" width="4" height="9.5" rx="1" fill="#ECFDF5" fillOpacity="0.4" />
      <polygon points="3,15.5 7.5,6.5 32.5,6.5 37,15.5" fill={`url(#sh-r-${uid})`} stroke="#FEF9C3" strokeWidth="1.3" strokeLinejoin="round" />
      <path d="M3.5 15.5 C3.5 18 8.5 18 8.5 15.5 M10 15.5 C10 18 15 18 15 15.5 M17.5 15.5 C17.5 18 22.5 18 22.5 15.5 M25 15.5 C25 18 30 18 30 15.5 M31.5 15.5 C31.5 18 36.5 18 36.5 15.5" fill="#F59E0B" stroke="#78350F" strokeWidth="1.1" />
    </svg>
  );
};

export const LiveCamIcon: React.FC<{ className?: string }> = ({ className = 'w-9 h-9' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 40 40" className={`${className} drop-shadow-[0_4px_6px_rgba(0,0,0,0.65)]`} fill="none">
      <defs>
        <linearGradient id={`lv-c-${uid}`} x1="5" y1="9" x2="26" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FB7185" />
          <stop offset="45%" stopColor="#EF4444" />
          <stop offset="100%" stopColor="#7F1D1D" />
        </linearGradient>
      </defs>
      <rect x="4" y="10" width="22" height="20" rx="5" fill="#7F1D1D" />
      <rect x="4" y="8.5" width="22" height="19" rx="5" fill={`url(#lv-c-${uid})`} stroke="#FECDD3" strokeWidth="1.5" />
      <polygon points="27,14.5 36,9.5 36,28 27,23" fill="#EF4444" stroke="#FECACA" strokeWidth="1.4" strokeLinejoin="round" />
      <rect x="7" y="11" width="12" height="3" rx="1.5" fill="#FFFFFF" fillOpacity="0.45" />
      <polygon points="12.5,14.5 19.5,18.5 12.5,22.5" fill="#FFFFFF" />
      <circle cx="8.5" cy="12" r="1.5" fill="#FEF08A" />
    </svg>
  );
};

export const QuestScrollIcon: React.FC<{ className?: string }> = ({ className = 'w-9 h-9' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 40 40" className={`${className} drop-shadow-[0_4px_6px_rgba(0,0,0,0.65)]`} fill="none">
      <defs>
        <linearGradient id={`qs-p-${uid}`} x1="9" y1="6" x2="31" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFDF2" />
          <stop offset="55%" stopColor="#FDE68A" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
      </defs>
      <rect x="8.5" y="7" width="23" height="26" rx="3" fill={`url(#qs-p-${uid})`} stroke="#92400E" strokeWidth="1.5" />
      <rect x="6" y="4.5" width="28" height="5.5" rx="2.5" fill="#F59E0B" stroke="#78350F" strokeWidth="1.3" />
      <rect x="6" y="30" width="28" height="5.5" rx="2.5" fill="#D97706" stroke="#78350F" strokeWidth="1.3" />
      <path d="M13 15 H27 M13 20 H25 M13 25 H21" stroke="#78350F" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="26.5" cy="25.5" r="3.5" fill="#EF4444" stroke="#FEF08A" strokeWidth="1.2" />
    </svg>
  );
};

export const FriendsIcon: React.FC<{ className?: string }> = ({ className = 'w-9 h-9' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 40 40" className={`${className} drop-shadow-[0_4px_6px_rgba(0,0,0,0.65)]`} fill="none">
      <defs>
        <linearGradient id={`fr-a-${uid}`} x1="8" y1="7" x2="21" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="55%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#92400E" />
        </linearGradient>
        <linearGradient id={`fr-b-${uid}`} x1="21" y1="10" x2="34" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E0F2FE" />
          <stop offset="55%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#0369A1" />
        </linearGradient>
      </defs>
      <circle cx="27" cy="14" r="5" fill={`url(#fr-b-${uid})`} stroke="#0C4A6E" strokeWidth="1.3" />
      <path d="M19 31 C19.8 24 23 21 27 21 C31 21 34.2 24 35 31 Z" fill={`url(#fr-b-${uid})`} stroke="#0C4A6E" strokeWidth="1.3" strokeLinejoin="round" />
      <circle cx="14.5" cy="12.5" r="6" fill={`url(#fr-a-${uid})`} stroke="#78350F" strokeWidth="1.4" />
      <path d="M5.5 32.5 C6.5 23.5 10 20 14.5 20 C19 20 22.5 23.5 23.5 32.5 Z" fill={`url(#fr-a-${uid})`} stroke="#78350F" strokeWidth="1.4" strokeLinejoin="round" />
      <ellipse cx="12.5" cy="10.2" rx="2.1" ry="1.2" fill="#FFFFFF" fillOpacity="0.65" />
    </svg>
  );
};

export const HomeNavIcon: React.FC<{ className?: string }> = ({ className = 'w-8 h-8' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 44 44" className={className} fill="none">
      <defs>
        <linearGradient id={`hn-r-${uid}`} x1="8" y1="5" x2="36" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF7B2" />
          <stop offset="50%" stopColor="#FBBF24" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
        <linearGradient id={`hn-w-${uid}`} x1="10" y1="18" x2="34" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE68A" />
          <stop offset="65%" stopColor="#D97706" />
          <stop offset="100%" stopColor="#78350F" />
        </linearGradient>
      </defs>
      <polygon points="29,18 36,15 36,35 29,39" fill="#6D3208" />
      <polygon points="8,19 22,10 31,18 31,38 8,38" fill={`url(#hn-w-${uid})`} stroke="#FEF08A" strokeWidth="1.2" strokeLinejoin="round" />
      <rect x="15.5" y="25" width="7.5" height="13" rx="1.5" fill="#451A03" stroke="#FBBF24" strokeWidth="1.2" />
      <polygon points="4,20 22,5 40,20 35.5,22.5 22,10.5 8.5,22.5" fill={`url(#hn-r-${uid})`} stroke="#78350F" strokeWidth="1.3" strokeLinejoin="round" />
    </svg>
  );
};

export const GamesNavIcon: React.FC<{ className?: string }> = ({ className = 'w-8 h-8' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 44 44" className={className} fill="none">
      <defs>
        <linearGradient id={`gn-m-${uid}`} x1="6" y1="10" x2="38" y2="35" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF3B0" />
          <stop offset="50%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#78350F" />
        </linearGradient>
      </defs>
      <polygon points="8,15 36,15 39.5,27 35,35.5 28,29.5 16,29.5 9,35.5 4.5,27" fill="#5E2904" />
      <polygon points="8,13 36,13 39.5,25 35,33.5 28,27.5 16,27.5 9,33.5 4.5,25" fill={`url(#gn-m-${uid})`} stroke="#FEF08A" strokeWidth="1.4" strokeLinejoin="round" />
      <rect x="11.5" y="17.2" width="3" height="7.5" rx="0.8" fill="#0F172A" />
      <rect x="9.2" y="19.5" width="7.5" height="3" rx="0.8" fill="#0F172A" />
      <circle cx="30" cy="18.2" r="2" fill="#10B981" stroke="#ECFDF5" strokeWidth="0.7" />
      <circle cx="34" cy="21.8" r="2" fill="#EF4444" stroke="#FEF2F2" strokeWidth="0.7" />
      <circle cx="26" cy="21.8" r="2" fill="#38BDF8" stroke="#F0F9FF" strokeWidth="0.7" />
    </svg>
  );
};

export const OnlineNavIcon: React.FC<{ className?: string }> = ({ className = 'w-8 h-8' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 44 44" className={className} fill="none">
      <defs>
        <radialGradient id={`on-g-${uid}`} cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#7DD3FC" />
          <stop offset="50%" stopColor="#0284C7" />
          <stop offset="100%" stopColor="#082F49" />
        </radialGradient>
      </defs>
      <circle cx="21" cy="21" r="15.5" fill={`url(#on-g-${uid})`} stroke="#BAE6FD" strokeWidth="1.5" />
      <ellipse cx="21" cy="21" rx="7.5" ry="15" stroke="#E0F2FE" strokeOpacity="0.65" strokeWidth="1.3" />
      <path d="M6.5 16.5 H35.5 M6.5 25.5 H35.5" stroke="#E0F2FE" strokeOpacity="0.6" strokeWidth="1.3" />
      <polygon points="26,25.5 39,31.5 26,37.5" fill="#10B981" stroke="#ECFDF5" strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  );
};

export const RewardsNavIcon: React.FC<{ className?: string }> = ({ className = 'w-7 h-7' }) => (
  <ChestIcon tier="jade" className={className} />
);

export const BackArrowIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none">
    <path d="M15 5 L8 12 L15 19" stroke="#FFFBEB" strokeWidth="3" strokeLinecap="square" strokeLinejoin="miter" />
    <path d="M9.5 12 H20" stroke="#FFFBEB" strokeWidth="2.6" strokeLinecap="square" />
  </svg>
);

export const GearIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none">
    <polygon points="12,8.5 15,10.2 15,13.8 12,15.5 9,13.8 9,10.2" stroke="#FDE68A" strokeWidth="1.8" />
    <path
      d="M12 2.8 L13.8 5.2 L16.8 4.4 L17.3 7.4 L20.2 8.5 L19 11.4 L21.2 13.5 L18.8 15.5 L19.4 18.5 L16.4 18.8 L15 21.5 L12 20 L9 21.5 L7.6 18.8 L4.6 18.5 L5.2 15.5 L2.8 13.5 L5 11.4 L3.8 8.5 L6.7 7.4 L7.2 4.4 L10.2 5.2 Z"
      stroke="#FDE68A"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
  </svg>
);

export const SoundIcon: React.FC<{ className?: string; muted?: boolean }> = ({
  className = 'w-5 h-5',
  muted = false,
}) => (
  <svg viewBox="0 0 24 24" className={className} fill="none">
    <polygon points="4,9.5 8.5,9.5 14,5 14,19 8.5,14.5 4,14.5" fill="#FDE68A" />
    {muted ? (
      <path d="M17 9 L21 15 M21 9 L17 15" stroke="#EF4444" strokeWidth="2.3" strokeLinecap="square" />
    ) : (
      <>
        <path d="M17 9 L18.5 12 L17 15" stroke="#86EFAC" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M19.8 6.8 L22 12 L19.8 17.2" stroke="#86EFAC" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </>
    )}
  </svg>
);

export const CheckCircleIcon: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 28 28" className={className} fill="none">
    <polygon points="14,2 25,8 25,20 14,26 3,20 3,8" fill="#16A34A" stroke="#BBF7D0" strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M8.5 14.5 L12.2 18.2 L19.8 10.2" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const ShieldStarIcon: React.FC<{ className?: string }> = ({ className = 'w-8 h-8' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 36 36" className={`${className} drop-shadow-[0_4px_6px_rgba(0,0,0,0.65)]`} fill="none">
      <defs>
        <linearGradient id={`shd-${uid}`} x1="6" y1="3" x2="30" y2="33" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F59E0B" />
          <stop offset="55%" stopColor="#B45309" />
          <stop offset="100%" stopColor="#451A03" />
        </linearGradient>
      </defs>
      <polygon points="18,2.5 31,7.5 29,23.5 18,33.5 7,23.5 5,7.5" fill={`url(#shd-${uid})`} stroke="#FDE047" strokeWidth="1.8" strokeLinejoin="round" />
      <polygon points="18,10.5 20.6,15.8 26.2,16.5 22,20.4 23.1,26 18,23.2 12.9,26 14,20.4 9.8,16.5 15.4,15.8" fill="#FEF08A" stroke="#78350F" strokeWidth="0.9" />
    </svg>
  );
};

export const CrossedSwordsIcon: React.FC<{ className?: string }> = ({ className = 'w-8 h-8' }) => (
  <svg viewBox="0 0 36 36" className={`${className} drop-shadow-[0_4px_6px_rgba(0,0,0,0.65)]`} fill="none">
    <polygon points="7,27 27.5,6.5 30,9 9.5,29.5" fill="#F8FAFC" stroke="#475569" strokeWidth="1.1" strokeLinejoin="round" />
    <polygon points="29,27 8.5,6.5 6,9 26.5,29.5" fill="#CBD5E1" stroke="#475569" strokeWidth="1.1" strokeLinejoin="round" />
    <path d="M5 22 L14 31 M31 22 L22 31" stroke="#FBBF24" strokeWidth="3.2" strokeLinecap="round" />
  </svg>
);

export const SparkleIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none">
    <polygon points="12,2 14.4,9.6 22,12 14.4,14.4 12,22 9.6,14.4 2,12 9.6,9.6" fill="#FEF08A" />
  </svg>
);

export const HamburgerIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none">
    <path
      d="M4 7 H20 M4 12 H20 M4 17 H20"
      stroke="#FEF08A"
      strokeWidth="2.4"
      strokeLinecap="round"
    />
  </svg>
);

export const MapCompassIcon: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 36 36" className={`${className} drop-shadow-[0_3px_5px_rgba(0,0,0,0.6)]`} fill="none">
      <defs>
        <linearGradient id={`mc-b-${uid}`} x1="6" y1="6" x2="30" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="55%" stopColor="#0284C7" />
          <stop offset="100%" stopColor="#0C4A6E" />
        </linearGradient>
      </defs>
      <circle cx="18" cy="18" r="14" fill={`url(#mc-b-${uid})`} stroke="#FDE047" strokeWidth="2" />
      <polygon points="18,8 22,18 18,16 14,18" fill="#FDE047" />
      <polygon points="18,28 22,18 18,20 14,18" fill="#EF4444" />
      <circle cx="18" cy="18" r="2.2" fill="#FFFBEB" />
    </svg>
  );
};
