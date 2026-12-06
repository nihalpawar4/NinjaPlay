import React, { useState } from 'react';
import { sfx } from '../utils/sfx';

export interface GemPackSpec {
  id: string;
  gems: number;
  title: string;
  priceInr: string;
  badge?: string;
  badgeTone?: 'amber' | 'emerald' | 'imperial';
  featured?: boolean;
}

export const GEM_STORE_PACKS: GemPackSpec[] = [
  {
    id: 'pack_150',
    gems: 150,
    title: 'Scout Pouch',
    priceInr: '₹29',
  },
  {
    id: 'pack_450',
    gems: 450,
    title: 'Lantern Cache',
    priceInr: '₹79',
    badge: '+15% BONUS',
    badgeTone: 'amber',
  },
  {
    id: 'pack_1200',
    gems: 1200,
    title: 'Temple Coffer',
    priceInr: '₹199',
    badge: 'POPULAR • +25%',
    badgeTone: 'emerald',
  },
  {
    id: 'pack_3200',
    gems: 3200,
    title: 'Ronin Reserve',
    priceInr: '₹499',
    badge: '+40% BONUS',
    badgeTone: 'amber',
  },
  {
    id: 'pack_8000',
    gems: 8000,
    title: 'Shogun Treasury',
    priceInr: '₹999',
    badge: 'BEST VALUE • +60%',
    badgeTone: 'imperial',
  },
  {
    id: 'pack_20000',
    gems: 20000,
    title: 'Grand Imperial Vault',
    priceInr: '₹1,999',
    badge: '+80% BONUS',
    badgeTone: 'imperial',
    featured: true,
  },
];

export const GEM_STORE_COMING_SOON_MESSAGE =
  'Gem packs in ₹ INR via UPI & Google Play are launching soon. Earn Gems now in Games & Trials!';

