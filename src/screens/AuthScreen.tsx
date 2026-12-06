import React, { useState } from 'react';
import { NinjaPlayLogo } from '../assets/svg/BrandAndIcons';
import { ScenicBackdrop } from '../theme/ThemeProvider';
import { backend } from '../services/backend';
import { sfx } from '../utils/sfx';

type AuthMode = 'signin' | 'signup' | 'forgot';

const GoogleLogoSvg: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.3a7.21 7.21 0 0 1 0-4.6V6.6H1.28a12 12 0 0 0 0 10.8l4-3.1Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.94 1.19 15.23 0 12 0A12 12 0 0 0 1.28 6.6l4 3.1c.95-2.84 3.6-4.95 6.72-4.95Z"
    />
  </svg>
);

const MailOutlineSvg: React.FC = () => (
  <svg viewBox="0 0 20 20" className="w-4 h-4 shrink-0 text-amber-300/80" fill="none" aria-hidden="true">
    <rect x="2.2" y="4.2" width="15.6" height="11.6" rx="2.2" stroke="currentColor" strokeWidth="1.6" />
    <path d="M3 5.5 L10 10.6 L17 5.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const KeyLockSvg: React.FC = () => (
  <svg viewBox="0 0 20 20" className="w-4 h-4 shrink-0 text-amber-300/80" fill="none" aria-hidden="true">
    <rect x="4" y="8.8" width="12" height="8.5" rx="2.2" stroke="currentColor" strokeWidth="1.6" />
    <path d="M6.8 8.8 V6.4 C6.8 4.4 8.2 3 10 3 C11.8 3 13.2 4.4 13.2 6.4 V8.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    <circle cx="10" cy="13" r="1.2" fill="currentColor" />
  </svg>
);

