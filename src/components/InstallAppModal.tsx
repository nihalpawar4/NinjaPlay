import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { NinjaPlayLogo } from '../assets/svg/BrandAndIcons';
import { CheckCircleIcon } from '../assets/svg/Icons';
import { PlatformOs, usePwaInstall } from '../hooks/usePwaInstall';
import { sfx } from '../utils/sfx';

export type InstallPlatformTab = 'android' | 'ios' | 'macos' | 'windows';

function osToTab(os: PlatformOs): InstallPlatformTab {
  if (os === 'android' || os === 'ios' || os === 'macos' || os === 'windows') {
    return os;
  }
  return 'windows';
}

export const PlatformIconSvg: React.FC<{
  platform: InstallPlatformTab;
  className?: string;
}> = ({ platform, className = 'w-4 h-4' }) => {
  if (platform === 'android') {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
        <path d="M17.6 9.48l1.84-3.18c.16-.31.04-.69-.26-.85-.3-.16-.68-.05-.84.26l-1.88 3.24A11.43 11.43 0 0 0 12 8c-1.56 0-3.04.35-4.46.95L5.66 5.71c-.16-.31-.54-.42-.84-.26-.3.16-.42.54-.26.85l1.84 3.18C3.66 11.17 2 14.08 2 17.5h20c0-3.42-1.66-6.33-4.4-8.02ZM9 14.5a1 1 0 1 1 0-2 1 1 0 0 1 0 2Zm6 0a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z" />
      </svg>
    );
  }
  if (platform === 'ios' || platform === 'macos') {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
        <path d="M16.37 12.64c-.02-2.25 1.84-3.34 1.92-3.39-1.05-1.53-2.68-1.74-3.25-1.77-1.37-.14-2.7.82-3.4.82-.71 0-1.78-.8-2.94-.78-1.5.02-2.9.88-3.67 2.22-1.58 2.74-.4 6.79 1.12 9.01.76 1.09 1.65 2.3 2.82 2.26 1.14-.05 1.58-.73 2.95-.73 1.37 0 1.77.73 2.96.7 1.23-.02 2-1.09 2.74-2.19.89-1.28 1.24-2.53 1.26-2.59-.03-.01-2.49-.95-2.51-3.56ZM14.12 6.08c.61-.75 1.03-1.78.91-2.82-.88.04-1.97.59-2.6 1.33-.56.65-1.06 1.71-.93 2.72.99.07 2-.5 2.62-1.23Z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="M3 4.5l8.2-1.2v7.9H3V4.5Zm9.2-1.35L21 1.8v9.4h-8.8V3.15ZM3 12.8h8.2v7.9L3 19.5v-6.7Zm9.2 0H21v9.4l-8.8-1.35v-8.05Z" />
    </svg>
  );
};

const SafariShareIcon: React.FC = () => (
  <svg viewBox="0 0 28 28" className="w-7 h-7 shrink-0 text-sky-300" fill="none" aria-hidden="true">
    <path d="M14 4V17" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
    <path d="M9.5 8.5L14 4L18.5 8.5" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M7 13H5.8C4.8 13 4 13.8 4 14.8V22.2C4 23.2 4.8 24 5.8 24H22.2C23.2 24 24 23.2 24 22.2V14.8C24 13.8 23.2 13 22.2 13H21" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
  </svg>
);

const AddHomeIcon: React.FC = () => (
  <svg viewBox="0 0 28 28" className="w-7 h-7 shrink-0 text-amber-300" fill="none" aria-hidden="true">
    <rect x="4" y="4" width="20" height="20" rx="5" stroke="currentColor" strokeWidth="1.9" />
    <path d="M14 9V19M9 14H19" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
  </svg>
);

const ChromeMenuIcon: React.FC = () => (
  <svg viewBox="0 0 28 28" className="w-7 h-7 shrink-0 text-emerald-300" fill="currentColor" aria-hidden="true">
    <circle cx="14" cy="7" r="2" />
    <circle cx="14" cy="14" r="2" />
    <circle cx="14" cy="21" r="2" />
  </svg>
);

