import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BoxRewardResult, BoxTier, PlayerProgress } from '../types/game';
import { RealisticLootBoxModel } from './RoyalBoxArt';
import { AvatarSvg } from '../assets/svg/AnimalAvatars';
import { GemIcon, SparkleIcon } from '../assets/svg/BrandAndIcons';
import { RollingCounter } from './RollingCounter';
import { GemsPill } from './HudChrome';
import { useParticleBurst } from './ParticleBurst';
import { useFlyingGems } from './FlyingGemsOverlay';
import { getHeroMeta, getPetMeta } from '../data/catalog';
import { THEME_CATALOG } from '../theme/ThemeProvider';
import { sfx } from '../utils/sfx';

type UnboxingStage = 'entry' | 'charge' | 'reveal';

const TIER_VISUALS: Record<
  BoxTier,
  { bg: string; badge: string; particle: 'gold' | 'emerald' | 'royal'; accentText: string }
> = {
  paper: {
    bg: 'rgba(226, 232, 240, 0.36)',
    badge: 'PAPER SUPPLY CRATE',
    particle: 'gold',
    accentText: 'text-slate-200',
  },
  jade: {
    bg: 'rgba(16, 185, 129, 0.44)',
    badge: 'JADE RELIC CHEST',
    particle: 'emerald',
    accentText: 'text-emerald-300',
  },
  solar: {
    bg: 'rgba(245, 158, 11, 0.5)',
    badge: 'SOLAR VAULT',
    particle: 'gold',
    accentText: 'text-amber-300',
  },
  royal: {
    bg: 'rgba(192, 132, 252, 0.52)',
    badge: 'ROYAL TREASURE CHEST',
    particle: 'royal',
    accentText: 'text-purple-200',
  },
  mythic: {
    bg: 'rgba(244, 63, 94, 0.54)',
    badge: 'MYTHIC RELIC VAULT',
    particle: 'gold',
    accentText: 'text-rose-200',
  },
};

/**
 * Frameless Spatial Propelling Unboxing Sequence (ZERO card border, ZERO shake/jitter):
 * 1) Smooth Spatial Entry (0.4s): Chest glides smoothly into open center space.
 * 2) Controlled Energy Charge (0.35s): Smooth vertical compression + seam light rays.
 * 3) Propelling Lid Burst & Parabolic Launch (0.55s): Reward propels smoothly up in open space.
 * 4) Collect & Fly: Reward gems launch along curved Bezier arc straight to Top-Right Wallet.
 */
