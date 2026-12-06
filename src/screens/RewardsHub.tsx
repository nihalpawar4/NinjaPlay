import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BoxRewardResult, BoxTier, HeroId, PetId, PlayerProgress, ThemeId } from '../types/game';
import {
  CheckCircleIcon,
  ChestIcon,
  CrownIcon,
  GemIcon,
  HamburgerIcon,
  SpinWheelIcon,
  StreakCalendarIcon,
} from '../assets/svg/Icons';
import {
  getPlayPassShortBadgeLabel,
  isPlayPassActive,
} from '../services/playPassService';
import { RealisticLootBoxModel } from '../components/RoyalBoxArt';
import { FramelessUnboxingStage } from '../components/FramelessUnboxingStage';
import { GemStoreGrid } from '../components/GemStoreGrid';
import { BackRoundButton, GemsPill } from '../components/HudChrome';
import { HeroTurntable360, LiveNaturalPet } from '../components/HeroPedestalStage';
import { useGameContext } from '../context/GameContext';
import { HERO_CATALOG, HeroMeta, PET_CATALOG, PetMeta } from '../data/catalog';
import { THEME_CATALOG } from '../theme/ThemeProvider';
import {
  BOX_COSTS,
  SURPRISE_BOX_CATALOG,
  canClaimDailyBox,
  canClaimStreakToday,
  getDailyBoxCooldownRemainingMs,
  getSpinCooldownRemainingMs,
  rollSurpriseBox,
} from '../engine/rewardsEngine';
import { sfx } from '../utils/sfx';

type RewardsCategoryTab = 'boxes' | 'gems' | 'heroes' | 'pets' | 'themes';

const THEME_PREVIEW_IMG: Record<ThemeId, string | null> = {
  'sunlit-courtyard': '/art/courtyard-bg.jpg',
  'emerald-jungle': '/art/theme-emerald-jungle.jpg',
  'twilight-lanterns': '/art/theme-twilight-lanterns.jpg',
  'obsidian-stealth': null,
};

