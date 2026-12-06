import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AvatarId,
  BoxRewardResult,
  BoxTier,
  HeroId,
  PetId,
  PlayerProgress,
  ThemeId,
} from '../types/game';
import { AVATAR_CATALOG, AvatarSvg } from '../assets/svg/AnimalAvatars';
import { HERO_CATALOG, HeroMeta, PET_CATALOG, PetMeta } from '../data/catalog';
import { ProgressUpdater, useGameContext } from '../context/GameContext';
import { HeroTurntable360, LiveNaturalPet } from './HeroPedestalStage';
import { RealisticLootBoxModel } from './RoyalBoxArt';
import { BoxOpeningModal } from './BoxOpeningModal';
import { GemStoreGrid } from './GemStoreGrid';
import { THEME_CATALOG } from '../theme/ThemeProvider';
import { CheckCircleIcon, GearIcon, GemIcon, PadlockIcon, SoundIcon } from '../assets/svg/Icons';
import { BOX_COSTS, rollSurpriseBox } from '../engine/rewardsEngine';
import { AuthAccountStatus, backend } from '../services/backend';
import { ShopModalTab } from '../screens/HomeHub';
import { RollingCounter } from './RollingCounter';
import { sfx } from '../utils/sfx';

const THEME_PREVIEW_IMG: Record<ThemeId, string | null> = {
  'sunlit-courtyard': '/art/courtyard-bg.jpg',
  'emerald-jungle': '/art/theme-emerald-jungle.jpg',
  'twilight-lanterns': '/art/theme-twilight-lanterns.jpg',
  'obsidian-stealth': null,
};

const AVATAR_SHOP_PRICES: Record<AvatarId, number> = {
  rabbit: 0,
  cat: 0,
  fox: 150,
  owl: 180,
  bear: 280,
  parrot: 420,
};

