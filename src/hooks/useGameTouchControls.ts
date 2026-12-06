import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

export type GameControlMode = 'touch' | 'classic';

const CONTROL_MODE_STORAGE_KEY = 'ninjaplay_control_mode';
const controlModeListeners = new Set<() => void>();

export function getControlModePreference(): GameControlMode {
  if (typeof window === 'undefined') return 'touch';
  try {
    const raw = window.localStorage.getItem(CONTROL_MODE_STORAGE_KEY);
    return raw === 'classic' ? 'classic' : 'touch';
  } catch {
    return 'touch';
  }
}

export function setControlModePreference(mode: GameControlMode): void {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(CONTROL_MODE_STORAGE_KEY, mode);
    } catch {
      // ignore storage errors
    }
  }
  controlModeListeners.forEach((cb) => cb());
}

export function useControlModePreference(): [GameControlMode, (mode: GameControlMode) => void] {
  const [mode, setMode] = useState<GameControlMode>(() => getControlModePreference());

  useEffect(() => {
    const sync = () => setMode(getControlModePreference());
    controlModeListeners.add(sync);
    return () => {
      controlModeListeners.delete(sync);
    };
  }, []);

  const update = useCallback((next: GameControlMode) => {
    setControlModePreference(next);
  }, []);

  return [mode, update];
}

export function isHudControlTarget(target: EventTarget | null): boolean {
  if (!target) return false;
  const candidate = target as { closest?: (selector: string) => unknown };
  if (typeof candidate.closest === 'function') {
    return Boolean(candidate.closest('[data-hud-control]'));
  }
  return false;
}

export interface TouchRingState {
  active: boolean;
  originX: number;
  originY: number;
  offsetX: number;
  offsetY: number;
}

const INITIAL_RING_STATE: TouchRingState = {
  active: false,
  originX: 0,
  originY: 0,
  offsetX: 0,
  offsetY: 0,
};

export interface TouchStartInfo {
  clientX: number;
  clientY: number;
  relX: number;
  relY: number;
  rect: DOMRect;
  pointerType: string;
  pointerId: number;
}

export interface TouchMoveInfo {
  clientX: number;
  clientY: number;
  dx: number;
  dy: number;
  stepDx: number;
  stepDy: number;
  originX: number;
  originY: number;
  rect: DOMRect;
  pointerId: number;
}

export interface TouchEndInfo {
  clientX: number;
  clientY: number;
  dx: number;
  dy: number;
  maxMovedPx: number;
  durationMs: number;
  rect: DOMRect;
  cancelled: boolean;
  pointerId: number;
}

export interface GameTouchControlsOptions {
  disabled?: boolean;
  maxRadius?: number;
  recenterDistance?: number;
  showRing?: boolean;
  classifyPointer?: (relX: number, relY: number, pointerId: number) => 'primary' | 'secondary';
  onAnyInput?: () => void;
  onPrimaryStart?: (info: TouchStartInfo) => void;
  onPrimaryMove?: (info: TouchMoveInfo) => void;
  onPrimaryEnd?: (info: TouchEndInfo) => void;
  onSecondaryDown?: (info: TouchStartInfo) => void;
  onSecondaryEnd?: (info: { pointerId: number; cancelled: boolean }) => void;
  onDoubleTap?: (info: TouchStartInfo) => void;
}

interface ActivePrimaryTrack {
  pointerId: number;
  originClientX: number;
  originClientY: number;
  lastClientX: number;
  lastClientY: number;
  startedAt: number;
  maxMovedPx: number;
  justDoubleTapped: boolean;
}