const PackClusterArtwork: React.FC<{ tier: number }> = ({ tier }) => {
  const gemColor = tier >= 5 ? '#34D399' : '#10B981';
  const facetLight = tier >= 4 ? '#A7F3D0' : '#6EE7B7';
  const count = Math.min(5, Math.max(1, tier));

  return (
    <svg viewBox="0 0 88 64" className="w-16 h-12 shrink-0 drop-shadow-[0_6px_12px_rgba(16,185,129,0.45)]" fill="none" aria-hidden="true">
      <defs>
        <radialGradient id={`gemHalo_${tier}`} cx="50%" cy="55%" r="50%">
          <stop offset="0%" stopColor="rgba(16,185,129,0.45)" />
          <stop offset="70%" stopColor="rgba(251,191,36,0.18)" />
          <stop offset="100%" stopColor="rgba(0,0,0,0)" />
        </radialGradient>
        <linearGradient id={`goldTrim_${tier}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="50%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#78350F" />
        </linearGradient>
      </defs>
      <ellipse cx="44" cy="40" rx="34" ry="20" fill={`url(#gemHalo_${tier})`} />

      {/* Ornate pedestal cradle for higher tiers */}
      {tier >= 4 && (
        <path
          d="M16 42 C24 54, 64 54, 72 42 L66 53 C56 58, 32 58, 22 53 Z"
          fill="#1E293B"
          stroke={`url(#goldTrim_${tier})`}
          strokeWidth="1.5"
        />
      )}

      {/* Side wing gems */}
      {count >= 2 && (
        <polygon
          points="24,18 33,24 30,44 19,38"
          fill="#059669"
          stroke={facetLight}
          strokeWidth="1.2"
        />
      )}
      {count >= 3 && (
        <polygon
          points="64,18 69,38 58,44 55,24"
          fill="#047857"
          stroke={facetLight}
          strokeWidth="1.2"
        />
      )}

      {/* Upper crown shards for mega packs */}
      {count >= 4 && (
        <>
          <polygon points="33,10 40,17 33,29 27,20" fill={facetLight} opacity="0.92" />
          <polygon points="55,10 61,20 55,29 48,17" fill="#34D399" opacity="0.92" />
        </>
      )}

      {/* Central Emerald Cut Jewel */}
      <polygon
        points="44,8 57,21 53,48 35,48 31,21"
        fill={gemColor}
        stroke="#ECFDF5"
        strokeWidth="1.4"
      />
      <polygon points="44,12 52,22 49,43 39,43 36,22" fill={facetLight} opacity="0.58" />
      <polygon points="44,8 52,22 44,24 36,22" fill="#FFFFFF" opacity="0.45" />

      {/* Sparkle stars */}
      <path d="M18 14 L19.5 18 L23.5 19.5 L19.5 21 L18 25 L16.5 21 L12.5 19.5 L16.5 18 Z" fill="#FEF08A" />
      {tier >= 5 && (
        <path d="M72 13 L73.2 16 L76 17.2 L73.2 18.4 L72 21.5 L70.8 18.4 L68 17.2 L70.8 16 Z" fill="#FDE047" />
      )}
    </svg>
  );
};

export const GemStoreGrid: React.FC<{
  onSelectPack?: (message: string, pack: GemPackSpec) => void;
}> = ({ onSelectPack }) => {
  const [notice, setNotice] = useState<string | null>(null);

  const handlePackTap = (pack: GemPackSpec) => {
    sfx.softTap();
    setNotice(GEM_STORE_COMING_SOON_MESSAGE);
    onSelectPack?.(GEM_STORE_COMING_SOON_MESSAGE, pack);
  };

  return (
    <div className="space-y-2.5 pb-1">
      {/* Header Strip */}
      <div className="rounded-2xl bg-slate-900/90 border border-amber-300/40 p-3 flex items-center justify-between gap-2 shadow-[0_8px_24px_rgba(0,0,0,0.45)]">
        <div className="min-w-0">
          <p className="font-display font-black text-sm tracking-wider text-embossed-gold truncate">
            TREASURY GEM STORE
          </p>
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-300 mt-0.5 truncate">
            UPI &amp; PLAY STORE LAUNCHING SOON
          </p>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-300/45 text-[10px] font-black tracking-widest text-amber-200 uppercase shrink-0">
          COMING SOON
        </span>
      </div>

      {/* Inline Frosted Coming-Soon Confirmation */}
      {notice && (
        <div className="rounded-2xl bg-amber-950/75 border border-amber-300/60 px-3 py-2.5 text-[11px] font-bold text-amber-100 leading-relaxed shadow-lg animate-pop-in">
          {notice}
        </div>
      )}

      {/* 6 INR Packs Grid (5 standard + 1 full-width featured Imperial Vault) */}
      <div className="grid grid-cols-2 gap-2.5">
        {GEM_STORE_PACKS.map((pack, idx) => {
          const isFeatured = Boolean(pack.featured);
          const badgeClass =
            pack.badgeTone === 'imperial'
              ? 'bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 text-slate-950'
              : pack.badgeTone === 'emerald'
                ? 'bg-emerald-500/90 text-slate-950'
                : 'bg-amber-500/25 border border-amber-300/60 text-amber-200';

          return (
            <button
              key={pack.id}
              type="button"
              onClick={() => handlePackTap(pack)}
              className={`relative text-left rounded-2xl border transition active:scale-[0.98] overflow-hidden ${
                isFeatured
                  ? 'col-span-2 p-3.5 bg-gradient-to-br from-slate-900 via-[#16120B] to-slate-950 border-amber-300/75 shadow-[0_10px_28px_rgba(251,191,36,0.22)] flex items-center justify-between gap-3'
                  : 'p-2.5 bg-slate-900/88 border-amber-300/35 hover:border-amber-300/75 flex flex-col justify-between gap-2'
              }`}
            >
              {pack.badge && (
                <span
                  className={`inline-block self-start px-2 py-0.5 rounded-full text-[9px] font-black tracking-wider uppercase ${badgeClass}`}
                >
                  {pack.badge}
                </span>
              )}

              <div className={`flex items-center ${isFeatured ? 'gap-3' : 'gap-2'}`}>
                <PackClusterArtwork tier={idx + 1} />
                <div className="min-w-0">
                  <p className="font-display font-black text-lg leading-none text-white tabular-nums">
                    {pack.gems.toLocaleString()} Gems
                  </p>
                  <p className="text-[10px] font-bold text-slate-300 mt-1 truncate">
                    {pack.title}
                  </p>
                </div>
              </div>

              <div
                className={`${
                  isFeatured ? 'shrink-0 px-4 py-2' : 'w-full py-1.5 text-center'
                } rounded-xl bg-gradient-to-b from-amber-300 via-amber-500 to-amber-700 border border-amber-100/75 text-slate-950 font-display font-black text-sm tracking-wide shadow`}
              >
                {pack.priceInr}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