export const FramelessUnboxingStage: React.FC<{
  tier: BoxTier;
  result: BoxRewardResult;
  progress: PlayerProgress;
  autoOpen?: boolean;
  onClose: () => void;
}> = ({ tier, result, progress, autoOpen = false, onClose }) => {
  const [stage, setStage] = useState<UnboxingStage>('entry');
  const [closing, setClosing] = useState(false);
  const { burstCenter } = useParticleBurst();
  const { reservePendingGems, triggerGemFlight, clearPendingDelta } = useFlyingGems();
  const rewardAnchorRef = useRef<HTMLDivElement | null>(null);
  const chestAnchorRef = useRef<HTMLDivElement | null>(null);
  const reservedRef = useRef(false);

  const style = TIER_VISUALS[tier];

  // Hold earned Gems visually in the wallet until player collects & watches gems fly home
  useEffect(() => {
    if (!reservedRef.current && result.gemsEarned > 0) {
      reservedRef.current = true;
      reservePendingGems(result.gemsEarned);
    }
  }, [reservePendingGems, result.gemsEarned]);

  useEffect(() => {
    return () => {
      clearPendingDelta();
    };
  }, [clearPendingDelta]);

  const beginOpenSequence = () => {
    if (stage !== 'entry') return;
    sfx.chestCharge();
    setStage('charge');

    window.setTimeout(() => {
      sfx.playChestOpen();
      burstCenter(style.particle, 48);
      setStage('reveal');
      window.setTimeout(() => sfx.win(), 180);
    }, 360);
  };

  useEffect(() => {
    sfx.softTap();
    if (!autoOpen) return;
    const t = window.setTimeout(() => {
      beginOpenSequence();
    }, 420);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpen]);

  const unlockedHero = result.unlockedHero ? getHeroMeta(result.unlockedHero) : null;
  const unlockedPet = result.unlockedPet ? getPetMeta(result.unlockedPet) : null;
  const unlockedTheme = result.unlockedTheme
    ? THEME_CATALOG.find((t) => t.id === result.unlockedTheme)
    : null;
  const shardReward = result.shardReward;

  const hasUnlockedCollectible = Boolean(
    unlockedHero || unlockedPet || result.unlockedAvatar || unlockedTheme
  );

  const handleCollect = () => {
    if (closing) return;
    setClosing(true);
    sfx.click();

    if (result.gemsEarned > 0) {
      const rect = rewardAnchorRef.current?.getBoundingClientRect();
      const ox = rect ? rect.left + rect.width * 0.5 : window.innerWidth * 0.5;
      const oy = rect ? rect.top + rect.height * 0.45 : window.innerHeight * 0.48;
      triggerGemFlight(ox, oy, result.gemsEarned, {
        alreadyReserved: true,
        variant: tier === 'royal' ? 'amethyst' : tier === 'solar' || tier === 'mythic' ? 'gold' : 'emerald',
      });
    }

    window.setTimeout(() => {
      onClose();
    }, 260);
  };

  const content = (
    <div
      className={`pointer-events-auto fixed inset-0 z-[95] max-w-[430px] w-full mx-auto bg-slate-950/84 backdrop-blur-md flex flex-col items-center justify-between pt-[max(16px,env(safe-area-inset-top))] pb-[max(24px,env(safe-area-inset-bottom))] px-4 select-none overflow-hidden transition-opacity duration-300 ${
        closing ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Persistent Top-Right Gem Wallet Anchor inside Frameless Backdrop */}
      <div className="absolute top-[max(12px,env(safe-area-inset-top))] right-3 z-30">
        <GemsPill gems={progress.gems} />
      </div>

      {/* Top Spatial Rarity Header (no modal box/frame) */}
      <div className="mt-10 text-center anim-spatial-title shrink-0">
        <span
          className={`inline-block px-4 py-1 rounded-full bg-slate-900/75 border border-white/15 text-[11px] font-black tracking-[0.22em] uppercase ${style.accentText}`}
        >
          {style.badge}
        </span>
      </div>

      {/* Open Center Stage */}
      <div className="relative flex-1 w-full max-w-sm flex flex-col items-center justify-center">
        {/* Breathing Ambient Radial Glow */}
        <div
          className={`pointer-events-none absolute w-72 h-72 rounded-full blur-3xl transition-all duration-500 ${
            stage === 'charge'
              ? 'scale-125 opacity-95'
              : stage === 'reveal'
              ? 'scale-110 opacity-85'
              : 'scale-95 opacity-65'
          }`}
          style={{ backgroundColor: style.bg }}
        />

        {/* Rotating Volumetric Rays during Charge & Reveal */}
        {(stage === 'charge' || stage === 'reveal') && (
          <div className="pointer-events-none absolute w-80 h-80 opacity-45 anim-rays-spin">
            <svg viewBox="0 0 120 120" className="w-full h-full">
              {Array.from({ length: 12 }).map((_, i) => (
                <polygon
                  key={i}
                  points="60,60 54,0 66,0"
                  fill="#FEF08A"
                  fillOpacity="0.24"
                  transform={`rotate(${i * 30} 60 60)`}
                />
              ))}
            </svg>
          </div>
        )}

        {/* Stage 1 & 2: Frameless 3D Chest Gliding & Compressing Smoothly */}
        {(stage === 'entry' || stage === 'charge') && (
          <div
            ref={chestAnchorRef}
            onClick={beginOpenSequence}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') beginOpenSequence();
            }}
            className="relative z-10 flex flex-col items-center cursor-pointer focus:outline-none select-none"
          >
            {/* Seam light bloom while charging */}
            {stage === 'charge' && (
              <div className="pointer-events-none absolute inset-0 rounded-full bg-amber-200/45 blur-xl scale-110 transition-transform duration-300" />
            )}

            <div className={stage === 'entry' ? 'anim-box-levitate' : 'anim-box-compress'}>
              <RealisticLootBoxModel
                tier={tier}
                className="w-44 h-44 sm:w-48 sm:h-48 drop-shadow-[0_22px_36px_rgba(0,0,0,0.85)]"
              />
            </div>

            <div className="pointer-events-none mt-4 w-36 h-4 rounded-full bg-black/60 blur-md" />
          </div>
        )}

        {/* Stage 3: Light Shockwave + Propelled Floating Item Reveal */}
        {stage === 'reveal' && (
          <div
            ref={rewardAnchorRef}
            className="relative z-20 flex flex-col items-center text-center w-full"
          >
            {/* Expanding Shockwave Halo at Launch Moment */}
            <div className="pointer-events-none absolute top-14 w-36 h-36 rounded-full border-2 border-amber-200/80 anim-shockwave" />

            {/* Reward Object Propelled Upward along Smooth Parabolic Arc */}
            <div className="relative flex items-center justify-center min-h-[168px] anim-item-propel">
              <SparkleIcon className="w-7 h-7 absolute -top-2 -right-5 opacity-85" />
              {unlockedHero ? (
                <img
                  src={unlockedHero.previewImage}
                  alt={unlockedHero.name}
                  className="h-44 w-auto object-contain drop-shadow-[0_18px_36px_rgba(0,0,0,0.75)]"
                />
              ) : unlockedPet ? (
                <img
                  src={unlockedPet.image}
                  alt={unlockedPet.name}
                  className="h-36 w-auto object-contain drop-shadow-[0_18px_36px_rgba(0,0,0,0.75)]"
                />
              ) : result.unlockedAvatar ? (
                <div className="w-32 h-32 rounded-full border-4 border-amber-300/80 overflow-hidden shadow-xl">
                  <AvatarSvg avatarId={result.unlockedAvatar} />
                </div>
              ) : unlockedTheme ? (
                <div
                  className="w-32 h-32 rounded-3xl border-4 border-amber-300/80 shadow-xl"
                  style={{ background: unlockedTheme.previewSwatch }}
                />
              ) : (
                <GemIcon
                  variant={result.isJackpot ? 'gold' : tier === 'royal' ? 'amethyst' : 'emerald'}
                  className="w-28 h-28 drop-shadow-[0_18px_36px_rgba(0,0,0,0.75)]"
                />
              )}
            </div>

            {/* 2026 Floating Spatial Typography & Translucent Stat Pills */}
            <div className="mt-4 space-y-2 anim-spatial-title" style={{ animationDelay: '120ms' }}>
              <h2 className="font-display font-black text-4xl sm:text-[42px] leading-none tracking-wide text-embossed-gold uppercase">
                {result.isJackpot ? 'MEGA JACKPOT!' : 'REWARD UNLOCKED'}
              </h2>
              <p className="text-sm sm:text-base font-extrabold text-white/95 drop-shadow">
                {result.label}
              </p>

              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {result.gemsEarned > 0 && (
                  <div className="hud-panel px-4 py-1.5 rounded-full flex items-center gap-1.5 border border-emerald-500/55 shadow-md">
                    <GemIcon className="w-4 h-4" />
                    <RollingCounter
                      value={result.gemsEarned}
                      prefix="+"
                      suffix=" Gems"
                      className="font-sans font-extrabold text-sm text-emerald-300"
                    />
                  </div>
                )}
                {shardReward && (
                  <div className="hud-panel px-3.5 py-1.5 rounded-full flex items-center gap-1.5 border border-amber-300/55 shadow-md">
                    <svg viewBox="0 0 20 20" className="w-4 h-4 shrink-0" fill="none" aria-hidden="true">
                      <polygon points="10,2 16,8 13.5,18 6.5,18 4,8" fill="#FBBF24" stroke="#FEF3C7" strokeWidth="1.2" />
                      <polygon points="10,2 16,8 10,10" fill="#FFFBEB" fillOpacity="0.45" />
                    </svg>
                    <span className="font-sans font-extrabold text-xs text-amber-200 whitespace-nowrap">
                      +{shardReward.amount} {shardReward.name} {shardReward.amount === 1 ? 'Shard' : 'Shards'}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Floating Action CTA (no enclosed box) */}
      <div className="relative z-20 shrink-0 w-full max-w-xs">
        {stage === 'entry' ? (
          <div className="cta-aura-wrap">
            <button
              type="button"
              onClick={beginOpenSequence}
              className="btn-gold-glow w-full py-3.5 rounded-2xl text-xl tracking-wider"
            >
              TAP TO OPEN
            </button>
          </div>
        ) : stage === 'charge' ? (
          <div className="text-center font-display font-black text-xl tracking-widest text-amber-200 uppercase">
            UNLOCKING RELIC...
          </div>
        ) : (
          <div className="cta-aura-wrap">
            <button
              type="button"
              onClick={handleCollect}
              className="btn-gold-glow w-full py-3.5 rounded-2xl text-xl tracking-wider"
            >
              {hasUnlockedCollectible ? 'COLLECT & EQUIP' : 'COLLECT'}
            </button>
          </div>
        )}
      </div>
    </div>
  );

  const portalRoot = typeof document !== 'undefined' ? document.body : null;
  return portalRoot ? createPortal(content, portalRoot) : content;
};
