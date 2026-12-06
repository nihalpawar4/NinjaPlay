import React, { useId } from 'react';
import { MainTabId } from '../types/game';
import { sfx } from '../utils/sfx';

export interface BottomNavProps {
  activeTab: MainTabId;
  onSelectTab: (tab: MainTabId) => void;
  hasRewardBadge?: boolean;
  hasTrialsBadge?: boolean;
}

const NavHomeIcon: React.FC<{ active: boolean }> = ({ active }) =>
  active ? (
    <svg
      viewBox="0 0 24 24"
      className="w-[22px] h-[22px] drop-shadow-[0_1px_3px_rgba(0,0,0,0.45)]"
      fill="none"
    >
      <path
        d="M3.5 10.6 L12 3.5 L20.5 10.6 V19.2 C20.5 20.2 19.7 21 18.7 21 H14.6 V14.8 C14.6 14.1 14 13.5 13.3 13.5 H10.7 C10 13.5 9.4 14.1 9.4 14.8 V21 H5.3 C4.3 21 3.5 20.2 3.5 19.2 V10.6 Z"
        fill="#FFF5D6"
      />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" className="w-[22px] h-[22px]" fill="none">
      <path
        d="M3.5 10.6 L12 3.5 L20.5 10.6 V19.2 C20.5 20.1 19.8 20.8 18.9 20.8 H14.5 V15 C14.5 14.2 13.8 13.5 13 13.5 H11 C10.2 13.5 9.5 14.2 9.5 15 V20.8 H5.1 C4.2 20.8 3.5 20.1 3.5 19.2 V10.6 Z"
        stroke="#8E99AD"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );

const NavTrialsIcon: React.FC<{ active: boolean }> = ({ active }) =>
  active ? (
    <svg
      viewBox="0 0 24 24"
      className="w-[22px] h-[22px] drop-shadow-[0_1px_3px_rgba(0,0,0,0.45)]"
      fill="none"
    >
      <path
        d="M5 4 L8.2 4.6 L15.5 13.8 L13.8 15.5 L4.6 8.2 Z"
        fill="#FFF5D6"
      />
      <path
        d="M19 4 L15.8 4.6 L8.5 13.8 L10.2 15.5 L19.4 8.2 Z"
        fill="#FFF5D6"
      />
      <path d="M5.5 16.5 L8.8 13.2 M18.5 16.5 L15.2 13.2" stroke="#FDE68A" strokeWidth="2.1" strokeLinecap="round" />
      <path d="M4.2 18.8 L6.2 16.8 M19.8 18.8 L17.8 16.8" stroke="#F59E0B" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M6.8 12.2 L10.6 16 M17.2 12.2 L13.4 16" stroke="#FCD34D" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" className="w-[22px] h-[22px]" fill="none">
      <path
        d="M5 4.2 L8 4.8 L15.4 13.8 L13.8 15.4 L4.8 8 Z"
        stroke="#8E99AD"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M19 4.2 L16 4.8 L8.6 13.8 L10.2 15.4 L19.2 8 Z"
        stroke="#8E99AD"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M4.5 19.2 L8.8 14.9 M19.5 19.2 L15.2 14.9 M7 12.5 L10.6 16.1 M17 12.5 L13.4 16.1"
        stroke="#8E99AD"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );

const NavRewardsIcon: React.FC<{ active: boolean }> = ({ active }) =>
  active ? (
    <svg
      viewBox="0 0 24 24"
      className="w-[22px] h-[22px] drop-shadow-[0_1px_3px_rgba(0,0,0,0.45)]"
      fill="none"
    >
      <rect x="3.5" y="9" width="17" height="3.6" rx="1" fill="#FFF5D6" />
      <path
        d="M4.8 13.8 H11.1 V20.5 H6 C5.3 20.5 4.8 20 4.8 19.3 V13.8 Z M12.9 13.8 H19.2 V19.3 C19.2 20 18.7 20.5 18 20.5 H12.9 V13.8 Z"
        fill="#FFF5D6"
      />
      <path
        d="M12 9 C11.5 5.4 8.2 4.5 7.4 6.4 C6.9 7.8 9.4 9 12 9 Z M12 9 C12.5 5.4 15.8 4.5 16.6 6.4 C17.1 7.8 14.6 9 12 9 Z"
        stroke="#FFF5D6"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" className="w-[22px] h-[22px]" fill="none">
      <rect
        x="3.5"
        y="9"
        width="17"
        height="3.5"
        rx="1"
        stroke="#8E99AD"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <path
        d="M5 12.5 V19.2 C5 20 5.7 20.6 6.5 20.6 H17.5 C18.3 20.6 19 20 19 19.2 V12.5"
        stroke="#8E99AD"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M12 9 V20.6" stroke="#8E99AD" strokeWidth="1.75" />
      <path
        d="M12 9 C11.2 5.4 8.1 4.6 7.4 6.5 C6.9 7.8 9.4 9 12 9 Z M12 9 C12.8 5.4 15.9 4.6 16.6 6.5 C17.1 7.8 14.6 9 12 9 Z"
        stroke="#8E99AD"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
    </svg>
  );