const EyeIconSvg: React.FC<{ visible: boolean }> = ({ visible }) => (
  <svg viewBox="0 0 20 20" className="w-4 h-4 text-slate-300" fill="none" aria-hidden="true">
    <path
      d="M2.5 10 C4.5 6.2, 7.1 4.6, 10 4.6 C12.9 4.6, 15.5 6.2, 17.5 10 C15.5 13.8, 12.9 15.4, 10 15.4 C7.1 15.4, 4.5 13.8, 2.5 10 Z"
      stroke="currentColor"
      strokeWidth="1.5"
    />
    <circle cx="10" cy="10" r="2.3" stroke="currentColor" strokeWidth="1.5" />
    {!visible && <path d="M3.5 16.5 L16.5 3.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />}
  </svg>
);

export const AuthScreen: React.FC<{
  onAuthComplete?: () => void;
}> = ({ onAuthComplete }) => {
  const [mode, setMode] = useState<AuthMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const switchMode = (next: AuthMode) => {
    sfx.softTap();
    setMode(next);
    setErrorMsg(null);
    setInfoMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setErrorMsg(null);
    setInfoMsg(null);

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setErrorMsg('Please enter your email address.');
      return;
    }

    if (mode === 'forgot') {
      setBusy(true);
      sfx.click();
      const res = await backend.sendPasswordReset(cleanEmail);
      setBusy(false);
      if (res.ok) {
        setInfoMsg(res.message);
      } else {
        setErrorMsg(res.message);
      }
      return;
    }

    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }

    if (mode === 'signup' && password !== confirmPassword) {
      setErrorMsg('Passwords do not match. Check and re-enter.');
      return;
    }

    setBusy(true);
    sfx.click();
    const res =
      mode === 'signup'
        ? await backend.createAccountWithEmail(cleanEmail, password)
        : await backend.signInWithEmail(cleanEmail, password);
    setBusy(false);

    if (!res.ok) {
      setErrorMsg(res.error ?? 'Authentication failed. Please try again.');
      return;
    }
    sfx.win();
    onAuthComplete?.();
  };

  const handleGoogle = async () => {
    if (busy) return;
    setErrorMsg(null);
    setInfoMsg(null);
    setBusy(true);
    sfx.click();
    const res = await backend.signInWithGoogle();
    setBusy(false);
    if (!res.ok) {
      setErrorMsg(res.error ?? 'Google sign-in could not be completed.');
      return;
    }
    sfx.win();
    onAuthComplete?.();
  };

  return (
    <div className="relative flex flex-col justify-between h-full w-full overflow-y-auto ninja-scroll px-5 pt-[max(22px,env(safe-area-inset-top))] pb-[max(28px,env(safe-area-inset-bottom))] select-none">
      <ScenicBackdrop theme="twilight-lanterns" variant="courtyard" />
      <div
        className="pointer-events-none fixed inset-0 z-0 max-w-[430px] mx-auto"
        style={{
          background:
            'radial-gradient(circle at 50% 18%, rgba(251,191,36,0.16), rgba(4,7,14,0.92) 70%)',
        }}
      />

      {/* Brand Identity Header */}
      <header className="relative z-10 flex flex-col items-center text-center pt-2 space-y-2">
        <div className="relative">
          <div className="absolute -inset-2 rounded-3xl bg-amber-400/20 blur-xl" />
          <NinjaPlayLogo className="relative w-16 h-16 rounded-2xl border-2 border-amber-300/75 shadow-[0_12px_28px_rgba(0,0,0,0.65)]" />
        </div>
        <div>
          <h1 className="font-display font-black text-[34px] leading-none tracking-wider text-embossed-gold">
            NINJAPLAY
          </h1>
          <p className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-amber-200/85 mt-1">
            Imperial Courtyard Account
          </p>
        </div>
      </header>

      {/* Main Obsidian Frosted Auth Panel */}
      <main className="relative z-10 my-auto py-4">
        <div className="rounded-3xl bg-slate-950/90 backdrop-blur-xl border border-amber-300/40 shadow-[0_24px_60px_rgba(0,0,0,0.78)] p-5 space-y-4">
          {/* Segmented Tabs */}
          {mode !== 'forgot' ? (
            <div className="grid grid-cols-2 gap-1.5 rounded-full bg-slate-900/95 p-1 border border-amber-300/25">
              <button
                type="button"
                onClick={() => switchMode('signin')}
                className={`py-2 rounded-full font-display font-black text-xs tracking-widest transition ${
                  mode === 'signin'
                    ? 'bg-gradient-to-b from-amber-300 via-amber-500 to-amber-700 text-slate-950 shadow'
                    : 'text-slate-300 hover:text-amber-200'
                }`}
              >
                SIGN IN
              </button>
              <button
                type="button"
                onClick={() => switchMode('signup')}
                className={`py-2 rounded-full font-display font-black text-xs tracking-widest transition ${
                  mode === 'signup'
                    ? 'bg-gradient-to-b from-amber-300 via-amber-500 to-amber-700 text-slate-950 shadow'
                    : 'text-slate-300 hover:text-amber-200'
                }`}
              >
                CREATE ACCOUNT
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
              <div>
                <h2 className="font-display font-black text-lg text-embossed-gold tracking-wide">
                  RESET PASSWORD
                </h2>
                <p className="text-[11px] text-slate-300">
                  Receive a recovery link via email
                </p>
              </div>
              <button
                type="button"
                onClick={() => switchMode('signin')}
                className="px-3 py-1 rounded-full bg-slate-900 border border-slate-700 text-[11px] font-bold text-amber-200"
              >
                Back
              </button>
            </div>
          )}

          {/* Feedback Banners */}
          {errorMsg && (
            <div
              role="alert"
              className="rounded-2xl bg-rose-950/75 border border-rose-400/55 px-3.5 py-2.5 text-xs font-semibold text-rose-100 leading-relaxed"
            >
              {errorMsg}
            </div>
          )}
          {infoMsg && (
            <div className="rounded-2xl bg-emerald-950/75 border border-emerald-400/55 px-3.5 py-2.5 text-xs font-semibold text-emerald-100 leading-relaxed">
              {infoMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label className="block text-[10px] font-extrabold uppercase tracking-widest text-amber-300/90 mb-1">
                Email Address
              </label>
              <div className="flex items-center gap-2 rounded-2xl bg-slate-900/95 border border-slate-700/90 focus-within:border-amber-300 px-3 py-2.5 transition">
                <MailOutlineSvg />
                <input
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="warrior@example.com"
                  className="w-full bg-transparent text-sm font-semibold text-white placeholder-slate-500 focus:outline-none"
                  required
                />
              </div>
            </div>

            {mode !== 'forgot' && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[10px] font-extrabold uppercase tracking-widest text-amber-300/90">
                    Password
                  </label>
                  {mode === 'signin' && (
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="text-[11px] font-bold text-amber-300 hover:text-amber-200 underline-offset-2 hover:underline"
                    >
                      Forgot Password?
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2 rounded-2xl bg-slate-900/95 border border-slate-700/90 focus-within:border-amber-300 px-3 py-2.5 transition">
                  <KeyLockSvg />
                  <input
                    type={showPass ? 'text' : 'password'}
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full bg-transparent text-sm font-semibold text-white placeholder-slate-500 focus:outline-none"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((s) => !s)}
                    aria-label={showPass ? 'Hide password' : 'Show password'}
                    className="p-0.5"
                  >
                    <EyeIconSvg visible={showPass} />
                  </button>
                </div>
              </div>
            )}

            {mode === 'signup' && (
              <div>
                <label className="block text-[10px] font-extrabold uppercase tracking-widest text-amber-300/90 mb-1">
                  Confirm Password
                </label>
                <div className="flex items-center gap-2 rounded-2xl bg-slate-900/95 border border-slate-700/90 focus-within:border-amber-300 px-3 py-2.5 transition">
                  <KeyLockSvg />
                  <input
                    type={showPass ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full bg-transparent text-sm font-semibold text-white placeholder-slate-500 focus:outline-none"
                    required
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="btn-gold-glow w-full py-3 rounded-2xl text-base tracking-widest disabled:opacity-60"
            >
              {busy
                ? 'VERIFYING...'
                : mode === 'signin'
                  ? 'SIGN IN'
                  : mode === 'signup'
                    ? 'CREATE ACCOUNT'
                    : 'SEND RESET LINK'}
            </button>
          </form>

          {mode !== 'forgot' && (
            <>
              <div className="flex items-center gap-2.5 py-0.5">
                <div className="h-px flex-1 bg-gradient-to-r from-transparent via-amber-300/30 to-amber-300/30" />
                <span className="text-[10px] font-black tracking-widest uppercase text-slate-400">
                  Or Continue With
                </span>
                <div className="h-px flex-1 bg-gradient-to-l from-transparent via-amber-300/30 to-amber-300/30" />
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={handleGoogle}
                className="w-full py-3 px-4 rounded-2xl bg-white hover:bg-slate-100 text-slate-900 font-sans font-extrabold text-sm shadow-[0_6px_20px_rgba(0,0,0,0.45)] flex items-center justify-center gap-2.5 transition active:scale-[0.98] disabled:opacity-60"
              >
                <GoogleLogoSvg />
                <span>CONTINUE WITH GOOGLE</span>
              </button>
            </>
          )}
        </div>
      </main>

      <footer className="relative z-10 text-center text-[11px] font-semibold text-slate-400 pb-1">
        Your Gems, Stars &amp; Ranked Progress sync live to your account.
      </footer>
    </div>
  );
};
