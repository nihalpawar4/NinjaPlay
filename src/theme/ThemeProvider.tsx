import React, { createContext, useContext, useEffect } from 'react';
import { ThemeId } from '../types/game';

export interface ThemeMeta {
  id: ThemeId;
  name: string;
  subtitle: string;
  price: number;
  unlockTier: 'default' | 'paper' | 'jade' | 'royal';
  previewSwatch: string;
}

export const THEME_CATALOG: ThemeMeta[] = [
  {
    id: 'sunlit-courtyard',
    name: 'Sunlit Courtyard',
    subtitle: 'Golden-hour temple waterfalls & warm sandstone',
    price: 0,
    unlockTier: 'default',
    previewSwatch: 'linear-gradient(135deg, #FFE169 0%, #38BDF8 50%, #16A34A 100%)',
  },
  {
    id: 'emerald-jungle',
    name: 'Emerald Jungle',
    subtitle: 'Deep rainforest canopy & sunlit shafts',
    price: 3000,
    unlockTier: 'paper',
    previewSwatch: 'linear-gradient(135deg, #A3E635 0%, #10B981 55%, #064E3B 100%)',
  },
  {
    id: 'twilight-lanterns',
    name: 'Twilight Lanterns',
    subtitle: 'Moonlit shrine with glowing fireflies',
    price: 5500,
    unlockTier: 'jade',
    previewSwatch: 'linear-gradient(135deg, #FBBF24 0%, #4338CA 55%, #0F172A 100%)',
  },
  {
    id: 'obsidian-stealth',
    name: 'Obsidian Sanctum',
    subtitle: 'Basalt stone courtyard gilded in molten gold',
    price: 9000,
    unlockTier: 'royal',
    previewSwatch: 'linear-gradient(135deg, #FACC15 0%, #1E293B 55%, #090D16 100%)',
  },
];

interface ThemeContextValue {
  theme: ThemeId;
  setTheme: (theme: ThemeId) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'sunlit-courtyard',
  setTheme: () => {},
});

export const useTheme = () => useContext(ThemeContext);

export const ThemeProvider: React.FC<{
  theme: ThemeId;
  onChangeTheme: (theme: ThemeId) => void;
  children: React.ReactNode;
}> = ({ theme, onChangeTheme, children }) => {
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  return (
    <ThemeContext.Provider value={{ theme, setTheme: onChangeTheme }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const ScenicBackdrop: React.FC<{
  theme: ThemeId;
  variant?: 'home' | 'courtyard' | 'ocean' | 'splash';
}> = ({ theme, variant = 'courtyard' }) => {
  const getBackdropSrc = () => {
    if (variant === 'ocean') return '/art/worldmap-islands.jpg';
    if (variant === 'splash') return '/art/splash-courtyard.jpg';
    if (theme === 'emerald-jungle') return '/art/theme-emerald-jungle.jpg';
    if (theme === 'twilight-lanterns') return '/art/theme-twilight-lanterns.jpg';
    if (theme === 'obsidian-stealth') return '/art/theme-twilight-lanterns.jpg';
    return '/art/courtyard-bg.jpg';
  };

  const fireflies = [
    { left: '14%', top: '24%', delay: '0s' },
    { left: '78%', top: '20%', delay: '0.9s' },
    { left: '24%', top: '52%', delay: '1.7s' },
    { left: '84%', top: '46%', delay: '2.3s' },
    { left: '48%', top: '32%', delay: '1.2s' },
    { left: '66%', top: '62%', delay: '0.5s' },
    { left: '18%', top: '68%', delay: '2.8s' },
  ];

  const isStealth = theme === 'obsidian-stealth' && variant !== 'ocean' && variant !== 'splash';

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden bg-[#0A0F1A]">
      <img
        src={getBackdropSrc()}
        alt=""
        className="absolute inset-0 h-full w-full object-cover object-center transition-all duration-500"
        style={{
          filter: isStealth
            ? 'grayscale(0.95) brightness(0.32) contrast(1.3)'
            : variant === 'ocean' && theme === 'twilight-lanterns'
            ? 'brightness(0.75) hue-rotate(15deg)'
            : variant === 'ocean' && theme === 'obsidian-stealth'
            ? 'grayscale(0.65) brightness(0.58) contrast(1.15)'
            : 'none',
        }}
      />

      {/* Obsidian Stealth Architectural Matte Charcoal Vault + Electric Lime Rim Overlay */}
      {isStealth && (
        <div className="absolute inset-0">
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 50% 44%, rgba(198,255,0,0.12) 0%, rgba(14,16,20,0.68) 46%, rgba(8,10,14,0.92) 100%)',
            }}
          />
          <div
            className="absolute inset-0 opacity-65"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(198,255,0,0.09) 1px, transparent 1px), linear-gradient(to bottom, rgba(198,255,0,0.09) 1px, transparent 1px)',
              backgroundSize: '26px 26px',
            }}
          />
          {/* Sleek Stealth Monolith Rim Pillars */}
          <svg viewBox="0 0 430 900" className="absolute inset-0 w-full h-full opacity-75" preserveAspectRatio="none">
            <line x1="28" y1="0" x2="28" y2="620" stroke="#C6FF00" strokeOpacity="0.38" strokeWidth="2" />
            <line x1="402" y1="0" x2="402" y2="620" stroke="#C6FF00" strokeOpacity="0.38" strokeWidth="2" />
            <polygon points="0,635 430,635 430,900 0,900" fill="#0E1014" fillOpacity="0.72" />
            <line x1="0" y1="635" x2="430" y2="635" stroke="#C6FF00" strokeOpacity="0.45" strokeWidth="1.5" />
          </svg>
        </div>
      )}

      {/* Atmospheric Blending Scrim */}
      <div
        className="absolute inset-0"
        style={{
          background:
            variant === 'home'
              ? 'linear-gradient(180deg, rgba(8,14,26,0.34) 0%, rgba(8,14,26,0) 26%, rgba(8,14,26,0) 64%, rgba(8,14,26,0.58) 100%)'
              : variant === 'ocean'
              ? 'linear-gradient(180deg, rgba(8,24,42,0.22) 0%, rgba(8,24,42,0) 22%, rgba(8,24,42,0) 70%, rgba(8,24,42,0.48) 100%)'
              : 'linear-gradient(180deg, rgba(8,14,26,0.44) 0%, rgba(8,14,26,0.16) 38%, rgba(8,14,26,0.58) 100%)',
        }}
      />

      {/* Twilight Lanterns Floating Fireflies */}
      {theme === 'twilight-lanterns' &&
        fireflies.map((f, i) => (
          <div
            key={i}
            className="firefly-particle absolute h-1.5 w-1.5 rounded-full bg-amber-300/85 shadow-[0_0_5px_rgba(253,224,71,0.45)]"
            style={{ left: f.left, top: f.top, animationDelay: f.delay }}
          />
        ))}
    </div>
  );
};
