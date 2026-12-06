import React, { useEffect, useState } from 'react';
import { GameId } from '../types/game';
import { NinjaPlayLogo } from '../assets/svg/BrandAndIcons';
import { CrownIcon, GemIcon, PadlockIcon, StarIcon, TrophyIcon } from '../assets/svg/Icons';
import { InstallAppModal, InstallPlatformTab, PlatformIconSvg } from '../components/InstallAppModal';
import { AmbientAtmosphere } from '../components/ParticleBurst';
import { GAMES_CATALOG, UPCOMING_WORLDS } from '../games/registry';
import { HERO_CATALOG, PET_CATALOG } from '../data/catalog';
import { usePwaInstall } from '../hooks/usePwaInstall';
import { sfx } from '../utils/sfx';

const LIVE_CARD_ART: Record<GameId, string> = {
  monsoonlane: '/art/card-monsoon.jpg',
  bingo25: '/art/card-bingo.jpg',
  marblerush: '/art/card-marble.jpg',
  stackstorm: '/art/card-stack.jpg',
  glowtrails: '/art/card-glow.jpg',
};

const QUICK_DOCK_ORDER: GameId[] = [
  'monsoonlane',
  'stackstorm',
  'marblerush',
  'glowtrails',
  'bingo25',
];

export const LandingPage: React.FC<{
  onPlayWeb: (preselectGameId?: GameId) => void;
  isSignedIn?: boolean;
}> = ({ onPlayWeb, isSignedIn = false }) => {
  const { os, canPrompt, installLabel, promptInstall } = usePwaInstall();
  const [installModalTab, setInstallModalTab] = useState<InstallPlatformTab | 'auto' | null>(null);
  const [apkAvailable, setApkAvailable] = useState<boolean>(false);

  useEffect(() => {
    let cancelled = false;
    fetch('/downloads/NinjaPlay.apk', { method: 'HEAD' })
      .then((res) => {
        if (cancelled) return;
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        setApkAvailable(res.ok && !ct.includes('text/html'));
      })
      .catch(() => {
        if (!cancelled) setApkAvailable(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSmartInstallClick = async (preferredTab?: InstallPlatformTab) => {
    sfx.click();
    if (!preferredTab && canPrompt && (os === 'android' || os === 'windows' || os === 'linux' || os === 'macos')) {
      const outcome = await promptInstall();
      if (outcome === 'accepted') return;
    }
    setInstallModalTab(preferredTab ?? 'auto');
  };

  const detectedPlatformTab: InstallPlatformTab =
    os === 'android' || os === 'ios' || os === 'macos' || os === 'windows' ? os : 'windows';

  const scrollToSection = (id: string) => {
    sfx.softTap();
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="relative min-h-[100dvh] w-full overflow-x-hidden overflow-y-visible bg-[#090D16] text-white select-none">
      {/* Sunlit Stone Temple Courtyard Backdrop */}
      <div
        className="pointer-events-none fixed inset-0 z-0 bg-cover bg-center opacity-28"
        style={{ backgroundImage: 'url(/art/splash-courtyard.jpg)' }}
      />
      <div
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background:
            'radial-gradient(circle at 28% 22%, rgba(218,179,108,0.12), rgba(7,11,18,0.90) 56%, #060910 100%)',
        }}
      />
      <AmbientAtmosphere theme="sunlit-courtyard" />

      {/* 1. STICKY OBSIDIAN-GOLD TRANSLUCENT NAVBAR */}
      <header className="sticky top-0 z-40 w-full bg-[#0B0F18]/92 backdrop-blur-xl border-b border-[rgba(218,179,108,0.22)] shadow-[0_8px_24px_rgba(0,0,0,0.45)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          {/* Brand Logo */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex items-center gap-2.5 shrink-0"
          >
            <NinjaPlayLogo className="w-10 h-10 shadow-md" />
            <span className="font-display font-black text-2xl tracking-wider text-embossed-gold">
              NINJAPLAY
            </span>
          </a>

          {/* Center Anchor Links */}
          <nav className="hidden md:flex items-center gap-7 text-xs font-extrabold uppercase tracking-[0.16em] text-slate-300">
            <button
              type="button"
              onClick={() => scrollToSection('games')}
              className="hover:text-amber-300 transition"
            >
              Games
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('trials')}
              className="hover:text-amber-300 transition"
            >
              Trials
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('download')}
              className="hover:text-amber-300 transition"
            >
              Download
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('ranks-showcase')}
              className="hover:text-amber-300 transition"
            >
              Ranks
            </button>
          </nav>

          {/* Right Navbar CTAs */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleSmartInstallClick()}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900/90 border border-amber-300/40 hover:border-amber-300 text-xs font-display font-black tracking-wider text-amber-200 transition"
            >
              <PlatformIconSvg platform={detectedPlatformTab} className="w-3.5 h-3.5" />
              <span>Install App</span>
            </button>
            <button
              type="button"
              onClick={() => {
                sfx.click();
                onPlayWeb();
              }}
              className="btn-gold-glow px-4 sm:px-5 py-2 rounded-xl text-sm tracking-wider"
            >
              {isSignedIn ? 'CONTINUE PLAYING' : 'PLAY WEB'}
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="relative z-10">
        {/* 2. DRAMATIC SPLIT HERO SECTION */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-12 lg:pt-14 lg:pb-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            {/* Left Copy & Dual CTAs */}
            <div className="lg:col-span-6 space-y-5">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#0D1A18] border border-emerald-500/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_6px_16px_rgba(0,0,0,0.45)]">
                <span className="inline-flex rounded-full h-2 w-2 bg-emerald-400" />
                <span className="font-display font-black text-xs tracking-[0.18em] text-emerald-200 uppercase">
                  5 GAMES LIVE &bull; 100% FREE
                </span>
              </div>

              <h1 className="font-display font-black text-5xl sm:text-6xl lg:text-[66px] leading-[0.95] tracking-wide text-embossed-gold">
                PLAY.
                <br />
                COMPETE.
                <br />
                CONQUER.
              </h1>

              <p className="text-sm sm:text-base text-slate-200/95 leading-relaxed max-w-xl">
                Five studio-grade arcade worlds, interactive 3D heroes &amp; pets, and real-time multiplayer—playable instantly anywhere.
              </p>

              {/* Primary Dual CTAs */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <div className="cta-aura-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      sfx.click();
                      onPlayWeb();
                    }}
                    className="btn-gold-glow px-7 py-3.5 rounded-2xl text-base sm:text-lg tracking-wider"
                  >
                    {isSignedIn ? 'CONTINUE PLAYING' : 'PLAY IN BROWSER'}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => handleSmartInstallClick()}
                  className="px-5 py-3.5 rounded-2xl bg-slate-950/88 border-2 border-amber-300/45 hover:border-amber-300 text-sm sm:text-base font-display font-black tracking-wider text-amber-100 shadow-lg flex items-center gap-2 transition active:scale-[0.98]"
                >
                  <PlatformIconSvg platform={detectedPlatformTab} className="w-4 h-4 text-amber-300" />
                  <span>{installLabel}</span>
                </button>
              </div>

              {/* Glassmorphic Multi-Platform Download Strip */}
              <div className="pt-2 space-y-2">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-amber-300/85">
                  Instant Cross-Platform Installs
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-w-xl">
                  {(
                    [
                      { id: 'android', label: 'Android APK' },
                      { id: 'ios', label: 'iOS PWA' },
                      { id: 'macos', label: 'macOS' },
                      { id: 'windows', label: 'Windows' },
                    ] as const
                  ).map((chip) => {
                    const detected = detectedPlatformTab === chip.id;
                    return (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => handleSmartInstallClick(chip.id)}
                        className={`rounded-xl px-3 py-2 border backdrop-blur-md flex items-center justify-center gap-1.5 text-xs font-extrabold transition ${
                          detected
                            ? 'bg-[#171B26] border-amber-300/65 text-amber-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_6px_14px_rgba(0,0,0,0.42)]'
                            : 'bg-[#0E131E] border-white/12 text-slate-200 hover:border-amber-300/45 hover:text-white'
                        }`}
                      >
                        <PlatformIconSvg platform={chip.id} className="w-3.5 h-3.5 shrink-0" />
                        <span>{chip.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right Layered Floating Showcase */}
            <div className="lg:col-span-6 relative">
              <div className="relative mx-auto max-w-[540px] h-[360px] sm:h-[420px]">
                {/* Ambient Studio Vignette Behind Floating Showcase */}
                <div
                  className="pointer-events-none absolute inset-6 rounded-full blur-2xl opacity-55"
                  style={{
                    background:
                      'radial-gradient(circle, rgba(218,179,108,0.18) 0%, transparent 72%)',
                  }}
                />

                {/* Top-Left Tilted Marble Rush Feature Card */}
                <div
                  onClick={() => {
                    sfx.click();
                    onPlayWeb('marblerush');
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') onPlayWeb('marblerush');
                  }}
                  className="cursor-pointer group absolute left-0 top-2 w-[62%] sm:w-[60%] rounded-3xl overflow-hidden border border-[rgba(218,179,108,0.38)] bg-[#0E131E] shadow-[0_18px_40px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] transition duration-300 hover:-translate-y-1 -rotate-2"
                >
                  <div className="relative h-36 sm:h-44 overflow-hidden">
                    <img
                      src="/art/card-marble.jpg"
                      alt="Marble Rush"
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0B0F18] via-transparent to-black/25" />
                    <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-emerald-600 text-white font-display font-black text-[10px] tracking-wider uppercase shadow">
                      LIVE 3D RACE
                    </span>
                    <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between">
                      <span className="font-display font-black text-lg text-embossed-white tracking-wide">
                        MARBLE RUSH
                      </span>
                      <span className="text-[10px] font-black text-amber-300">PLAY &rarr;</span>
                    </div>
                  </div>
                </div>

                {/* Bottom-Right Trials Gauntlet Card */}
                <div
                  onClick={() => {
                    sfx.click();
                    onPlayWeb();
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') onPlayWeb();
                  }}
                  className="cursor-pointer group absolute right-0 bottom-3 w-[64%] sm:w-[60%] rounded-3xl overflow-hidden border border-[rgba(218,179,108,0.34)] bg-[#0E131E] p-3.5 shadow-[0_20px_44px_rgba(0,0,0,0.72),inset_0_1px_0_rgba(255,255,255,0.08)] transition duration-300 hover:-translate-y-1 rotate-1"
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-black tracking-widest uppercase text-amber-300">
                      <CrownIcon className="w-4 h-4" />
                      5-GAME GAUNTLET
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[#1C2230] border border-amber-300/35 text-[9px] font-black text-amber-200">
                      DAILY TRIALS
                    </span>
                  </div>
                  <div className="relative h-24 rounded-2xl overflow-hidden border border-white/10 mb-2">
                    <img
                      src="/art/card-glow.jpg"
                      alt="Daily Trials Arena"
                      className="w-full h-full object-cover opacity-90"
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-[#0B0F18]/90 via-[#0B0F18]/40 to-transparent" />
                    <div className="absolute inset-y-0 left-3 flex flex-col justify-center">
                      <span className="font-display font-black text-base text-white">
                        RIVAL BOUNTIES &amp; FORGE
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300 mt-0.5">
                        <GemIcon className="w-3.5 h-3.5" />
                        Earn Gems &amp; Hero Shards
                      </span>
                    </div>
                  </div>
                </div>

                {/* Floating 3D Hero Kaze + Companion Rabbit + Open Golden Chest (Grounded Soft Shadows) */}
                <div className="pointer-events-none absolute right-2 sm:right-6 top-3 w-36 sm:w-44 h-44 sm:h-52 flex items-end justify-center">
                  <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[62%] h-3 rounded-full bg-black/50 blur-md" />
                  <img
                    src="/assets/heroes/kaze/angle_0.png"
                    alt="Kaze Shinobi 3D Hero"
                    className="relative h-full w-auto object-contain drop-shadow-[0_14px_20px_rgba(0,0,0,0.68)]"
                  />
                </div>

                <div className="pointer-events-none absolute left-3 sm:left-6 bottom-6 flex items-end gap-2.5">
                  <div className="relative flex items-end justify-center">
                    <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-[72%] h-2.5 rounded-full bg-black/50 blur-md" />
                    <img
                      src="/assets/pets/rabbit.png"
                      alt="Monsoon Rabbit Companion"
                      className="relative w-20 sm:w-24 h-20 sm:h-24 object-contain drop-shadow-[0_12px_18px_rgba(0,0,0,0.65)]"
                    />
                  </div>
                  <div className="relative flex items-end justify-center">
                    <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-[76%] h-2.5 rounded-full bg-black/50 blur-md" />
                    <img
                      src="/art/chest-3d.png"
                      alt="Imperial Vault Chest"
                      className="relative w-16 sm:w-20 h-16 sm:h-20 object-contain drop-shadow-[0_12px_18px_rgba(0,0,0,0.65)]"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom 5-Game Quick Preview Strip */}
          <div className="mt-10 rounded-3xl bg-slate-950/82 backdrop-blur-xl border border-amber-300/35 p-3.5 shadow-[0_18px_45px_rgba(0,0,0,0.65)]">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {QUICK_DOCK_ORDER.map((id) => {
                const game = GAMES_CATALOG.find((g) => g.id === id);
                if (!game) return null;
                return (
                  <button
                    key={game.id}
                    type="button"
                    onClick={() => {
                      sfx.click();
                      onPlayWeb(game.id);
                    }}
                    className="group relative h-24 rounded-2xl overflow-hidden border border-amber-300/35 hover:border-amber-200 text-left transition hover:-translate-y-0.5"
                  >
                    <img
                      src={LIVE_CARD_ART[game.id]}
                      alt={game.name}
                      className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition duration-300"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/25 to-slate-950/25" />
                    <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-emerald-500 text-slate-950 font-display font-black text-[9px] tracking-wider uppercase">
                      LIVE
                    </span>
                    <div className="absolute inset-x-2.5 bottom-2">
                      <p className="font-display font-black text-sm text-white uppercase tracking-wide leading-none truncate">
                        {game.name}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* 3. INTERACTIVE 10-WORLD ARCADE SHOWCASE (#games) */}
        <section id="games" className="scroll-mt-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-amber-300/20 pb-4">
            <div>
              <span className="text-[11px] font-black uppercase tracking-[0.22em] text-emerald-300">
                Playable Instantly In Browser Or App
              </span>
              <h2 className="font-display font-black text-3xl sm:text-4xl text-embossed-gold tracking-wide mt-1">
                5 LIVE ARCADE WORLDS
              </h2>
            </div>
            <button
              type="button"
              onClick={() => {
                sfx.click();
                onPlayWeb();
              }}
              className="btn-gold-glow px-5 py-2.5 rounded-xl text-sm tracking-wider self-start sm:self-auto"
            >
              ENTER FULL ARCADE
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {GAMES_CATALOG.map((game) => (
              <div
                key={game.id}
                className="group rounded-3xl overflow-hidden bg-slate-950/88 border border-amber-300/35 hover:border-amber-200 flex flex-col shadow-xl transition hover:-translate-y-1"
              >
                <div className="relative h-40 overflow-hidden">
                  <img
                    src={LIVE_CARD_ART[game.id]}
                    alt={game.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-transparent to-black/25" />
                  <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full bg-emerald-500 text-slate-950 font-display font-black text-[9.5px] tracking-wider uppercase">
                    PLAYABLE
                  </span>
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <h3 className="font-display font-black text-xl text-white uppercase tracking-wide">
                      {game.name}
                    </h3>
                    <p className="text-xs text-slate-300 leading-relaxed mt-1">
                      {game.tagline}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      sfx.click();
                      onPlayWeb(game.id);
                    }}
                    className="btn-emerald-glow w-full py-2 rounded-xl text-xs tracking-wider"
                  >
                    PLAY NOW
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* 5 Upcoming Adventure Worlds */}
          <div className="pt-4 space-y-4">
            <div className="flex items-center gap-3">
              <div className="h-px flex-1 bg-gradient-to-r from-amber-300/45 to-transparent" />
              <span className="font-display font-black text-sm tracking-[0.22em] text-amber-200 uppercase">
                UPCOMING WORLDS &bull; COMING SOON
              </span>
              <div className="h-px flex-1 bg-gradient-to-l from-amber-300/45 to-transparent" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {UPCOMING_WORLDS.map((world) => (
                <div
                  key={world.id}
                  className="rounded-3xl overflow-hidden bg-slate-950/85 border border-amber-300/25 flex flex-col shadow-lg"
                >
                  <div className="relative h-32 overflow-hidden">
                    <img
                      src={world.bannerImage}
                      alt={world.name}
                      className="w-full h-full object-cover opacity-90"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-transparent to-black/30" />
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded-lg bg-slate-950/85 border border-white/15 text-[9.5px] font-bold text-sky-200">
                      {world.genre}
                    </span>
                    <span className="absolute top-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-400 text-slate-950 font-display font-black text-[9px] tracking-wider uppercase">
                      <PadlockIcon className="w-2.5 h-2.5 text-slate-950" />
                      COMING SOON
                    </span>
                  </div>
                  <div className="p-3.5 space-y-1.5 flex-1">
                    <h3 className="font-display font-black text-base text-white uppercase tracking-wide">
                      {world.name}
                    </h3>
                    <p className="text-[11px] text-slate-300 leading-snug">
                      {world.tagline}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 4. CORE PILLARS SPOTLIGHT (#trials & #ranks-showcase) */}
        <section id="trials" className="scroll-mt-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="rounded-3xl bg-slate-950/88 backdrop-blur-xl border border-amber-300/35 p-6 space-y-3 shadow-xl">
              <div className="flex items-center justify-between">
                <span className="px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-300/50 text-[10px] font-black tracking-widest text-amber-200 uppercase">
                  Daily Challenge
                </span>
                <CrownIcon className="w-7 h-7" />
              </div>
              <h3 className="font-display font-black text-2xl text-embossed-gold tracking-wide">
                5-GAME GAUNTLET &amp; RIVAL BOUNTIES
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Beat five consecutive courtyard stages on three lives, challenge high-stakes Rival Bounties, and craft Relic Shards inside the Vault Forge.
              </p>
            </div>

            <div className="rounded-3xl bg-slate-950/88 backdrop-blur-xl border border-amber-300/35 p-6 space-y-3 shadow-xl">
              <div className="flex items-center justify-between">
                <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-[10px] font-black tracking-widest text-emerald-200 uppercase">
                  Collectibles
                </span>
                <StarIcon className="w-7 h-7" />
              </div>
              <h3 className="font-display font-black text-2xl text-embossed-gold tracking-wide">
                360&deg; 3D HEROES &amp; JUMPING PETS
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Unlock {HERO_CATALOG.length} interactive 3D heroes and {PET_CATALOG.length} companion pets that leap alongside you across courtyard stages.
              </p>
            </div>

            <div
              id="ranks-showcase"
              className="scroll-mt-20 rounded-3xl bg-[#0E131E] border border-[rgba(218,179,108,0.24)] p-6 space-y-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_12px_28px_rgba(0,0,0,0.48)]"
            >
              <div className="flex items-center justify-between">
                <span className="px-2.5 py-1 rounded-full bg-sky-500/20 border border-sky-400/50 text-[10px] font-black tracking-widest text-sky-200 uppercase">
                  Live Multiplayer
                </span>
                <TrophyIcon className="w-7 h-7" />
              </div>
              <h3 className="font-display font-black text-2xl text-embossed-gold tracking-wide">
                REAL-TIME ROOMS &amp; LIVE RANKS
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Create instant 6-character room codes, invite online challengers in real time, and sync your profile, leaderboard ranks, and Gems securely to Firebase.
              </p>
            </div>
          </div>
        </section>

        {/* 5. DEDICATED CROSS-PLATFORM DOWNLOAD & INSTALL HUB (#download) */}
        <section id="download" className="scroll-mt-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="mb-6 text-center space-y-2">
            <span className="text-[11px] font-black uppercase tracking-[0.22em] text-amber-300">
              Android &bull; iOS &bull; macOS &bull; Windows
            </span>
            <h2 className="font-display font-black text-3xl sm:text-4xl text-embossed-gold tracking-wide">
              DOWNLOAD &amp; INSTALL ANYWHERE
            </h2>
            <p className="text-sm text-slate-300 max-w-2xl mx-auto">
              Run NinjaPlay as a standalone fullscreen app on your phone, tablet, or desktop with one account synced across every screen.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Android Card */}
            <div
              className={`rounded-3xl bg-[#0E131E] border p-5 flex flex-col justify-between gap-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_12px_28px_rgba(0,0,0,0.48)] ${
                detectedPlatformTab === 'android'
                  ? 'border-emerald-500/70'
                  : 'border-[rgba(218,179,108,0.24)]'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-center text-emerald-300">
                    <PlatformIconSvg platform="android" className="w-5 h-5" />
                  </div>
                  {detectedPlatformTab === 'android' ? (
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-500 text-slate-950 font-display font-black text-[9.5px] tracking-wider uppercase">
                      DETECTED DEVICE
                    </span>
                  ) : (
                    <span className="text-[10px] font-bold text-slate-400">v1.0.0 &bull; Android 8+</span>
                  )}
                </div>
                <h3 className="font-display font-black text-xl text-white uppercase tracking-wide">
                  Android (APK + PWA)
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {apkAvailable
                    ? 'Direct NinjaPlay.apk v1.0.0 download or instant fullscreen Chrome install.'
                    : 'Signed Capacitor APK packaging ready plus instant 1-tap Chrome PWA install.'}
                </p>
              </div>
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => handleSmartInstallClick('android')}
                  className="btn-gold-glow w-full py-2.5 rounded-xl text-xs tracking-wider"
                >
                  DOWNLOAD APK
                </button>
                <button
                  type="button"
                  onClick={() => handleSmartInstallClick('android')}
                  className="w-full py-2 rounded-xl bg-slate-900 border border-slate-700 hover:border-emerald-400/60 text-[11px] font-display font-black tracking-wider text-emerald-200 transition"
                >
                  INSTALL INSTANT APP (PWA)
                </button>
              </div>
            </div>

            {/* iOS Card */}
            <div
              className={`rounded-3xl bg-[#0E131E] border p-5 flex flex-col justify-between gap-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_12px_28px_rgba(0,0,0,0.48)] ${
                detectedPlatformTab === 'ios'
                  ? 'border-emerald-500/70'
                  : 'border-[rgba(218,179,108,0.24)]'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="w-10 h-10 rounded-2xl bg-sky-500/15 border border-sky-400/40 flex items-center justify-center text-sky-200">
                    <PlatformIconSvg platform="ios" className="w-5 h-5" />
                  </div>
                  {detectedPlatformTab === 'ios' && (
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-500 text-slate-950 font-display font-black text-[9.5px] tracking-wider uppercase">
                      DETECTED DEVICE
                    </span>
                  )}
                </div>
                <h3 className="font-display font-black text-xl text-white uppercase tracking-wide">
                  iPhone &amp; iPad (iOS)
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Add straight from Safari to your Home Screen for native fullscreen portrait launch.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleSmartInstallClick('ios')}
                className="btn-gold-glow w-full py-2.5 rounded-xl text-xs tracking-wider"
              >
                INSTALL ON iOS
              </button>
            </div>

            {/* macOS Card */}
            <div
              className={`rounded-3xl bg-[#0E131E] border p-5 flex flex-col justify-between gap-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_12px_28px_rgba(0,0,0,0.48)] ${
                detectedPlatformTab === 'macos'
                  ? 'border-emerald-500/70'
                  : 'border-[rgba(218,179,108,0.24)]'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-300/40 flex items-center justify-center text-amber-200">
                    <PlatformIconSvg platform="macos" className="w-5 h-5" />
                  </div>
                  {detectedPlatformTab === 'macos' && (
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-500 text-slate-950 font-display font-black text-[9.5px] tracking-wider uppercase">
                      DETECTED DEVICE
                    </span>
                  )}
                </div>
                <h3 className="font-display font-black text-xl text-white uppercase tracking-wide">
                  macOS (Apple Silicon &amp; Intel)
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Pin cleanly via Safari File &rarr; Add to Dock or install natively through Chromium.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleSmartInstallClick('macos')}
                className="btn-gold-glow w-full py-2.5 rounded-xl text-xs tracking-wider"
              >
                INSTALL FOR MAC
              </button>
            </div>

            {/* Windows Card */}
            <div
              className={`rounded-3xl bg-[#0E131E] border p-5 flex flex-col justify-between gap-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_12px_28px_rgba(0,0,0,0.48)] ${
                detectedPlatformTab === 'windows'
                  ? 'border-emerald-500/70'
                  : 'border-[rgba(218,179,108,0.24)]'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="w-10 h-10 rounded-2xl bg-indigo-500/15 border border-indigo-400/40 flex items-center justify-center text-indigo-200">
                    <PlatformIconSvg platform="windows" className="w-5 h-5" />
                  </div>
                  {detectedPlatformTab === 'windows' && (
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-500 text-slate-950 font-display font-black text-[9.5px] tracking-wider uppercase">
                      DETECTED DEVICE
                    </span>
                  )}
                </div>
                <h3 className="font-display font-black text-xl text-white uppercase tracking-wide">
                  Windows &amp; Desktop
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  1-click desktop app installation on Chrome or Microsoft Edge with taskbar shortcut.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleSmartInstallClick('windows')}
                className="btn-gold-glow w-full py-2.5 rounded-xl text-xs tracking-wider"
              >
                INSTALL DESKTOP APP
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* 6. CLEAN STUDIO FOOTER */}
      <footer className="relative z-10 border-t border-amber-300/20 bg-[#05080F]/95">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <NinjaPlayLogo className="w-9 h-9" />
            <div>
              <p className="font-display font-black text-lg text-embossed-gold tracking-wider leading-none">
                NINJAPLAY
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                &copy; {new Date().getFullYear()} NinjaPlay Studio &bull; Cross-Platform Arcade
              </p>
              <p className="text-[10.5px] font-semibold text-[#DAB36C]/90 tracking-wide mt-0.5">
                NinjaPlay &bull; Built by Nihal Pawar
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs font-extrabold tracking-wider uppercase">
            <button
              type="button"
              onClick={() => {
                sfx.click();
                onPlayWeb();
              }}
              className="text-amber-300 hover:text-amber-200 transition"
            >
              {isSignedIn ? 'Continue Playing' : 'Play Web'}
            </button>
            <button
              type="button"
              onClick={() => handleSmartInstallClick()}
              className="text-slate-300 hover:text-white transition"
            >
              Install App
            </button>
          </div>
        </div>
      </footer>

      <InstallAppModal
        isOpen={Boolean(installModalTab)}
        onClose={() => setInstallModalTab(null)}
        initialPlatform={installModalTab ?? 'auto'}
        apkAvailable={apkAvailable}
      />
    </div>
  );
};