const NavRanksIcon: React.FC<{ active: boolean }> = ({ active }) =>
  active ? (
    <svg
      viewBox="0 0 24 24"
      className="w-[22px] h-[22px] drop-shadow-[0_1px_3px_rgba(0,0,0,0.45)]"
      fill="none"
    >
      <path
        d="M7 4 H17 V10.5 C17 13.5 14.8 15.8 12 16 C9.2 15.8 7 13.5 7 10.5 V4 Z"
        fill="#FFF5D6"
      />
      <path
        d="M7 6 H4.2 C4 9.5 5 11.8 7.5 12.2 M17 6 H19.8 C20 9.5 19 11.8 16.5 12.2"
        stroke="#FFF5D6"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M12 15.8 V19.5 M8.5 20 H15.5" stroke="#FFF5D6" strokeWidth="2" strokeLinecap="round" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" className="w-[22px] h-[22px]" fill="none">
      <path
        d="M7.5 4.2 H16.5 V10.2 C16.5 13 14.5 15.2 12 15.4 C9.5 15.2 7.5 13 7.5 10.2 V4.2 Z"
        stroke="#8E99AD"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <path
        d="M7.5 6 H4.5 C4.3 9.2 5.3 11.4 7.8 11.8 M16.5 6 H19.5 C19.7 9.2 18.7 11.4 16.2 11.8"
        stroke="#8E99AD"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M12 15.4 V19.6 M8.5 20 H15.5"
        stroke="#8E99AD"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );

const CenterGamepadSvg: React.FC = () => (
  <svg
    viewBox="0 0 28 28"
    className="w-7 h-7 drop-shadow-[0_2px_4px_rgba(124,45,18,0.45)]"
    fill="none"
  >
    <path
      d="M7.8 8.2 H20.2 C23.3 8.2 25.4 11 25.8 15.2 L26.1 18.1 C26.3 20.1 24.4 21.6 22.6 20.8 L19.1 18.9 H8.9 L5.4 20.8 C3.6 21.6 1.7 20.1 1.9 18.1 L2.2 15.2 C2.6 11 4.7 8.2 7.8 8.2 Z"
      fill="#FFFBEB"
    />
    {/* Crisp cutout D-pad */}
    <rect x="7.8" y="10.8" width="2.2" height="5.4" rx="0.7" fill="#EA580C" />
    <rect x="6.2" y="12.4" width="5.4" height="2.2" rx="0.7" fill="#EA580C" />
    {/* Minimalist right buttons */}
    <circle cx="19.6" cy="11.6" r="1.25" fill="#EA580C" />
    <circle cx="21.8" cy="13.8" r="1.25" fill="#EA580C" />
    <circle cx="17.4" cy="13.8" r="1.25" fill="#EA580C" />
    <circle cx="19.6" cy="15.8" r="1.25" fill="#EA580C" />
  </svg>
);

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  onSelectTab,
  hasRewardBadge = false,
  hasTrialsBadge = false,
}) => {
  const uid = useId().replace(/:/g, '');
  const rimId = `navArchGold-${uid}`;

  // Smooth C1-continuous capsule + raised upward center arch in viewBox="0 0 390 88"
  const archPath =
    'M 34 20 L 122 20 C 148 20, 160 3, 195 3 C 230 3, 242 20, 268 20 L 356 20 A 33 33 0 0 1 356 86 L 34 86 A 33 33 0 0 1 34 20 Z';

  const handleSelect = (tab: MainTabId) => {
    sfx.playClick();
    onSelectTab(tab);
  };

  const renderSideTab = (
    tab: Exclude<MainTabId, 'games'>,
    label: string,
    icon: React.ReactNode,
    badge?: React.ReactNode
  ) => {
    const active = activeTab === tab;
    return (
      <button
        key={tab}
        type="button"
        onClick={() => handleSelect(tab)}
        className="relative flex flex-col items-center justify-center h-full pt-1.5 pb-1 transition-transform duration-150 hover:scale-105 active:scale-95 focus:outline-none"
      >
        <div className="relative flex items-center justify-center">
          {icon}
          {badge}
        </div>
        <span
          className={`mt-0.5 text-[11px] leading-tight tracking-wide transition-colors ${
            active ? 'font-semibold text-white' : 'font-medium text-[#8E99AD]'
          }`}
        >
          {label}
        </span>
        {active && (
          <span className="mt-0.5 w-1 h-1 rounded-full bg-[#E5B84B]" />
        )}
      </button>
    );
  };

  const gamesActive = activeTab === 'games';

  return (
    <nav
      aria-label="Primary navigation"
      className="fixed bottom-[max(12px,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 w-[calc(100%-24px)] max-w-[406px] h-[74px] z-[60] pointer-events-auto select-none drop-shadow-[0_14px_28px_rgba(0,0,0,0.65)]"
    >
      {/* Seamless Obsidian Capsule & Upward Center Arch SVG */}
      <svg
        viewBox="0 0 390 88"
        preserveAspectRatio="none"
        className="pointer-events-none absolute -top-[18px] left-0 w-full h-[92px]"
      >
        <defs>
          <linearGradient id={rimId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="rgba(255,215,120,0.12)" />
            <stop offset="28%" stopColor="rgba(255,218,128,0.34)" />
            <stop offset="50%" stopColor="rgba(255,224,140,0.68)" />
            <stop offset="72%" stopColor="rgba(255,218,128,0.34)" />
            <stop offset="100%" stopColor="rgba(255,215,120,0.12)" />
          </linearGradient>
        </defs>
        <path d={archPath} fill="#0D121D" fillOpacity="0.96" />
        <path
          d={archPath}
          fill="none"
          stroke={`url(#${rimId})`}
          strokeWidth="1.2"
          vectorEffect="non-scaling-stroke"
        />
      </svg>

      {/* Raised Sunlit Physical Glass Center GAMES Orb (58x58px) */}
      <button
        type="button"
        aria-label="Games"
        onClick={() => handleSelect('games')}
        className="group absolute left-1/2 -translate-x-1/2 -top-[8px] z-20 w-[58px] h-[58px] rounded-full flex items-center justify-center transition-transform duration-200 hover:scale-105 active:scale-95 focus:outline-none"
        style={{
          background:
            'radial-gradient(circle at 30% 24%, #FFF3C4 0%, #F59E0B 48%, #EA580C 100%)',
          boxShadow: gamesActive
            ? 'inset 0 2px 5px rgba(255,255,255,0.72), inset 0 -4px 8px rgba(124,45,18,0.45), 0 10px 22px rgba(0,0,0,0.58)'
            : 'inset 0 2px 5px rgba(255,255,255,0.65), inset 0 -4px 8px rgba(124,45,18,0.42), 0 8px 18px rgba(0,0,0,0.52)',
        }}
      >
        {gamesActive && (
          <span className="pointer-events-none absolute -inset-1 rounded-full border border-amber-200/70" />
        )}
        <span className="pointer-events-none absolute inset-[1px] rounded-full border border-white/35" />
        <CenterGamepadSvg />
      </button>

      {/* Ergonomic 5-Tab Bar Grid */}
      <div className="relative z-10 grid grid-cols-5 items-center h-full px-2.5">
        {renderSideTab('home', 'Home', <NavHomeIcon active={activeTab === 'home'} />)}

        {renderSideTab(
          'trials',
          'Trials',
          <NavTrialsIcon active={activeTab === 'trials'} />,
          hasTrialsBadge ? (
            <span className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-[#FBBF24] ring-1 ring-[#0D121D]" />
          ) : null
        )}

        {/* Center Spacer Under Raised GAMES Orb */}
        <div aria-hidden="true" className="pointer-events-none" />

        {renderSideTab(
          'rewards',
          'Rewards',
          <NavRewardsIcon active={activeTab === 'rewards'} />,
          hasRewardBadge ? (
            <span className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-[#FF5A4E] ring-1 ring-[#0D121D]" />
          ) : null
        )}

        {renderSideTab('ranks', 'Ranks', <NavRanksIcon active={activeTab === 'ranks'} />)}
      </div>
    </nav>
  );
};