export const ShopSettingsModal: React.FC<{
  initialTab?: ShopModalTab;
  progress: PlayerProgress;
  onClose: () => void;
  onUpdateProgress?: (updater: ProgressUpdater) => void;
  onToggleSound: () => void;
  onOpenSurpriseBox: (cost: number, result: BoxRewardResult, txId?: string) => void;
  onNotify: (msg: string) => void;
  onSignOut?: () => void;
}> = ({
  initialTab = 'heroes',
  progress,
  onClose,
  onToggleSound,
  onOpenSurpriseBox,
  onNotify,
  onSignOut,
}) => {
    const [tab, setTab] = useState<ShopModalTab>(initialTab);
    useEffect(() => {
      setTab(initialTab);
    }, [initialTab]);
    const [nameInput, setNameInput] = useState(progress.playerName);
    const [previewHero, setPreviewHero] = useState<HeroMeta | null>(null);
    const [previewPet, setPreviewPet] = useState<PetMeta | null>(null);
    const [authStatus, setAuthStatus] = useState<AuthAccountStatus>(() => backend.getAuthStatus());
    const [authBusy, setAuthBusy] = useState(false);

    useEffect(() => {
      return backend.subscribeAuthStatus((st) => setAuthStatus(st));
    }, []);

    const handleGoogleSignIn = async () => {
      if (authBusy) return;
      setAuthBusy(true);
      sfx.click();
      const res = await backend.linkOrSignInWithGoogle();
      setAuthBusy(false);
      if (res.ok && res.progress) {
        updateProgress(res.progress);
      }
      onNotify(res.message);
    };

    const handleSignOutClick = async () => {
      if (authBusy) return;
      setAuthBusy(true);
      sfx.click();
      if (onSignOut) {
        onClose();
        onSignOut();
      } else {
        await backend.signOutUser();
        onClose();
      }
      setAuthBusy(false);
    };
    const [openingBox, setOpeningBox] = useState<{
      tier: BoxTier;
      result: BoxRewardResult;
    } | null>(null);

    const {
      spendGems,
      updateProgress,
      purchaseHero,
      equipHero,
      purchasePet,
      equipPet,
      setActiveTheme,
      purchaseTheme,
    } = useGameContext();

    const selectOrBuyAvatar = (avatarId: AvatarId) => {
      const owned = progress.unlockedAvatars.includes(avatarId);
      if (owned) {
        sfx.click();
        updateProgress((prev) => ({ ...prev, avatarId }));
        onNotify(`Equipped ${AVATAR_CATALOG.find((a) => a.id === avatarId)?.name}`);
        return;
      }
      const cost = AVATAR_SHOP_PRICES[avatarId];
      if (!spendGems(cost, `Need ${cost} Gems or open a Surprise Box!`)) {
        return;
      }
      sfx.chestOpen();
      updateProgress((prev) => ({
        ...prev,
        unlockedAvatars: prev.unlockedAvatars.includes(avatarId)
          ? prev.unlockedAvatars
          : [...prev.unlockedAvatars, avatarId],
        avatarId,
      }));
      onNotify(`Unlocked & equipped ${AVATAR_CATALOG.find((a) => a.id === avatarId)?.name}!`);
    };

    const handleOpenBoxFromShop = (tier: BoxTier) => {
      const cost = BOX_COSTS[tier];
      const actionKey = `shop_box_${tier}_${Date.now()}`;
      if (!spendGems(cost, `Need ${cost} Gems for ${tier.toUpperCase()} Box`, `debit_${actionKey}`)) {
        return;
      }
      const result = rollSurpriseBox(
        tier,
        progress.unlockedAvatars,
        progress.unlockedThemes,
        progress.unlockedHeroes,
        progress.unlockedPets
      );
      setOpeningBox({ tier, result });
      onOpenSurpriseBox(0, result, `credit_${actionKey}`);
    };

    const saveName = () => {
      const trimmed = nameInput.trim().slice(0, 14);
      if (!trimmed) return;
      sfx.reward();
      updateProgress((prev) => ({ ...prev, playerName: trimmed }));
      onNotify('Ninja profile name updated');
    };

    const handleConfirmHero = (heroId: HeroId) => {
      const owned = progress.unlockedHeroes.includes(heroId);
      if (owned) {
        equipHero(heroId);
        setPreviewHero(null);
      } else {
        const res = purchaseHero(heroId);
        if (res.ok) setPreviewHero(null);
      }
    };

    const handleConfirmPet = (petId: PetId) => {
      const owned = progress.unlockedPets.includes(petId);
      if (owned) {
        equipPet(petId);
        setPreviewPet(null);
      } else {
        const res = purchasePet(petId);
        if (res.ok) setPreviewPet(null);
      }
    };

    const modalNode = (
      <div className="fixed inset-0 z-[90] max-w-[430px] w-full mx-auto flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 pb-[max(24px,env(safe-area-inset-bottom))]">
        <div className="hud-panel w-full max-w-[402px] max-h-[84dvh] rounded-3xl flex flex-col overflow-hidden animate-pop-in">
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-amber-300/20 bg-slate-900/65">
            <div>
              <h2 className="font-display font-black text-xl tracking-wide text-embossed-gold">
                NINJA ARMORY &amp; SHOP
              </h2>
              <p className="text-[11px] text-slate-300">
                3D Heroes, Full-Body Pets, Boxes &amp; Themes
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="flex items-center gap-1 rounded-full bg-slate-950/75 border border-emerald-400/35 px-2.5 py-1">
                <GemIcon className="w-4 h-4" />
                <RollingCounter value={progress.gems} className="text-xs font-extrabold" />
              </div>
              <button
                type="button"
                onClick={() => {
                  sfx.softTap();
                  setTab('settings');
                }}
                aria-label="Settings"
                className={`w-8 h-8 rounded-full border flex items-center justify-center ${tab === 'settings'
                  ? 'bg-amber-500/25 border-amber-300'
                  : 'bg-slate-800 border-slate-600'
                  }`}
              >
                <GearIcon className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  sfx.click();
                  onClose();
                }}
                className="w-8 h-8 rounded-full bg-slate-800 border border-slate-600 text-slate-200 font-black text-sm hover:border-amber-300"
              >
                X
              </button>
            </div>
          </div>

          {/* Category Tabs: Gem Store | Heroes | Pets | Boxes | Themes */}
          <div className="grid grid-cols-5 gap-1 p-2 bg-slate-950/45">
            {(
              [
                { id: 'gems', label: 'GEMS' },
                { id: 'heroes', label: 'HEROES' },
                { id: 'pets', label: 'PETS' },
                { id: 'boxes', label: 'BOXES' },
                { id: 'themes', label: 'THEMES' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  sfx.softTap();
                  setTab(t.id);
                }}
                className={`py-1.5 rounded-xl font-display font-extrabold text-[11px] tracking-wider transition ${tab === t.id
                  ? 'btn-gold-glow !py-1.5 text-[11px]'
                  : 'bg-slate-800/80 text-slate-300 border border-slate-700 hover:border-amber-400/50'
                  }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto ninja-scroll p-3 space-y-2.5">
            {/* GEM STORE (₹ INR COMING SOON) */}
            {tab === 'gems' && (
              <GemStoreGrid onSelectPack={(msg) => onNotify(msg)} />
            )}

            {/* 6 REALISTIC 3D HEROES (No circular cropping) */}
            {tab === 'heroes' && (
              <div className="grid grid-cols-2 gap-2.5">
                {HERO_CATALOG.map((hero) => {
                  const owned = progress.unlockedHeroes.includes(hero.id);
                  const equipped = progress.equippedHero === hero.id;
                  return (
                    <button
                      key={hero.id}
                      type="button"
                      onClick={() => {
                        sfx.click();
                        setPreviewHero(hero);
                      }}
                      className={`rounded-2xl p-2.5 border flex flex-col items-center text-center transition stealth-hover ${equipped
                        ? 'bg-amber-500/15 border-amber-300/75 shadow-md'
                        : 'bg-[#0E131E] border-white/12 hover:border-amber-300/55'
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
                          OWNED &bull; 360&deg; VIEW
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
              </div>
            )}

            {/* 6 FULL-BODY LIFELIKE 3D PETS ON MINIATURE STONE PLINTHS (Zero circular badges!) */}
            {tab === 'pets' && (
              <div className="grid grid-cols-2 gap-2.5">
                {PET_CATALOG.map((pet) => {
                  const owned = progress.unlockedPets.includes(pet.id);
                  const equipped = progress.equippedPet === pet.id;
                  return (
                    <button
                      key={pet.id}
                      type="button"
                      onClick={() => {
                        sfx.click();
                        setPreviewPet(pet);
                      }}
                      className={`rounded-2xl p-2.5 border flex flex-col items-center text-center transition stealth-hover ${equipped
                        ? 'bg-amber-500/15 border-amber-300/75 shadow-md'
                        : 'bg-[#0E131E] border-white/12 hover:border-amber-300/55'
                        }`}
                    >
                      <div className="relative w-full h-28 flex flex-col items-center justify-end pb-2 mb-1.5 bg-gradient-to-b from-slate-800/35 to-slate-950/75 rounded-xl overflow-hidden border border-white/10">
                        <img
                          src={pet.image}
                          alt={pet.name}
                          className="relative z-10 h-20 w-auto object-contain drop-shadow-xl"
                        />
                        {/* Miniature stone plinth under pet */}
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
                          OWNED &bull; PREVIEW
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
              </div>
            )}

            {/* SURPRISE BOXES TAB IN SHOP */}
            {tab === 'boxes' && (
              <div className="space-y-2.5">
                <p className="text-xs text-slate-300 text-center">
                  Unlock Heroes, Pets, Portrait Avatars &amp; Bonus Gems from 3D Treasure Boxes!
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { tier: 'paper' as const, title: 'PAPER BOX', ring: 'border-slate-500/60' },
                      { tier: 'jade' as const, title: 'JADE BOX', ring: 'border-emerald-400/60' },
                      { tier: 'royal' as const, title: 'ROYAL BOX', ring: 'border-purple-400/65' },
                    ]
                  ).map((box) => {
                    const cost = BOX_COSTS[box.tier];
                    return (
                      <div
                        key={box.tier}
                        className={`rounded-2xl bg-[#0F172A] border ${box.ring} p-2 flex flex-col items-center text-center shadow-lg`}
                      >
                        <span className="font-display font-black text-xs tracking-wider text-slate-100">
                          {box.title}
                        </span>
                        <div className="my-1.5">
                          <RealisticLootBoxModel tier={box.tier} className="w-[74px] h-[74px]" />
                        </div>
                        <div className="flex items-center gap-1 mb-1.5">
                          <GemIcon className="w-3.5 h-3.5" />
                          <span className="text-xs font-extrabold text-amber-200 tabular-nums">
                            {cost.toLocaleString()}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleOpenBoxFromShop(box.tier)}
                          className="btn-gold-glow w-full py-1.5 rounded-xl text-sm"
                        >
                          OPEN
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 4 INSTANT-SWITCH / PRESTIGE UNLOCK SCENIC BACKDROP THEMES */}
            {tab === 'themes' &&
              THEME_CATALOG.map((theme) => {
                const active = progress.activeTheme === theme.id;
                const owned = progress.unlockedThemes.includes(theme.id) || theme.price === 0;
                const imgSrc = THEME_PREVIEW_IMG[theme.id];
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => {
                      if (owned) {
                        setActiveTheme(theme.id);
                        onNotify(`Switched atmosphere to ${theme.name}`);
                      } else {
                        purchaseTheme(theme.id);
                      }
                    }}
                    className={`w-full text-left rounded-2xl p-2.5 border transition flex items-center gap-3 stealth-hover ${active
                      ? 'bg-amber-500/15 border-amber-300/75 shadow-md'
                      : 'bg-[#0E131E] border-white/12 hover:border-amber-300/55'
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
                          SWITCH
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

            {/* SETTINGS & PROFILE PORTRAIT */}
            {tab === 'settings' && (
              <div className="space-y-3">
                <div className="rounded-2xl bg-slate-900/75 border border-slate-700/80 p-3">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-amber-300 mb-1.5">
                    Ninja Display Name
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      maxLength={14}
                      className="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm font-bold text-white focus:border-amber-400 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={saveName}
                      className="btn-gold-glow px-4 py-2 rounded-xl text-sm"
                    >
                      SAVE
                    </button>
                  </div>
                </div>

                {/* Compact Portrait Selector */}
                <div className="rounded-2xl bg-slate-900/75 border border-slate-700/80 p-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300 mb-2">
                    Profile &amp; Leaderboard Portrait
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {AVATAR_CATALOG.map((av) => {
                      const owned = progress.unlockedAvatars.includes(av.id);
                      const equipped = progress.avatarId === av.id;
                      const price = AVATAR_SHOP_PRICES[av.id];
                      return (
                        <button
                          key={av.id}
                          type="button"
                          onClick={() => selectOrBuyAvatar(av.id)}
                          className={`rounded-xl p-1.5 border flex flex-col items-center text-center transition ${equipped
                            ? 'bg-amber-500/20 border-amber-300'
                            : 'bg-slate-950/60 border-slate-700'
                            }`}
                        >
                          <div className="relative w-12 h-12 rounded-full border-2 border-amber-300/70 overflow-hidden mb-1">
                            <AvatarSvg avatarId={av.id} />
                            {!owned && (
                              <div className="absolute inset-0 bg-slate-950/60 flex items-center justify-center">
                                <PadlockIcon className="w-4 h-4" />
                              </div>
                            )}
                          </div>
                          <span className="text-[10px] font-bold text-white truncate w-full">
                            {av.name.split(' ')[0]}
                          </span>
                          <span className="text-[9px] font-extrabold text-amber-300">
                            {equipped ? 'ACTIVE' : owned ? 'SELECT' : `${price} G`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-2xl bg-slate-900/75 border border-slate-700/80 p-3 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <SoundIcon className="w-5 h-5" muted={progress.soundMuted} />
                    <div>
                      <p className="text-sm font-bold text-white">Arcade Sound Effects</p>
                      <p className="text-[11px] text-slate-400">Synthesized tactile WebAudio SFX</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onToggleSound}
                    className={`px-3.5 py-1.5 rounded-xl font-display font-extrabold text-sm tracking-wider ${progress.soundMuted
                      ? 'bg-slate-800 border border-slate-600 text-slate-300'
                      : 'btn-emerald-glow !py-1.5'
                      }`}
                  >
                    {progress.soundMuted ? 'MUTED' : 'ON'}
                  </button>
                </div>

                <div className="rounded-2xl bg-slate-900/75 border border-slate-700/80 p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-amber-300 uppercase tracking-wider">
                        Account &amp; Cloud Sync
                      </p>
                      <p className="text-[11px] text-slate-300 leading-snug mt-0.5">
                        {authStatus.email || progress.email
                          ? `Signed in as ${progress.playerName} (${authStatus.email || progress.email})`
                          : `Signed in as ${progress.playerName}`}
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-2">
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={handleSignOutClick}
                      className="w-full py-2.5 rounded-xl bg-rose-950/55 border border-rose-400/50 text-xs font-display font-black tracking-widest text-rose-200 hover:border-rose-300"
                    >
                      {authBusy ? 'SIGNING OUT...' : 'SIGN OUT'}
                    </button>
                    {!authStatus.email && !progress.email && (
                      <button
                        type="button"
                        disabled={authBusy}
                        onClick={handleGoogleSignIn}
                        className="btn-gold-glow w-full py-2 rounded-xl text-xs tracking-wider"
                      >
                        {authBusy ? 'CONNECTING GOOGLE...' : 'LINK GOOGLE ACCOUNT'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 360° HAND-ROTATE HERO PREVIEW MODAL */}
        {previewHero && (
          <div className="absolute inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
            <div className="hud-panel w-full max-w-[345px] rounded-3xl p-4 text-center space-y-2.5 animate-pop-in">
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
        )}

        {/* FULL-BODY LIFELIKE PET JUMP PREVIEW MODAL */}
        {previewPet && (
          <div className="absolute inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
            <div className="hud-panel w-full max-w-[345px] rounded-3xl p-4 text-center space-y-2.5 animate-pop-in">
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
        )}

        {/* FRAMELESS SPATIAL UNBOXING WHEN OPENED FROM SHOP */}
        {openingBox && (
          <BoxOpeningModal
            tier={openingBox.tier}
            result={openingBox.result}
            progress={progress}
            onClose={() => setOpeningBox(null)}
          />
        )}
      </div>
    );

    return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
  };