export function useGameTouchControls<T extends HTMLElement = HTMLDivElement>(
  options: GameTouchControlsOptions
) {
  const viewportRef = useRef<T | null>(null);
  const optsRef = useRef(options);
  optsRef.current = options;

  const [ring, setRing] = useState<TouchRingState>(INITIAL_RING_STATE);
  const primaryRef = useRef<ActivePrimaryTrack | null>(null);
  const secondaryIdsRef = useRef<Set<number>>(new Set());
  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null);

  const resetPointers = useCallback(() => {
    primaryRef.current = null;
    secondaryIdsRef.current.clear();
    setRing((prev) => (prev.active ? { ...prev, active: false, offsetX: 0, offsetY: 0 } : prev));
  }, []);

  useEffect(() => {
    if (options.disabled) {
      resetPointers();
    }
  }, [options.disabled, resetPointers]);

  useEffect(() => resetPointers, [resetPointers]);

  const onPointerDown = useCallback((e: React.PointerEvent<T>) => {
    if (isHudControlTarget(e.target)) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    const opts = optsRef.current;
    if (opts.disabled) return;
    opts.onAnyInput?.();

    const rect = e.currentTarget.getBoundingClientRect();
    const localX = e.clientX - rect.left;
    const localY = e.clientY - rect.top;
    const relX = localX / Math.max(1, rect.width);
    const relY = localY / Math.max(1, rect.height);
    const info: TouchStartInfo = {
      clientX: e.clientX,
      clientY: e.clientY,
      relX,
      relY,
      rect,
      pointerType: e.pointerType || 'touch',
      pointerId: e.pointerId,
    };

    const role = opts.classifyPointer
      ? opts.classifyPointer(relX, relY, e.pointerId)
      : primaryRef.current
      ? 'secondary'
      : 'primary';

    if (role === 'primary') {
      if (primaryRef.current && primaryRef.current.pointerId !== e.pointerId) {
        return;
      }

      const now = Date.now();
      let triggeredDoubleTap = false;
      if (
        lastTapRef.current &&
        now - lastTapRef.current.time <= 280 &&
        Math.hypot(e.clientX - lastTapRef.current.x, e.clientY - lastTapRef.current.y) <= 34
      ) {
        triggeredDoubleTap = true;
        lastTapRef.current = null;
        opts.onDoubleTap?.(info);
      }

      primaryRef.current = {
        pointerId: e.pointerId,
        originClientX: e.clientX,
        originClientY: e.clientY,
        lastClientX: e.clientX,
        lastClientY: e.clientY,
        startedAt: now,
        maxMovedPx: 0,
        justDoubleTapped: triggeredDoubleTap,
      };

      if (opts.showRing !== false) {
        setRing({
          active: true,
          originX: localX,
          originY: localY,
          offsetX: 0,
          offsetY: 0,
        });
      }

      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore synthetic capture issues
      }

      opts.onPrimaryStart?.(info);
      return;
    }

    if (!secondaryIdsRef.current.has(e.pointerId)) {
      secondaryIdsRef.current.add(e.pointerId);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore synthetic capture issues
      }
      opts.onSecondaryDown?.(info);
    }
  }, []);

  const onPointerMove = useCallback((e: React.PointerEvent<T>) => {
    const track = primaryRef.current;
    if (!track || track.pointerId !== e.pointerId) return;

    const opts = optsRef.current;
    if (opts.disabled) return;

    const stepDx = e.clientX - track.lastClientX;
    const stepDy = e.clientY - track.lastClientY;
    track.lastClientX = e.clientX;
    track.lastClientY = e.clientY;

    let dx = e.clientX - track.originClientX;
    let dy = e.clientY - track.originClientY;
    let dist = Math.hypot(dx, dy);
    if (dist > track.maxMovedPx) {
      track.maxMovedPx = dist;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const recenterDistance = opts.recenterDistance;
    if (recenterDistance && dist > recenterDistance) {
      const ratio = (dist - recenterDistance) / dist;
      track.originClientX += dx * ratio;
      track.originClientY += dy * ratio;
      dx = e.clientX - track.originClientX;
      dy = e.clientY - track.originClientY;
      dist = recenterDistance;
    }

    const maxRadius = opts.maxRadius ?? 16;
    const clampedR = dist > 0 ? Math.min(maxRadius, dist) / dist : 0;
    const offsetX = dist > 0 ? dx * clampedR : 0;
    const offsetY = dist > 0 ? dy * clampedR : 0;

    if (opts.showRing !== false) {
      setRing({
        active: true,
        originX: track.originClientX - rect.left,
        originY: track.originClientY - rect.top,
        offsetX,
        offsetY,
      });
    }

    opts.onPrimaryMove?.({
      clientX: e.clientX,
      clientY: e.clientY,
      dx,
      dy,
      stepDx,
      stepDy,
      originX: track.originClientX,
      originY: track.originClientY,
      rect,
      pointerId: e.pointerId,
    });
  }, []);

  const finishPointer = useCallback((e: React.PointerEvent<T>, cancelled: boolean) => {
    const opts = optsRef.current;
    const track = primaryRef.current;
    if (track && track.pointerId === e.pointerId) {
      const rect = e.currentTarget.getBoundingClientRect();
      const dx = e.clientX - track.originClientX;
      const dy = e.clientY - track.originClientY;
      const durationMs = Date.now() - track.startedAt;

      if (!cancelled && !track.justDoubleTapped && track.maxMovedPx <= 14 && durationMs <= 240) {
        lastTapRef.current = { time: Date.now(), x: e.clientX, y: e.clientY };
      }

      primaryRef.current = null;
      setRing((prev) => (prev.active ? { ...prev, active: false, offsetX: 0, offsetY: 0 } : prev));
      try {
        if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }

      opts.onPrimaryEnd?.({
        clientX: e.clientX,
        clientY: e.clientY,
        dx,
        dy,
        maxMovedPx: track.maxMovedPx,
        durationMs,
        rect,
        cancelled,
        pointerId: e.pointerId,
      });
      return;
    }

    if (secondaryIdsRef.current.has(e.pointerId)) {
      secondaryIdsRef.current.delete(e.pointerId);
      try {
        if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
      opts.onSecondaryEnd?.({ pointerId: e.pointerId, cancelled });
    }
  }, []);

  const onPointerUp = useCallback((e: React.PointerEvent<T>) => {
    finishPointer(e, false);
  }, [finishPointer]);

  const onPointerCancel = useCallback((e: React.PointerEvent<T>) => {
    finishPointer(e, true);
  }, [finishPointer]);

  const handlers = useMemo(
    () => ({
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
    }),
    [onPointerDown, onPointerMove, onPointerUp, onPointerCancel]
  );

  return {
    viewportRef,
    ring,
    handlers,
    resetPointers,
  };
}

export function useAutoFadeControlHint(triggerKey: string | number, enabled = true) {
  const [visible, setVisible] = useState<boolean>(enabled);

  useEffect(() => {
    if (!enabled) {
      setVisible(false);
      return;
    }
    setVisible(true);
    const timer = window.setTimeout(() => {
      setVisible(false);
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [triggerKey, enabled]);

  const dismissHint = useCallback(() => {
    setVisible((prev) => (prev ? false : prev));
  }, []);

  return { visible, dismissHint };
}

export const FloatingTouchRing: React.FC<{ ring: TouchRingState }> = ({ ring }) =>
  React.createElement(
    'div',
    {
      'aria-hidden': 'true',
      className: `pointer-events-none absolute z-[25] w-12 h-12 -translate-x-1/2 -translate-y-1/2 rounded-full border-[1.5px] border-[#DAB36C]/80 bg-[#0D121B]/72 flex items-center justify-center transition-opacity duration-150 ${
        ring.active ? 'opacity-100 scale-100' : 'opacity-0 scale-95'
      }`,
      style: {
        left: `${ring.originX}px`,
        top: `${ring.originY}px`,
        boxShadow: '0 6px 14px rgba(0, 0, 0, 0.45)',
      },
    },
    React.createElement('div', {
      className:
        'w-5 h-5 rounded-full border border-[#F4D284]/75 bg-gradient-to-b from-[#E7C274] to-[#A47228]',
      style: {
        transform: `translate(${ring.offsetX}px, ${ring.offsetY}px)`,
      },
    })
  );

export const TouchControlHint: React.FC<{
  text: string;
  visible: boolean;
  className?: string;
}> = ({ text, visible, className = 'bottom-[max(14px,env(safe-area-inset-bottom))]' }) =>
  React.createElement(
    'div',
    {
      'aria-hidden': !visible,
      className: `pointer-events-none absolute inset-x-0 z-20 flex justify-center px-4 transition-opacity duration-300 ${className} ${
        visible ? 'opacity-100' : 'opacity-0'
      }`,
    },
    React.createElement(
      'div',
      {
        className:
          'rounded-full bg-[#0E131D]/90 border border-[#DAB36C]/50 px-3.5 py-1 shadow-[0_6px_16px_rgba(0,0,0,0.55)]',
      },
      React.createElement(
        'span',
        {
          className:
            'font-display font-bold text-[10.5px] tracking-[0.12em] text-[#F4D284] uppercase whitespace-nowrap',
        },
        text
      )
    )
  );
