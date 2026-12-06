import React, { useEffect, useState } from 'react';
import { AvatarId } from '../types/game';
import { AVATAR_CATALOG, AvatarSvg } from '../assets/svg/AnimalAvatars';
import { NinjaPlayLogo } from '../assets/svg/BrandAndIcons';
import { CheckCircleIcon, GemIcon } from '../assets/svg/Icons';
import { ScenicBackdrop } from '../theme/ThemeProvider';
import { auth } from '../firebase/firebaseConfig';
import { backend } from '../services/backend';
import { sfx } from '../utils/sfx';

export const NicknameSetupScreen: React.FC<{
  uid: string;
  email?: string | null;
  suggestedName?: string | null;
  onComplete: () => void;
  onSwitchAccount: () => void;
}> = ({ uid, email, suggestedName, onComplete, onSwitchAccount }) => {
  const cleanInitial = (suggestedName ?? '')
    .replace(/[^a-zA-Z0-9_ ]/g, '')
    .trim()
    .slice(0, 14);
  const [nickname, setNickname] = useState(cleanInitial);
  const [avatarId, setAvatarId] = useState<AvatarId>('rabbit');
  const [checking, setChecking] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<{
    valid: boolean;
    available: boolean;
    message: string;
  }>({
    valid: false,
    available: false,
    message: 'Choose a unique 3-14 character Ninja Name',
  });

  useEffect(() => {
    const trimmed = nickname.trim();
    if (!trimmed) {
      setStatus({
        valid: false,
        available: false,
        message: 'Choose a unique 3-14 character Ninja Name',
      });
      return;
    }

    let cancelled = false;
    setChecking(true);
    const timer = window.setTimeout(async () => {
      const res = await backend.checkNicknameAvailable(trimmed, uid);
      if (cancelled) return;
      setChecking(false);
      setStatus({
        valid: res.valid,
        available: res.available,
        message: res.message,
      });
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [nickname, uid]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || checking || !status.valid || !status.available) return;
    setSubmitting(true);
    sfx.click();
    try {
      const user = auth.currentUser;
      if (!user) {
        throw new Error('Authentication session not active. Please sign in again.');
      }
      await user.getIdToken();
      const res = await backend.completeNicknameSetup(nickname.trim(), avatarId);
      setSubmitting(false);
      if (!res.ok) {
        setStatus({
          valid: true,
          available: false,
          message: res.error ?? 'Unable to reserve nickname. Pick another!',
        });
        return;
      }
      sfx.win();
      onComplete();
    } catch (err) {
      setSubmitting(false);
      console.error('[NicknameSetup] Failed before or during profile creation:', err);
      setStatus({
        valid: true,
        available: false,
        message:
          err instanceof Error && err.message
            ? err.message
            : 'Unable to save your profile right now. Please try again.',
      });
    }
  };

  return (
    <div className="relative flex flex-col justify-between h-full w-full overflow-y-auto ninja-scroll px-5 pt-[max(18px,env(safe-area-inset-top))] pb-[max(28px,env(safe-area-inset-bottom))] select-none">
      <ScenicBackdrop theme="sunlit-courtyard" variant="courtyard" />
      <div
        className="pointer-events-none fixed inset-0 z-0 max-w-[430px] mx-auto"
        style={{
          background:
            'radial-gradient(circle at 50% 15%, rgba(251,191,36,0.18), rgba(4,7,14,0.92) 72%)',
        }}
      />

      {/* Top Identity Strip */}
      <header className="relative z-10 flex items-center justify-between gap-2 pt-1">
        <div className="flex items-center gap-2 min-w-0">
          <NinjaPlayLogo className="w-9 h-9 rounded-xl shrink-0 shadow" />
          <div className="min-w-0">
            <p className="font-display font-black text-base text-embossed-gold tracking-wider leading-none">
              NINJAPLAY
            </p>
            {email && (
              <p className="text-[10px] font-semibold text-slate-300 truncate mt-0.5">
                {email}
              </p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            sfx.softTap();
            onSwitchAccount();
          }}
          className="px-3 py-1 rounded-full bg-slate-900/90 border border-slate-700 text-[11px] font-bold text-amber-200 hover:border-amber-300/60 shrink-0"
        >
          Switch Account
        </button>
      </header>

      {/* Setup Card */}
      <main className="relative z-10 my-auto py-4">
        <form
          onSubmit={handleSubmit}
          className="rounded-3xl bg-slate-950/90 backdrop-blur-xl border border-amber-300/40 shadow-[0_24px_60px_rgba(0,0,0,0.78)] p-5 space-y-4"
        >
          <div className="text-center space-y-1">
            <h1 className="font-display font-black text-[26px] leading-tight tracking-wide text-embossed-gold">
              FORGE YOUR IDENTITY
            </h1>
            <p className="text-xs text-slate-300">
              Pick a unique courtyard handle and starter portrait
            </p>
          </div>

          {/* Starter Portrait Picker */}
          <div className="space-y-2">
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-amber-300">
              Starter Portrait
            </p>
            <div className="grid grid-cols-3 gap-2">
              {AVATAR_CATALOG.slice(0, 6).map((av) => {
                const selected = avatarId === av.id;
                return (
                  <button
                    key={av.id}
                    type="button"
                    onClick={() => {
                      sfx.softTap();
                      setAvatarId(av.id);
                    }}
                    className={`rounded-2xl p-2 border flex flex-col items-center gap-1 transition ${
                      selected
                        ? 'bg-amber-500/20 border-amber-300/80 shadow-[0_6px_16px_rgba(0,0,0,0.45)] scale-[1.02]'
                        : 'bg-slate-900/75 border-slate-700/80 hover:border-amber-300/45'
                    }`}
                  >
                    <div className="w-12 h-12 rounded-full border-2 border-amber-300/80 overflow-hidden shadow">
                      <AvatarSvg avatarId={av.id} />
                    </div>
                    <span className="text-[10px] font-extrabold text-white truncate w-full text-center">
                      {av.name.split(' ')[0]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Unique Nickname Input */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="ninja-nickname-input"
                className="text-[10px] font-extrabold uppercase tracking-widest text-amber-300"
              >
                Unique Ninja Name
              </label>
              <span className="text-[10px] font-bold text-slate-400 tabular-nums">
                {nickname.trim().length} / 14
              </span>
            </div>
            <input
              id="ninja-nickname-input"
              type="text"
              maxLength={14}
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="Enter unique Ninja Name"
              className="w-full rounded-2xl bg-slate-900 border border-amber-300/35 focus:border-amber-300 px-3.5 py-3 text-base font-extrabold text-white placeholder-slate-500 focus:outline-none"
              required
            />
            <div className="flex items-center gap-1.5 min-h-[18px]">
              {status.valid && status.available && !checking && (
                <CheckCircleIcon className="w-3.5 h-3.5 shrink-0" />
              )}
              <span
                className={`text-[11px] font-bold ${
                  checking
                    ? 'text-amber-200'
                    : status.valid && status.available
                      ? 'text-emerald-300'
                      : nickname.trim().length > 0 && status.valid && !status.available
                        ? 'text-rose-300'
                        : 'text-slate-300'
                }`}
              >
                {checking ? 'Checking courtyard registry...' : status.message}
              </span>
            </div>
          </div>

          {/* Starter Kit Summary */}
          <div className="rounded-2xl bg-slate-900/85 border border-emerald-400/30 p-3 flex items-center justify-between gap-2">
            <div>
              <p className="text-[10px] font-black uppercase tracking-wider text-emerald-300">
                Starter Loadout Unlocked
              </p>
              <p className="text-[11px] font-semibold text-slate-200">
                Kaze Shinobi &bull; Monsoon Rabbit &bull; Courtyard
              </p>
            </div>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-xs font-black text-emerald-200 shrink-0">
              <GemIcon className="w-3.5 h-3.5" />
              +120
            </span>
          </div>

          <button
            type="submit"
            disabled={submitting || checking || !status.valid || !status.available}
            className="btn-gold-glow w-full py-3.5 rounded-2xl text-base tracking-widest disabled:opacity-50"
          >
            {submitting ? 'CREATING PROFILE...' : 'ENTER COURTYARD'}
          </button>
        </form>
      </main>

      <div className="relative z-10 h-2" />
    </div>
  );
};