const DesktopInstallSvg: React.FC = () => (
  <svg viewBox="0 0 28 28" className="w-7 h-7 shrink-0 text-amber-300" fill="none" aria-hidden="true">
    <rect x="3.5" y="5" width="21" height="14" rx="2.5" stroke="currentColor" strokeWidth="1.9" />
    <path d="M9.5 23H18.5M14 19V23" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
    <path d="M14 8.5V14.5M11.5 12L14 14.5L16.5 12" stroke="#34D399" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const InstallAppModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  initialPlatform?: InstallPlatformTab | 'auto';
  apkAvailable?: boolean | null;
}> = ({ isOpen, onClose, initialPlatform = 'auto', apkAvailable = null }) => {
  const { os, browser, canPrompt, promptInstall } = usePwaInstall();
  const detectedTab = osToTab(os);
  const [activeTab, setActiveTab] = useState<InstallPlatformTab>(
    initialPlatform === 'auto' ? detectedTab : initialPlatform
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [promptBusy, setPromptBusy] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialPlatform === 'auto' ? detectedTab : initialPlatform);
    setStatusMessage(null);
  }, [isOpen, initialPlatform, detectedTab]);

  if (!isOpen) return null;

  const handleTriggerNativePrompt = async () => {
    if (promptBusy) return;
    sfx.click();
    setPromptBusy(true);
    const outcome = await promptInstall();
    setPromptBusy(false);
    if (outcome === 'accepted') {
      setStatusMessage('NinjaPlay is installing cleanly onto your device!');
    } else if (outcome === 'dismissed') {
      setStatusMessage('Install prompt dismissed. Use your browser menu anytime to install.');
    } else {
      setStatusMessage('Follow the quick browser steps below to add NinjaPlay cleanly.');
    }
  };

  const handleDownloadApkClick = () => {
    sfx.click();
    if (apkAvailable) {
      const a = document.createElement('a');
      a.href = '/downloads/NinjaPlay.apk';
      a.download = 'NinjaPlay-v1.0.0.apk';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setStatusMessage('Downloading NinjaPlay.apk (v1.0.0 • Android 8+).');
      return;
    }
    setStatusMessage(
      'Direct Android APK packaging is pre-configured via Capacitor (`npm run apk:sync`). Tap Install Instant App below right now!'
    );
  };

  const modalNode = (
    <div className="fixed inset-0 z-[95] flex items-end sm:items-center justify-center bg-black/82 backdrop-blur-md p-3 pb-[max(24px,env(safe-area-inset-bottom))]">
      <div className="hud-panel w-full max-w-[460px] max-h-[88dvh] rounded-3xl border border-amber-300/45 overflow-hidden flex flex-col animate-pop-in">
        {/* Top Modal Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 py-3.5 border-b border-amber-300/20 bg-slate-950/90">
          <div className="flex items-center gap-3 min-w-0">
            <NinjaPlayLogo className="w-11 h-11 shrink-0 shadow-lg" />
            <div className="min-w-0">
              <h2 className="font-display font-black text-xl tracking-wider text-embossed-gold leading-none">
                INSTALL NINJAPLAY
              </h2>
              <p className="text-[11px] font-semibold text-slate-300 mt-1 truncate">
                Full-screen app experience &bull; Cloud save synced
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              sfx.click();
              onClose();
            }}
            aria-label="Close install dialog"
            className="w-8 h-8 rounded-full bg-slate-800 border border-slate-600 text-xs font-black text-white hover:border-amber-300 shrink-0"
          >
            X
          </button>
        </div>

        {/* Platform Switcher Tabs */}
        <div className="shrink-0 grid grid-cols-4 gap-1.5 p-2.5 bg-slate-950/70 border-b border-white/10">
          {(
            [
              { id: 'android', label: 'Android' },
              { id: 'ios', label: 'iOS' },
              { id: 'macos', label: 'macOS' },
              { id: 'windows', label: 'Windows' },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            const isDetected = detectedTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  sfx.softTap();
                  setStatusMessage(null);
                  setActiveTab(tab.id);
                }}
                className={`relative py-2 px-1 rounded-xl font-display font-black text-xs tracking-wider flex items-center justify-center gap-1 transition ${
                  active
                    ? 'btn-gold-glow !py-2 text-xs'
                    : 'bg-slate-900/90 border border-slate-700/80 text-slate-300 hover:border-amber-300/50'
                }`}
              >
                <PlatformIconSvg platform={tab.id} className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
                {isDetected && (
                  <span className="absolute -top-1.5 right-1 px-1.5 py-[1px] rounded-full bg-emerald-500 text-slate-950 text-[8px] font-black tracking-tight shadow">
                    YOU
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto ninja-scroll p-4 space-y-3 bg-[#090D16]/95">
          {statusMessage && (
            <div className="rounded-2xl bg-amber-950/75 border border-amber-300/60 px-3.5 py-2.5 text-xs font-semibold text-amber-100 leading-relaxed animate-pop-in">
              {statusMessage}
            </div>
          )}

          {/* ANDROID PANEL */}
          {activeTab === 'android' && (
            <div className="space-y-3">
              <div className="rounded-2xl bg-slate-900/90 border border-amber-300/35 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display font-black text-base text-white tracking-wide">
                    ANDROID APK &amp; INSTANT APP
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-[10px] font-extrabold text-emerald-300">
                    v1.0.0 &bull; Android 8+
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Install NinjaPlay directly on Android with fullscreen launch, offline shell cache, and native Google/Email sync.
                </p>
                <div className="grid grid-cols-1 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleDownloadApkClick}
                    className="btn-gold-glow w-full py-2.5 rounded-xl text-sm tracking-wider"
                  >
                    {apkAvailable ? 'DOWNLOAD NINJAPLAY.APK' : 'DOWNLOAD ANDROID APK'}
                  </button>
                  <button
                    type="button"
                    disabled={promptBusy}
                    onClick={handleTriggerNativePrompt}
                    className="btn-emerald-glow w-full py-2.5 rounded-xl text-sm tracking-wider"
                  >
                    {canPrompt ? 'INSTALL INSTANT APP (1-TAP)' : 'INSTALL INSTANT APP (PWA)'}
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-amber-300">
                  CHROME ANDROID QUICK STEPS
                </p>
                <div className="rounded-2xl bg-slate-900/80 border border-white/10 p-3 flex items-center gap-3">
                  <ChromeMenuIcon />
                  <p className="text-xs text-slate-200 leading-snug">
                    Open the top-right browser menu (<strong className="text-white">3 dots</strong>), tap{' '}
                    <strong className="text-amber-300">Install app</strong> or{' '}
                    <strong className="text-amber-300">Add to Home screen</strong>, then confirm.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* IOS PANEL */}
          {activeTab === 'ios' && (
            <div className="space-y-3">
              {os === 'ios' && browser !== 'safari' && (
                <div className="rounded-2xl bg-rose-950/75 border border-rose-400/55 px-3.5 py-2.5 text-xs font-bold text-rose-100 leading-relaxed">
                  Open this page in Apple Safari on your iPhone or iPad to unlock Add to Home Screen.
                </div>
              )}

              <p className="text-xs text-slate-300 leading-relaxed">
                Add NinjaPlay to your iPhone or iPad Home Screen for fullscreen portrait gameplay with zero browser bars.
              </p>

              <div className="space-y-2">
                <div className="rounded-2xl bg-slate-900/85 border border-amber-300/25 p-3 flex items-center gap-3">
                  <SafariShareIcon />
                  <div>
                    <p className="font-display font-black text-sm text-white tracking-wide">
                      01 &bull; TAP SAFARI SHARE BUTTON
                    </p>
                    <p className="text-[11px] text-slate-300 mt-0.5">
                      Tap the square share arrow in Safari&apos;s bottom toolbar.
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl bg-slate-900/85 border border-amber-300/25 p-3 flex items-center gap-3">
                  <AddHomeIcon />
                  <div>
                    <p className="font-display font-black text-sm text-white tracking-wide">
                      02 &bull; SELECT &quot;ADD TO HOME SCREEN&quot;
                    </p>
                    <p className="text-[11px] text-slate-300 mt-0.5">
                      Scroll down the share sheet and tap Add to Home Screen.
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl bg-slate-900/85 border border-amber-300/25 p-3 flex items-center gap-3">
                  <CheckCircleIcon className="w-7 h-7 shrink-0" />
                  <div>
                    <p className="font-display font-black text-sm text-white tracking-wide">
                      03 &bull; TAP &quot;ADD&quot; &amp; LAUNCH FULLSCREEN
                    </p>
                    <p className="text-[11px] text-slate-300 mt-0.5">
                      Open the new NinjaPlay icon straight from your Home Screen.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* MACOS PANEL */}
          {activeTab === 'macos' && (
            <div className="space-y-3">
              {canPrompt && (
                <button
                  type="button"
                  disabled={promptBusy}
                  onClick={handleTriggerNativePrompt}
                  className="btn-gold-glow w-full py-3 rounded-2xl text-sm tracking-wider"
                >
                  INSTALL MAC DESKTOP APP
                </button>
              )}

              <div className="rounded-2xl bg-slate-900/90 border border-amber-300/35 p-3.5 space-y-2.5">
                <p className="font-display font-black text-base text-white tracking-wide">
                  SAFARI &rarr; ADD TO MAC DOCK
                </p>
                <div className="space-y-2">
                  <div className="rounded-xl bg-slate-950/80 border border-white/10 p-2.5 flex items-center gap-3">
                    <DesktopInstallSvg />
                    <div>
                      <p className="text-xs font-extrabold text-white">
                        1. In Safari menu bar, click <span className="text-amber-300">File &rarr; Add to Dock...</span>
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Or click the Share icon in Safari&apos;s top toolbar.
                      </p>
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-950/80 border border-white/10 p-2.5 flex items-center gap-3">
                    <CheckCircleIcon className="w-7 h-7 shrink-0" />
                    <p className="text-xs font-extrabold text-white">
                      2. Click <span className="text-emerald-300">Add</span> to launch NinjaPlay as a standalone macOS Dock app.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* WINDOWS & DESKTOP PANEL */}
          {activeTab === 'windows' && (
            <div className="space-y-3">
              <div className="rounded-2xl bg-slate-900/90 border border-amber-300/35 p-3.5 space-y-2.5">
                <p className="font-display font-black text-base text-white tracking-wide">
                  WINDOWS &amp; DESKTOP APP (CHROME / EDGE)
                </p>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Install NinjaPlay cleanly into your Windows Start Menu, taskbar, or desktop window with instant startup.
                </p>
                <button
                  type="button"
                  disabled={promptBusy}
                  onClick={handleTriggerNativePrompt}
                  className="btn-gold-glow w-full py-2.5 rounded-xl text-sm tracking-wider"
                >
                  {canPrompt ? 'INSTALL DESKTOP APP NOW' : 'INSTALL VIA BROWSER BAR'}
                </button>
              </div>

              <div className="rounded-2xl bg-slate-900/80 border border-white/10 p-3 flex items-center gap-3">
                <DesktopInstallSvg />
                <p className="text-xs text-slate-200 leading-snug">
                  Look for the <strong className="text-amber-300">Install NinjaPlay</strong> icon on the right side of the Chrome or Edge address bar, or choose{' '}
                  <strong className="text-white">Menu &rarr; Cast, save, and share &rarr; Install</strong>.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
};