function formatShortHoursMins(ms: number): string {
  const totalMin = Math.max(1, Math.ceil(ms / 60000));
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export const RewardsHub: React.FC<{
  progress: PlayerProgress;
  onBack: () => void;
  onOpenShop: () => void;
  onOpenDrawer: () => void;
  onOpenDailySpin: () => void;
  onOpenStreakSheet: () => void;
  onTriggerDailyBox: () => void;
  onOpenSurpriseBox: (cost: number, result: BoxRewardResult, txId?: string) => void;
  onOpenPlayPass?: () => void;
}> = ({
  progress,
  onBack,
  onOpenShop,
  onOpenDrawer,
  onOpenDailySpin,
  onOpenStreakSheet,
  onTriggerDailyBox,
  onOpenSurpriseBox,
  onOpenPlayPass,
}) => {
  const {
    spendGems,
    purchaseHero,
    equipHero,
    purchasePet,
    equipPet,
    setActiveTheme,
    purchaseTheme,
  } = useGameContext();
  const latestProgressRef = useRef(progress);
  latestProgressRef.current = progress;

  const [activeCategory, setActiveCategory] = useState<RewardsCategoryTab>('boxes');
  const [spinCooldownMs, setSpinCooldownMs] = useState(() =>
    getSpinCooldownRemainingMs(progress)
  );
  const [dailyBoxMs, setDailyBoxMs] = useState(() =>
    getDailyBoxCooldownRemainingMs(progress)
  );
  const [passNowMs, setPassNowMs] = useState(() => Date.now());
  const [openInfoTier, setOpenInfoTier] = useState<BoxTier | null>(null);
  const [previewHero, setPreviewHero] = useState<HeroMeta | null>(null);
  const [previewPet, setPreviewPet] = useState<PetMeta | null>(null);
  const [openingBox, setOpeningBox] = useState<{
    tier: BoxTier;
    result: BoxRewardResult;
  } | null>(null);

  useEffect(() => {
    setSpinCooldownMs(getSpinCooldownRemainingMs(progress));
    setDailyBoxMs(getDailyBoxCooldownRemainingMs(progress));
    const timer = window.setInterval(() => {
      setSpinCooldownMs(getSpinCooldownRemainingMs(latestProgressRef.current));
      setDailyBoxMs(getDailyBoxCooldownRemainingMs(latestProgressRef.current));
      setPassNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [progress]);

  const streakClaimable = canClaimStreakToday(progress);
  const freeSpinReady = spinCooldownMs === 0;
  const dailyBoxReady = canClaimDailyBox(progress);
  const displayStreakDay =
    Math.min(7, (progress.streakDay % 7) + (streakClaimable ? 1 : 0)) || 7;

  const boxOpenSeqRef = useRef(0);

  const handleOpenBox = (tier: BoxTier) => {
    const cost = BOX_COSTS[tier];
    boxOpenSeqRef.current += 1;
    const actionKey = `rewards_box_${tier}_${Date.now()}_${boxOpenSeqRef.current}`;
    if (!spendGems(cost, `Need ${cost} Gems for ${tier.toUpperCase()} Vault`, `debit_${actionKey}`)) {
      return;
    }
    const latest = latestProgressRef.current;
    const result = rollSurpriseBox(
      tier,
      latest.unlockedAvatars,
      latest.unlockedThemes,
      latest.unlockedHeroes,
      latest.unlockedPets
    );
    onOpenSurpriseBox(0, result, `credit_${actionKey}`);
    setOpeningBox({ tier, result });
  };

  const handleConfirmHero = (heroId: HeroId) => {
    if (progress.unlockedHeroes.includes(heroId)) {
      equipHero(heroId);
      setPreviewHero(null);
    } else {
      const res = purchaseHero(heroId);
      if (res.ok) setPreviewHero(null);
    }
  };

  const handleConfirmPet = (petId: PetId) => {
    if (progress.unlockedPets.includes(petId)) {
      equipPet(petId);
      setPreviewPet(null);
    } else {
      const res = purchasePet(petId);
      if (res.ok) setPreviewPet(null);
    }
  };

  const gridBoxes = SURPRISE_BOX_CATALOG.filter((b) => b.tier !== 'mythic');
  const mythicBox = SURPRISE_BOX_CATALOG.find((b) => b.tier === 'mythic');
  const infoBoxMeta = openInfoTier
    ? SURPRISE_BOX_CATALOG.find((b) => b.tier === openInfoTier) ?? null
    : null;

  return (
    <div className="relative flex flex-col h-full w-full overflow-hidden">
      {/* FIXED TOP HEADER (zero clipping) */}
      <header className="shrink-0 flex items-center justify-between gap-2 pt-[max(14px,env(safe-area-inset-top))] px-4 pb-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <BackRoundButton onClick={onBack} />
          <h1 className="font-display font-black text-[30px] leading-none tracking-wide text-embossed-gold truncate">
            REWARDS
          </h1>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <GemsPill gems={progress.gems} onAddClick={onOpenShop} />
          <button
            type="button"
            onClick={() => {
              sfx.click();
              onOpenDrawer();
            }}
            aria-label="Open menu drawer"
            className="hud-icon-btn w-9 h-9 rounded-full flex items-center justify-center"
          >
            <HamburgerIcon className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* SCROLLABLE BODY (strictly shrink-0 on every child card) */}
      <div className="flex-1 min-h-0 overflow-y-auto ninja-scroll px-4 pb-[104px] space-y-4">
        {/* 1. COMPACT 3-CARD QUICK REWARDS LAUNCHER ROW */}
        <section className="grid grid-cols-3 gap-2.5 shrink-0">
          {/* 7-DAY STREAK LAUNCHER */}
          <button
            type="button"
            onClick={() => {
              sfx.click();
              onOpenStreakSheet();
            }}
            className="hud-panel rounded-2xl p-2.5 flex flex-col items-center justify-between gap-1.5 border border-[rgba(218,179,108,0.28)] hover:border-amber-300/65 active:scale-[0.97] transition-all text-center"
          >
            <StreakCalendarIcon className="w-10 h-10" />
            <span className="font-display font-black text-[11px] leading-none tracking-wider text-white">
              7-DAY STREAK
            </span>
            <span
              className={`px-2 py-0.5 rounded-full text-[9px] font-black tracking-wider ${
                streakClaimable
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-800 border border-slate-600 text-amber-200'
              }`}
            >
              {streakClaimable ? 'CLAIM' : `DAY ${displayStreakDay}`}
            </span>
          </button>

          {/* FULL-SCREEN DAILY SPIN LAUNCHER */}
          <button
            type="button"
            onClick={() => {
              sfx.click();
              onOpenDailySpin();
            }}
            className="hud-panel rounded-2xl p-2.5 flex flex-col items-center justify-between gap-1.5 border border-[rgba(218,179,108,0.28)] hover:border-amber-300/65 active:scale-[0.97] transition-all text-center"
          >
            <SpinWheelIcon className="w-10 h-10" />
            <span className="font-display font-black text-[11px] leading-none tracking-wider text-white">
              DAILY SPIN
            </span>
            <span
              className={`px-2 py-0.5 rounded-full text-[9px] font-black tracking-wider tabular-nums ${
                freeSpinReady
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-800 border border-slate-600 text-amber-200'
              }`}
            >
              {freeSpinReady ? 'FREE' : formatShortHoursMins(spinCooldownMs)}
            </span>
          </button>

          {/* FREE 24H DAILY SUPPLY BOX LAUNCHER */}
          <button
            type="button"
            onClick={() => {
              sfx.click();
              onTriggerDailyBox();
            }}
            className="hud-panel rounded-2xl p-2.5 flex flex-col items-center justify-between gap-1.5 border border-emerald-500/35 hover:border-emerald-400/65 active:scale-[0.97] transition-all text-center"
          >
            <RealisticLootBoxModel tier="paper" className="w-10 h-10" />
            <span className="font-display font-black text-[11px] leading-none tracking-wider text-white">
              DAILY BOX
            </span>
            <span
              className={`px-2 py-0.5 rounded-full text-[9px] font-black tracking-wider tabular-nums ${
                dailyBoxReady
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-800 border border-slate-600 text-amber-200'
              }`}
            >
              {dailyBoxReady ? 'OPEN' : formatShortHoursMins(dailyBoxMs)}
            </span>
          </button>
        </section>

        {/* NINJAPLAY PASS PROMO / ACTIVE COUNTDOWN BANNER */}
        {onOpenPlayPass && (
          <button
            type="button"
            onClick={() => {
              sfx.click();
              onOpenPlayPass();
            }}
            className="shrink-0 w-full rounded-2xl bg-gradient-to-r from-[#261B0B] via-[#131823] to-[#1F1709] border border-[#DAB36C]/55 hover:border-[#FDE68A] px-3.5 py-2.5 flex items-center justify-between gap-2.5 shadow-md transition active:scale-[0.99]"
          >
            <div className="flex items-center gap-2.5 min-w-0 text-left">
              <div className="w-9 h-9 rounded-xl bg-[#2E210C] border border-[#DAB36C]/55 flex items-center justify-center shrink-0">
                <CrownIcon className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="font-display font-black text-base tracking-wide text-[#FDE68A] leading-none truncate">
                  NINJAPLAY PASS
                </p>
                <p className="text-[10.5px] font-semibold text-slate-300 truncate mt-1">
                  {getPlayPassShortBadgeLabel(progress.playPass, passNowMs) ??
                    'Unlock all 6 Heroes, 6 Pets & 4 Themes (20–33% OFF)'}
                </p>
              </div>
            </div>
            <span className="shrink-0 px-3 py-1 rounded-xl btn-gold-glow !py-1 text-xs tracking-wider">
              {isPlayPassActive(progress.playPass, passNowMs) ? 'ACTIVE' : 'VIEW'}
            </span>
          </button>
        )}

        {/* 2. CLEAN CATEGORY PILL SWITCHER */}
        <section className="shrink-0 grid grid-cols-5 gap-1 hud-panel rounded-2xl p-1.5 border border-white/15">
          {(
            [
              { id: 'boxes', label: 'Boxes' },
              { id: 'gems', label: 'Gems' },
              { id: 'heroes', label: 'Heroes' },
              { id: 'pets', label: 'Pets' },
              { id: 'themes', label: 'Themes' },
            ] as const
          ).map((t) => {
            const active = activeCategory === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  sfx.softTap();
                  setActiveCategory(t.id);
                }}
                className={`py-2 rounded-xl font-display font-black text-[11px] tracking-wider uppercase transition ${
                  active
                    ? 'btn-gold-glow !py-2 text-[11px]'
                    : 'text-slate-300 hover:text-white hover:bg-white/5'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </section>

        {/* 3. SPACIOUS PRIMARY VAULT / ARMORY SHOWCASE GRID */}
        {activeCategory === 'boxes' && (
          <section className="shrink-0 space-y-2.5">
            <div className="grid grid-cols-2 gap-2.5">
              {gridBoxes.map((box) => {
                const infoOpen = openInfoTier === box.tier;
                return (
                  <div
                    key={box.tier}
                    className={`relative rounded-2xl bg-[#0F172A]/95 border ${box.ringClass} p-3 flex flex-col items-center text-center shadow-lg`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        sfx.softTap();
                        setOpenInfoTier(infoOpen ? null : box.tier);
                      }}
                      aria-label={`${box.title} drop rates`}
                      className="absolute top-2 right-2 w-5 h-5 rounded-full bg-slate-800/90 border border-white/20 text-[10px] font-black text-slate-200 flex items-center justify-center hover:border-amber-300"
                    >
                      i
                    </button>

                    <span
                      className={`px-2 py-0.5 rounded-full text-[9px] font-black tracking-wider uppercase ${box.badgeClass}`}
                    >
                      {box.rarity}
                    </span>

                    <span className="font-display font-black text-sm tracking-wider text-white mt-1">
                      {box.title}
                    </span>

                    <div className="my-2 relative">
                      <div
                        className="pointer-events-none absolute -inset-2 rounded-full blur-lg opacity-55"
                        style={{ backgroundColor: box.glowColor }}
                      />
                      <RealisticLootBoxModel
                        tier={box.tier}
                        className="relative w-[78px] h-[78px]"
                      />
                    </div>

                    {infoOpen && (
                      <div className="mb-2 rounded-xl bg-slate-950/95 border border-amber-300/35 px-2 py-1.5 text-[10px] text-slate-200 font-medium leading-tight">
                        {box.oddsSummary}
                      </div>
                    )}

                    <div className="flex items-center gap-1 mb-2">
                      <GemIcon className="w-3.5 h-3.5" />
                      <span className="text-xs font-extrabold text-amber-200 tabular-nums">
                        {box.cost.toLocaleString()}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleOpenBox(box.tier)}
                      className="btn-gold-glow w-full py-2 rounded-xl text-sm"
                    >
                      OPEN
                    </button>
                  </div>
                );
              })}

              {mythicBox && (
                <div
                  className={`col-span-2 relative rounded-2xl bg-gradient-to-r from-[#1A0D2E] via-[#271033] to-[#1A0D2E] border ${mythicBox.ringClass} p-3.5 flex items-center gap-3 shadow-[0_8px_28px_rgba(244,63,94,0.2)]`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      sfx.softTap();
                      setOpenInfoTier(openInfoTier === 'mythic' ? null : 'mythic');
                    }}
                    aria-label="Mythic Relic drop rates"
                    className="absolute top-2.5 right-2.5 w-5 h-5 rounded-full bg-slate-900/90 border border-white/25 text-[10px] font-black text-amber-200 flex items-center justify-center hover:border-amber-300"
                  >
                    i
                  </button>

                  <div className="relative shrink-0">
                    <div
                      className="pointer-events-none absolute -inset-3 rounded-full blur-xl opacity-75"
                      style={{ backgroundColor: mythicBox.glowColor }}
                    />
                    <RealisticLootBoxModel
                      tier="mythic"
                      className="relative w-20 h-20"
                    />
                  </div>

                  <div className="flex-1 min-w-0 text-left">
                    <span
                      className={`inline-block px-2 py-0.5 rounded-full text-[9px] font-black tracking-wider uppercase ${mythicBox.badgeClass}`}
                    >
                      FEATURED {mythicBox.rarity}
                    </span>
                    <h3 className="font-display font-black text-xl tracking-wide text-embossed-gold leading-tight mt-0.5">
                      {mythicBox.title}
                    </h3>
                    <p className="text-[11px] font-semibold text-rose-100/90 leading-snug">
                      650–1,250 Gems + Big/Mega Shard Pack or 8% Direct Mythic Hero/Pet!
                    </p>

                    {openInfoTier === 'mythic' && (
                      <p className="mt-1 text-[10px] font-medium text-amber-200 bg-slate-950/80 rounded-lg px-2 py-1 border border-rose-400/35">
                        {mythicBox.oddsSummary}
                      </p>
                    )}

                    <div className="mt-2.5 flex items-center gap-2">
                      <div className="hud-panel px-2.5 py-1 rounded-xl flex items-center gap-1 border border-amber-300/35">
                        <GemIcon className="w-3.5 h-3.5" />
                        <span className="text-xs font-extrabold text-amber-200 tabular-nums">
                          {mythicBox.cost.toLocaleString()}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleOpenBox('mythic')}
                        className="btn-gold-glow flex-1 py-2 rounded-xl text-sm tracking-wider"
                      >
                        OPEN RELIC
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        {activeCategory === 'heroes' && (
          <section className="shrink-0 grid grid-cols-2 gap-2.5">
            {HERO_CATALOG.map((hero) => {
              const owned = progress.unlockedHeroes.includes(hero.id);
              const permOwned = (progress.permanentHeroes ?? ['kaze']).includes(hero.id);
              const equipped = progress.equippedHero === hero.id;
              return (
                <button
                  key={hero.id}
                  type="button"
                  onClick={() => {
                    sfx.click();
                    setPreviewHero(hero);
                  }}
                  className={`rounded-2xl p-2.5 border flex flex-col items-center text-center transition ${
                    equipped
                      ? 'bg-amber-500/15 border-amber-300/80 shadow-[0_6px_16px_rgba(0,0,0,0.45)]'
                      : 'bg-slate-900/80 border-slate-700/80 hover:border-amber-300/65'
                  }`}
                >
                  <div className="relative w-full h-28 flex items-end justify-center mb-1.5 bg-gradient-to-b from-slate-800/40 to-slate-950/75 rounded-xl overflow-hidden border border-white/10">
                    <img
                      src={hero.previewImage}
                      alt={hero.name}
                      className="h-24 w-auto object-contain drop-shadow-lg"
                    />
                    <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-slate-950/80 text-[8px] font-black tracking-wider text-amber-200 uppercase">
                      {hero.rarity}
                    </span>
                  </div>
                  <span className="font-display font-extrabold text-sm tracking-wide text-white">
                    {hero.name.toUpperCase()}
                  </span>
                  <span className="text-[10px] text-slate-400 line-clamp-1 mb-1.5">
                    {hero.subtitle}
                  </span>
                  {equipped ? (
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/25 border border-emerald-400/50 text-[10px] font-extrabold text-emerald-300">
                      EQUIPPED
                    </span>
                  ) : owned ? (
                    <span className="px-2.5 py-0.5 rounded-full bg-slate-800 border border-slate-600 text-[10px] font-bold text-amber-200">
                      {permOwned ? 'OWNED • 360° VIEW' : 'PASS ACTIVE'}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/50 text-[11px] font-extrabold text-amber-200">
                      <GemIcon className="w-3 h-3" />
                      {hero.price.toLocaleString()}
                    </span>
                  )}
                </button>
              );
            })}
          </section>
        )}

        {activeCategory === 'pets' && (
          <section className="shrink-0 grid grid-cols-2 gap-2.5">
            {PET_CATALOG.map((pet) => {
              const owned = progress.unlockedPets.includes(pet.id);
              const permOwned = (progress.permanentPets ?? ['rabbit']).includes(pet.id);
              const equipped = progress.equippedPet === pet.id;
              return (
                <button
                  key={pet.id}
                  type="button"
                  onClick={() => {
                    sfx.click();
                    setPreviewPet(pet);
                  }}
                  className={`rounded-2xl p-2.5 border flex flex-col items-center text-center transition ${
                    equipped
                      ? 'bg-amber-500/15 border-amber-300/80 shadow-[0_6px_16px_rgba(0,0,0,0.45)]'
                      : 'bg-slate-900/80 border-slate-700/80 hover:border-amber-300/65'
                  }`}
                >
                  <div className="relative w-full h-28 flex flex-col items-center justify-end pb-2 mb-1.5 bg-gradient-to-b from-slate-800/35 to-slate-950/75 rounded-xl overflow-hidden border border-white/10">
                    <img
                      src={pet.image}
                      alt={pet.name}
                      className="relative z-10 h-20 w-auto object-contain drop-shadow-xl"
                    />
                    <div className="w-24 h-3 -mt-1.5 rounded-md bg-gradient-to-b from-amber-200/75 to-amber-900/90 border border-amber-100/40 shadow-md" />
                    <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-slate-950/80 text-[8px] font-black tracking-wider text-emerald-300 uppercase">
                      {pet.rarity}
                    </span>
                  </div>
                  <span className="font-display font-extrabold text-sm tracking-wide text-white">
                    {pet.name.toUpperCase()}
                  </span>
                  <span className="text-[10px] text-slate-400 line-clamp-1 mb-1.5">
                    {pet.subtitle}
                  </span>
                  {equipped ? (
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/25 border border-emerald-400/50 text-[10px] font-extrabold text-emerald-300">
                      EQUIPPED
                    </span>
                  ) : owned ? (
                    <span className="px-2.5 py-0.5 rounded-full bg-slate-800 border border-slate-600 text-[10px] font-bold text-amber-200">
                      {permOwned ? 'OWNED • PREVIEW' : 'PASS ACTIVE'}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/50 text-[11px] font-extrabold text-amber-200">
                      <GemIcon className="w-3 h-3" />
                      {pet.price.toLocaleString()}
                    </span>
                  )}
                </button>
              );
            })}
          </section>
        )}

        {activeCategory === 'gems' && (
          <section className="shrink-0">
            <GemStoreGrid />
          </section>
        )}

        {activeCategory === 'themes' && (
          <section className="shrink-0 space-y-2.5">
            {THEME_CATALOG.map((theme) => {
              const active = progress.activeTheme === theme.id;
              const owned = progress.unlockedThemes.includes(theme.id) || theme.price === 0;
              const permOwned = (progress.permanentThemes ?? ['sunlit-courtyard']).includes(theme.id) || theme.price === 0;
              const imgSrc = THEME_PREVIEW_IMG[theme.id];
              return (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => (owned ? setActiveTheme(theme.id) : purchaseTheme(theme.id))}
                  className={`w-full text-left rounded-2xl p-2.5 border transition flex items-center gap-3 ${
                    active
                      ? 'bg-amber-500/15 border-amber-300/80 shadow-[0_6px_16px_rgba(0,0,0,0.45)]'
                      : 'bg-slate-900/80 border-slate-700/80 hover:border-amber-300/60'
                  }`}
                >
                  <div
                    className="w-12 h-12 rounded-xl shrink-0 border border-white/25 shadow-inner overflow-hidden relative"
                    style={{ background: theme.previewSwatch }}
                  >
                    {imgSrc ? (
                      <img src={imgSrc} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <div
                        className="w-full h-full bg-[#0E1014] border border-[#C6FF00]/70"
                        style={{
                          backgroundImage:
                            'linear-gradient(to right, rgba(198,255,0,0.2) 1px, transparent 1px), linear-gradient(to bottom, rgba(198,255,0,0.2) 1px, transparent 1px)',
                          backgroundSize: '8px 8px',
                        }}
                      />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-display font-extrabold text-base tracking-wide text-white">
                        {theme.name.toUpperCase()}
                      </span>
                      {active && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/25 border border-emerald-400/50 text-[9px] font-extrabold text-emerald-300">
                          ACTIVE
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-300 truncate">{theme.subtitle}</p>
                  </div>
                  <div className="shrink-0">
                    {active ? (
                      <CheckCircleIcon className="w-6 h-6" />
                    ) : owned ? (
                      <span className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-600 text-[11px] font-bold text-amber-300">
                        {permOwned ? 'SWITCH' : 'PASS ACTIVE'}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/55 text-[11px] font-extrabold text-amber-200">
                        <GemIcon className="w-3 h-3" />
                        {theme.price.toLocaleString()}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </section>
        )}
      </div>

      {/* Backward-compat hidden icon reference */}
      <span className="hidden" aria-hidden="true">
        <ChestIcon tier="gold" />
      </span>

      {/* 360° HAND-ROTATE HERO PREVIEW MODAL (Portaled z-[90] above BottomNav) */}
      {previewHero && (() => {
        const heroModal = (
          <div className="fixed inset-0 z-[90] max-w-[430px] mx-auto flex items-center justify-center bg-black/80 backdrop-blur-md p-4 pb-[max(24px,env(safe-area-inset-bottom))]">
            <div className="hud-panel w-full max-w-[345px] max-h-[82dvh] overflow-y-auto ninja-scroll rounded-3xl p-4 text-center space-y-2.5 animate-pop-in">
              <div className="flex items-center justify-between">
                <span className="px-2.5 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/60 text-[10px] font-black tracking-wider text-amber-200 uppercase">
                  {previewHero.rarity} HERO
                </span>
                <button
                  type="button"
                  onClick={() => setPreviewHero(null)}
                  className="w-7 h-7 rounded-full bg-slate-800 border border-slate-600 text-xs font-black text-white"
                >
                  X
                </button>
              </div>
              <h3 className="font-display font-black text-2xl text-embossed-gold leading-none">
                {previewHero.name.toUpperCase()}
              </h3>
              <p className="text-xs text-slate-300">{previewHero.subtitle}</p>
              <div className="relative flex flex-col items-center justify-end h-[250px] pt-2">
                <HeroTurntable360
                  heroId={previewHero.id}
                  ringColor={previewHero.accent}
                  className="w-[156px] relative z-10"
                />
                <img
                  src="/art/pedestal-3d.png"
                  alt=""
                  className="w-52 -mt-6 pointer-events-none select-none"
                />
              </div>
              <p className="text-[10px] font-bold tracking-widest text-amber-200 uppercase">
                DRAG CHARACTER LEFT OR RIGHT TO INSPECT 360&deg;
              </p>
              <button
                type="button"
                onClick={() => handleConfirmHero(previewHero.id)}
                className="btn-gold-glow w-full py-2.5 rounded-2xl text-lg"
              >
                {progress.equippedHero === previewHero.id
                  ? 'CURRENTLY EQUIPPED'
                  : progress.unlockedHeroes.includes(previewHero.id)
                  ? 'EQUIP ON PEDESTAL'
                  : `UNLOCK FOR ${previewHero.price.toLocaleString()} GEMS`}
              </button>
            </div>
          </div>
        );
        return typeof document !== 'undefined' ? createPortal(heroModal, document.body) : heroModal;
      })()}

      {/* FULL-BODY PET PREVIEW MODAL (Portaled z-[90] above BottomNav) */}
      {previewPet && (() => {
        const petModal = (
          <div className="fixed inset-0 z-[90] max-w-[430px] mx-auto flex items-center justify-center bg-black/80 backdrop-blur-md p-4 pb-[max(24px,env(safe-area-inset-bottom))]">
            <div className="hud-panel w-full max-w-[345px] max-h-[82dvh] overflow-y-auto ninja-scroll rounded-3xl p-4 text-center space-y-2.5 animate-pop-in">
              <div className="flex items-center justify-between">
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-400/20 border border-emerald-300/60 text-[10px] font-black tracking-wider text-emerald-200 uppercase">
                  {previewPet.rarity} COMPANION
                </span>
                <button
                  type="button"
                  onClick={() => setPreviewPet(null)}
                  className="w-7 h-7 rounded-full bg-slate-800 border border-slate-600 text-xs font-black text-white"
                >
                  X
                </button>
              </div>
              <h3 className="font-display font-black text-2xl text-embossed-gold leading-none">
                {previewPet.name.toUpperCase()}
              </h3>
              <p className="text-xs text-slate-300">{previewPet.subtitle}</p>
              <div className="relative flex flex-col items-center justify-end h-[220px] pt-4">
                <div className="relative z-10">
                  <LiveNaturalPet
                    petId={previewPet.id}
                    ringColor={previewPet.accent}
                    className="w-[126px]"
                  />
                </div>
                <img
                  src="/art/pedestal-3d.png"
                  alt=""
                  className="w-52 -mt-6 pointer-events-none select-none"
                />
              </div>
              <p className="text-[10px] font-bold tracking-widest text-emerald-300 uppercase">
                TAP COMPANION TO SEE NATURAL JUMP
              </p>
              <button
                type="button"
                onClick={() => handleConfirmPet(previewPet.id)}
                className="btn-gold-glow w-full py-2.5 rounded-2xl text-lg"
              >
                {progress.equippedPet === previewPet.id
                  ? 'CURRENTLY EQUIPPED'
                  : progress.unlockedPets.includes(previewPet.id)
                  ? 'EQUIP ON PEDESTAL'
                  : `UNLOCK FOR ${previewPet.price.toLocaleString()} GEMS`}
              </button>
            </div>
          </div>
        );
        return typeof document !== 'undefined' ? createPortal(petModal, document.body) : petModal;
      })()}

      {/* BOX DROP-RATE INFO POPOVER SHEET (Portaled z-[90] above BottomNav) */}
      {infoBoxMeta && (() => {
        const infoSheet = (
          <div className="fixed inset-0 z-[90] max-w-[430px] mx-auto flex flex-col justify-end overflow-hidden">
            <div
              onClick={() => {
                sfx.softTap();
                setOpenInfoTier(null);
              }}
              className="absolute inset-0 bg-slate-950/75 backdrop-blur-sm"
            />
            <div className="relative z-10 w-full max-h-[82dvh] overflow-y-auto ninja-scroll hud-panel rounded-t-3xl border-t border-amber-300/50 p-5 pt-3 pb-[max(24px,env(safe-area-inset-bottom))] text-center space-y-3 animate-pop-in">
              <div className="w-10 h-1 rounded-full bg-slate-500/70 mx-auto" />
              <div className="flex items-center justify-between">
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${infoBoxMeta.badgeClass}`}>
                  {infoBoxMeta.rarity} VAULT ODDS
                </span>
                <button
                  type="button"
                  onClick={() => setOpenInfoTier(null)}
                  className="w-7 h-7 rounded-full bg-slate-800 border border-slate-600 text-xs font-black text-white"
                >
                  X
                </button>
              </div>
              <div className="flex justify-center">
                <RealisticLootBoxModel tier={infoBoxMeta.tier} className="w-20 h-20" />
              </div>
              <h3 className="font-display font-black text-2xl text-embossed-gold leading-none">
                {infoBoxMeta.title}
              </h3>
              <p className="text-xs font-semibold text-amber-100/95 bg-slate-900/90 border border-amber-300/35 rounded-2xl p-3 leading-relaxed">
                {infoBoxMeta.oddsSummary}
              </p>
              <button
                type="button"
                onClick={() => setOpenInfoTier(null)}
                className="btn-gold-glow w-full py-2.5 rounded-2xl text-base"
              >
                GOT IT
              </button>
            </div>
          </div>
        );
        return typeof document !== 'undefined' ? createPortal(infoSheet, document.body) : infoSheet;
      })()}

      {/* FRAMELESS SPATIAL UNBOXING */}
      {openingBox && (
        <FramelessUnboxingStage
          tier={openingBox.tier}
          result={openingBox.result}
          progress={progress}
          onClose={() => setOpeningBox(null)}
        />
      )}
    </div>
  );
};
