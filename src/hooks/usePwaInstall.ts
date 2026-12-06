import { useCallback, useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';

export type PlatformOs = 'android' | 'ios' | 'macos' | 'windows' | 'linux';
export type BrowserEngine = 'safari' | 'chrome' | 'edge' | 'firefox' | 'other';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

interface GlobalInstallState {
  deferredPrompt: BeforeInstallPromptEvent | null;
  installed: boolean;
}

const globalState: GlobalInstallState = {
  deferredPrompt: null,
  installed: false,
};

const listeners = new Set<() => void>();
let captureInitialized = false;

function notifyAll() {
  listeners.forEach((fn) => fn());
}

export function initGlobalPwaCapture(): void {
  if (captureInitialized || typeof window === 'undefined') return;
  captureInitialized = true;

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    globalState.deferredPrompt = e as BeforeInstallPromptEvent;
    notifyAll();
  });

  window.addEventListener('appinstalled', () => {
    globalState.deferredPrompt = null;
    globalState.installed = true;
    notifyAll();
  });
}

export function detectPlatformOs(): PlatformOs {
  if (typeof navigator === 'undefined') return 'macos';
  const ua = navigator.userAgent || '';
  const platform =
    (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ||
    navigator.platform ||
    '';
  const touchPoints = typeof navigator.maxTouchPoints === 'number' ? navigator.maxTouchPoints : 0;

  if (/android/i.test(ua)) return 'android';
  if (/iPhone|iPad|iPod/i.test(ua) || (/Mac/i.test(platform) && touchPoints > 1)) return 'ios';
  if (/Win/i.test(platform) || /Windows/i.test(ua)) return 'windows';
  if (/Mac/i.test(platform) || /Macintosh/i.test(ua)) return 'macos';
  return 'linux';
}

export function detectBrowserEngine(): BrowserEngine {
  if (typeof navigator === 'undefined') return 'chrome';
  const ua = navigator.userAgent || '';
  if (/Edg\//i.test(ua)) return 'edge';
  if (/Firefox|FxiOS/i.test(ua)) return 'firefox';
  if (/CriOS|Chrome|Chromium/i.test(ua)) return 'chrome';
  if (/Safari/i.test(ua)) return 'safari';
  return 'other';
}

export function isRunningStandaloneOrNative(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (Capacitor.isNativePlatform()) {
      return true;
    }
  } catch {
    // ignore outside Capacitor native shell
  }
  const navStandalone = Boolean(
    (window.navigator as (Navigator & { standalone?: boolean }) | undefined)?.standalone
  );
  const displayStandalone =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  return navStandalone || displayStandalone || globalState.installed;
}

export function getPrimaryInstallCtaLabel(os: PlatformOs): string {
  switch (os) {
    case 'android':
      return 'INSTALL ON ANDROID';
    case 'ios':
      return 'ADD TO IPHONE';
    case 'macos':
      return 'ADD TO MAC DOCK';
    case 'windows':
      return 'INSTALL FOR WINDOWS';
    default:
      return 'INSTALL DESKTOP APP';
  }
}

export function usePwaInstall() {
  const [os] = useState<PlatformOs>(() => detectPlatformOs());
  const [browser] = useState<BrowserEngine>(() => detectBrowserEngine());
  const [isStandalone, setIsStandalone] = useState<boolean>(() => isRunningStandaloneOrNative());
  const [canPrompt, setCanPrompt] = useState<boolean>(() => Boolean(globalState.deferredPrompt));

  useEffect(() => {
    initGlobalPwaCapture();
    const sync = () => {
      setCanPrompt(Boolean(globalState.deferredPrompt));
      setIsStandalone(isRunningStandaloneOrNative());
    };
    listeners.add(sync);
    sync();

    const mql =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(display-mode: standalone)')
        : null;
    mql?.addEventListener?.('change', sync);
    return () => {
      listeners.delete(sync);
      mql?.removeEventListener?.('change', sync);
    };
  }, []);

  const promptInstall = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    const promptEv = globalState.deferredPrompt;
    if (!promptEv) return 'unavailable';
    try {
      await promptEv.prompt();
      const choice = await promptEv.userChoice;
      globalState.deferredPrompt = null;
      if (choice.outcome === 'accepted') {
        globalState.installed = true;
      }
      notifyAll();
      return choice.outcome;
    } catch {
      return 'unavailable';
    }
  }, []);

  return {
    os,
    browser,
    isStandalone,
    canPrompt,
    installLabel: getPrimaryInstallCtaLabel(os),
    promptInstall,
  };
}
