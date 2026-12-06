import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { GameId } from '../types/game';
import {
  GAME_INSTRUCTIONS,
  TutorialDiagramId,
  markTutorialSeen,
} from '../data/gameInstructions';
import { NinjaPlayLogo } from '../assets/svg/BrandAndIcons';
import { useControlModePreference } from '../hooks/useGameTouchControls';
import { sfx } from '../utils/sfx';

export const HelpGuideButton: React.FC<{
  onClick: () => void;
  sizeClass?: string;
  ariaLabel?: string;
}> = ({ onClick, sizeClass = 'w-8 h-8 text-sm', ariaLabel = 'How to play' }) => (
  <button
    type="button"
    data-hud-control="true"
    onClick={(e) => {
      e.stopPropagation();
      sfx.click();
      onClick();
    }}
    aria-label={ariaLabel}
    className={`rounded-full bg-gradient-to-b from-[#4B3926] via-[#2A1F14] to-[#140E08] border border-[#D9A74A]/80 text-[#FDE68A] font-display font-black leading-none flex items-center justify-center shadow-[0_3px_10px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(254,240,138,0.35)] hover:border-amber-200 active:scale-95 transition shrink-0 ${sizeClass}`}
  >
    ?
  </button>
);

const StepDiagramSvg: React.FC<{ diagram: TutorialDiagramId }> = ({ diagram }) => {
  switch (diagram) {
    case 'glow_loop':
      return (
        <svg viewBox="0 0 84 68" className="w-[74px] h-[60px] shrink-0" fill="none" aria-hidden="true">
          <path
            d="M42 22 C66 20, 74 36, 56 46 C44 52, 34 48, 34 38"
            stroke="#34D399"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <rect x="14" y="34" width="28" height="18" rx="4" transform="rotate(-12 14 34)" fill="#0F2D27" stroke="#D9A74A" strokeWidth="2" />
          <line x1="29" y1="38" x2="29" y2="20" stroke="#A7F3D0" strokeWidth="3.2" strokeLinecap="round" />
          <circle cx="29" cy="17" r="6.5" fill="#10B981" stroke="#FEF08A" strokeWidth="1.6" />
          <circle cx="27" cy="15" r="2" fill="#ECFDF5" opacity="0.85" />
        </svg>
      );

    case 'glow_cut':
      return (
        <svg viewBox="0 0 84 68" className="w-[74px] h-[60px] shrink-0" fill="none" aria-hidden="true">
          <path d="M16 52 L68 18" stroke="#F59E0B" strokeWidth="4.5" strokeLinecap="round" opacity="0.85" />
          <path d="M18 16 L66 52" stroke="#34D399" strokeWidth="5" strokeLinecap="round" />
          <circle cx="42" cy="35" r="7" fill="#FEF08A" opacity="0.25" />
          <circle cx="42" cy="35" r="3" fill="#FFFBEB" />
          <circle cx="52" cy="41" r="1.8" fill="#6EE7B7" />
          <circle cx="34" cy="42" r="1.8" fill="#FDE047" />
        </svg>
      );

    case 'glow_dash':
      return (
        <svg viewBox="0 0 84 68" className="w-[74px] h-[60px] shrink-0" fill="none" aria-hidden="true">
          <path d="M14 20 C24 14, 42 14, 46 22 C49 29, 20 27, 22 36 C24 44, 44 43, 38 52 C34 57, 25 56, 28 60" stroke="#FACC15" strokeWidth="3" strokeLinecap="round" />
          <path d="M20 24 C29 20, 41 21, 39 27 C37 32, 24 31, 27 38 C29 44, 38 44, 32 52" stroke="#FEF08A" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M54 19 L62 27 L70 19" stroke="#FDE047" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M54 29 L62 37 L70 29" stroke="#F59E0B" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
          <text x="62" y="54" textAnchor="middle" fill="#FDE68A" fontSize="10" fontWeight="900" fontFamily="Barlow Condensed, sans-serif">
            DASH
          </text>
        </svg>
      );

    case 'bingo_tap':
      return (
        <svg viewBox="0 0 84 68" className="w-[74px] h-[60px] shrink-0" fill="none" aria-hidden="true">
          {[0, 1, 2].map((row) =>
            [0, 1, 2].map((col) => {
              const x = 16 + col * 18;
              const y = 10 + row * 16;
              const active = row === 1 && col === 1;
              return (
                <rect
                  key={`${row}-${col}`}
                  x={x}
                  y={y}
                  width="14"
                  height="13"
                  rx="3"
                  fill={active ? '#10B981' : '#1E293B'}
                  stroke={active ? '#FEF08A' : '#C6933E'}
                  strokeWidth={active ? '1.8' : '1.1'}
                />
              );
            })
          )}
          <circle cx="41" cy="32.5" r="3" fill="#FFFBEB" />
          <path d="M47 39 L58 51" stroke="#FDE047" strokeWidth="3" strokeLinecap="round" />
          <circle cx="58" cy="51" r="4.5" fill="#F59E0B" stroke="#FEF08A" strokeWidth="1.2" />
        </svg>
      );

    case 'bingo_lines':
      return (
        <svg viewBox="0 0 84 68" className="w-[74px] h-[60px] shrink-0" fill="none" aria-hidden="true">
          {[0, 1, 2].map((row) =>
            [0, 1, 2].map((col) => {
              const x = 16 + col * 18;
              const y = 10 + row * 16;
              const diag = row === col;
              return (
                <rect
                  key={`${row}-${col}`}
                  x={x}
                  y={y}
                  width="14"
                  height="13"
                  rx="3"
                  fill={diag ? '#B45309' : '#162032'}
                  stroke={diag ? '#FDE047' : '#475569'}
                  strokeWidth="1.2"
                />
              );
            })
          )}
          <line x1="19" y1="13" x2="64" y2="52" stroke="#FEF08A" strokeWidth="3.5" strokeLinecap="round" />
          <line x1="19" y1="13" x2="64" y2="52" stroke="#10B981" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );

    case 'bingo_twists':
      return (
        <svg viewBox="0 0 84 68" className="w-[74px] h-[60px] shrink-0" fill="none" aria-hidden="true">
          <polygon points="28,16 39,28 28,46 17,28" fill="#10B981" stroke="#A7F3D0" strokeWidth="1.6" />
          <polygon points="28,18 35,28 28,31 21,28" fill="#ECFDF5" opacity="0.45" />
          <rect x="44" y="29" width="22" height="19" rx="4" fill="#2A1D12" stroke="#FBBF24" strokeWidth="1.8" />
          <path d="M49 29 V23 C49 19, 61 19, 61 23 V29" stroke="#FDE047" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="55" cy="38" r="2.5" fill="#FDE047" />
        </svg>
      );

    case 'stack_drop':
      return (
        <svg viewBox="0 0 84 68" className="w-[74px] h-[60px] shrink-0" fill="none" aria-hidden="true">
          <rect x="27" y="10" width="30" height="12" rx="2.5" fill="#F59E0B" stroke="#FEF08A" strokeWidth="1.5" />
          <path d="M42 25 L42 35 M37 31 L42 36 L47 31" stroke="#34D399" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="20" y="40" width="44" height="9" rx="2.5" fill="#1E293B" stroke="#C6933E" strokeWidth="1.5" />
          <polygon points="42,50 32,60 52,60" fill="#92400E" stroke="#FDE047" strokeWidth="1.2" />
        </svg>
      );

    case 'stack_seesaw':
      return (
        <svg viewBox="0 0 84 68" className="w-[74px] h-[60px] shrink-0" fill="none" aria-hidden="true">
          <path d="M12 18 H34 C38 18, 38 12, 32 12" stroke="#38BDF8" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M18 26 H44" stroke="#7DD3FC" strokeWidth="1.8" strokeLinecap="round" />
          <g transform="rotate(-7 42 44)">
            <rect x="14" y="40" width="56" height="8" rx="3" fill="#B45309" stroke="#FEF08A" strokeWidth="1.4" />
            <rect x="20" y="30" width="13" height="10" rx="2" fill="#10B981" stroke="#A7F3D0" strokeWidth="1.2" />
            <rect x="51" y="30" width="13" height="10" rx="2" fill="#F59E0B" stroke="#FEF08A" strokeWidth="1.2" />
          </g>
          <polygon points="42,48 34,59 50,59" fill="#475569" stroke="#C6933E" strokeWidth="1.3" />
        </svg>
      );

    case 'stack_goal':
      return (
        <svg viewBox="0 0 84 68" className="w-[74px] h-[60px] shrink-0" fill="none" aria-hidden="true">
          <line x1="12" y1="22" x2="72" y2="22" stroke="#34D399" strokeWidth="2" strokeDasharray="4 3" />
          <rect x="30" y="16" width="24" height="12" rx="2.5" fill="#10B981" stroke="#ECFDF5" strokeWidth="1.4" />
          <rect x="26" y="30" width="32" height="12" rx="2.5" fill="#D97706" stroke="#FEF08A" strokeWidth="1.4" />
          <rect x="22" y="44" width="40" height="12" rx="2.5" fill="#92400E" stroke="#FBBF24" strokeWidth="1.4" />
          <circle cx="64" cy="14" r="6" fill="#065F46" stroke="#34D399" strokeWidth="1.6" />
          <path d="M61 14 L63 16 L67 12" stroke="#ECFDF5" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'monsoon_hop':
      return (
        <svg viewBox="0 0 84 68" className="w-[74px] h-[60px] shrink-0" fill="none" aria-hidden="true">
          <ellipse cx="22" cy="48" rx="11" ry="6" fill="#1E293B" stroke="#C6933E" strokeWidth="1.5" />
          <ellipse cx="62" cy="48" rx="11" ry="6" fill="#10B981" stroke="#A7F3D0" strokeWidth="1.5" />
          <path d="M22 41 C28 16, 56 16, 62 40" stroke="#FDE047" strokeWidth="2.6" strokeDasharray="4 3" strokeLinecap="round" />
          <path d="M58 36 L62 41 L66 36" stroke="#FDE047" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'monsoon_gust':
      return (
        <svg viewBox="0 0 84 68" className="w-[74px] h-[60px] shrink-0" fill="none" aria-hidden="true">
          <polygon points="42,10 62,28 42,46 22,28" fill="#D97706" stroke="#FEF08A" strokeWidth="1.8" />
          <path d="M42 46 C44 53, 36 57, 38 62" stroke="#34D399" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M12 22 H26 M58 34 H72" stroke="#6EE7B7" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case 'monsoon_finish':
      return (
        <svg viewBox="0 0 84 68" className="w-[74px] h-[60px] shrink-0" fill="none" aria-hidden="true">
          <path d="M22 54 V16 H62 V38 H22" stroke="#C6933E" strokeWidth="2.4" fill="#172030" />
          <polygon points="42,20 45,26 51,27 46,31 48,37 42,34 36,37 38,31 33,27 39,26" fill="#FDE047" />
        </svg>
      );

    case 'marble_flick':
      return (
        <svg viewBox="0 0 84 68" className="w-[74px] h-[60px] shrink-0" fill="none" aria-hidden="true">
          <circle cx="26" cy="46" r="10" fill="#10B981" stroke="#A7F3D0" strokeWidth="2" />
          <circle cx="23" cy="43" r="3" fill="#ECFDF5" opacity="0.8" />
          <path d="M35 39 L62 18" stroke="#FDE047" strokeWidth="2.6" strokeDasharray="4 3" strokeLinecap="round" />
          <path d="M55 18 L63 17 L61 25" stroke="#FDE047" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'marble_knock':
      return (
        <svg viewBox="0 0 84 68" className="w-[74px] h-[60px] shrink-0" fill="none" aria-hidden="true">
          <circle cx="30" cy="38" r="10" fill="#10B981" stroke="#A7F3D0" strokeWidth="1.8" />
          <circle cx="54" cy="30" r="10" fill="#F43F5E" stroke="#FECDD3" strokeWidth="1.8" />
          <path d="M42 22 L40 28 M46 25 L43 31" stroke="#FEF08A" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M62 24 L72 18" stroke="#FDE047" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case 'marble_ring':
      return (
        <svg viewBox="0 0 84 68" className="w-[74px] h-[60px] shrink-0" fill="none" aria-hidden="true">
          <circle cx="42" cy="34" r="22" stroke="#C6933E" strokeWidth="2.2" fill="#0F172A" />
          <circle cx="42" cy="34" r="13" stroke="#34D399" strokeWidth="1.8" strokeDasharray="4 2" />
          <circle cx="42" cy="34" r="6" fill="#F59E0B" stroke="#FEF08A" strokeWidth="1.4" />
        </svg>
      );
  }
};

export const HowToPlayModal: React.FC<{
  gameId: GameId;
  onClose: () => void;
  titleOverride?: string;
  soundMuted?: boolean;
  onToggleSound?: () => void;
  onExitMatch?: () => void;
}> = ({ gameId, onClose, titleOverride, soundMuted, onToggleSound, onExitMatch }) => {
  const guide = GAME_INSTRUCTIONS[gameId] ?? GAME_INSTRUCTIONS.bingo25;
  const [controlMode, setControlMode] = useControlModePreference();

  const handleClose = () => {
    markTutorialSeen(gameId);
    sfx.click();
    onClose();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameId]);

  const modalNode = (
    <div className="pointer-events-auto fixed inset-0 z-[90] max-w-[430px] w-full mx-auto flex flex-col justify-between px-4 pt-[max(22px,env(safe-area-inset-top))] pb-[max(20px,env(safe-area-inset-bottom))] select-none overflow-hidden">
      {/* Dark Frosted Blurred Backdrop */}
      <div
        onClick={handleClose}
        className="absolute inset-0 bg-[#050811]/82 backdrop-blur-md"
      />

      {/* Center Dark-Frosted Gold-Rimmed Card */}
      <div
        data-hud-control="true"
        className="relative z-10 flex-1 min-h-0 flex items-center justify-center"
      >
        <div className="relative w-full rounded-3xl bg-[#101824]/95 backdrop-blur-xl border-[1.5px] border-[#C6933E]/75 shadow-[0_24px_64px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(253,224,71,0.3)] px-3.5 pt-8 pb-4 anim-spatial-title">
          {/* Overlapping Square Top NinjaPlay Logo Emblem */}
          <div className="absolute -top-6 left-1/2 -translate-x-1/2 w-12 h-12 rounded-2xl p-1 bg-[#141C2A] border border-[#D9A74A]/85 shadow-[0_8px_20px_rgba(0,0,0,0.75)] flex items-center justify-center">
            <NinjaPlayLogo className="w-full h-full rounded-xl" />
          </div>

          {/* Floating Corner X Dismiss Button */}
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close How to Play"
            className="absolute -top-3.5 -right-2.5 w-10 h-10 rounded-full bg-gradient-to-b from-[#4B3926] via-[#271C11] to-[#120D08] border-2 border-[#D9A74A] text-[#FEF08A] font-display font-black text-lg leading-none flex items-center justify-center shadow-[0_6px_16px_rgba(0,0,0,0.8)] hover:border-amber-200 active:scale-95 transition"
          >
            X
          </button>

          {/* Header Title & Game Pill */}
          <div className="text-center mb-3.5">
            <h2 className="font-display font-black text-[34px] leading-none tracking-wide text-embossed-gold uppercase">
              {titleOverride ?? 'HOW TO PLAY'}
            </h2>
            <div className="mt-2 inline-flex items-center px-5 py-1 rounded-full bg-[#1C2535]/95 border border-[#C6933E]/65 shadow-inner">
              <span className="font-display font-black text-sm tracking-widest text-amber-100 uppercase">
                {guide.badgeLabel}
              </span>
            </div>
          </div>

          {/* 3 Visual Numbered Step Cards */}
          <div className="space-y-2.5">
            {guide.steps.map((step) => (
              <div
                key={step.num}
                className="relative rounded-2xl bg-[#1A2433]/90 border border-white/12 px-3 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] flex items-center gap-2.5"
              >
                <span className="self-start font-display font-extrabold text-sm tracking-wider text-slate-300/75 leading-none pt-0.5 tabular-nums">
                  {step.num}
                </span>

                <StepDiagramSvg diagram={step.diagram} />

                <div className="min-w-0 flex-1">
                  <h3 className="font-display font-black text-base leading-tight tracking-wide text-[#FDE68A] uppercase">
                    {step.title}
                  </h3>
                  <p className="mt-0.5 text-[11.5px] font-semibold leading-snug text-slate-200/90">
                    {step.description}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* Controls Scheme & Quick Match Utilities */}
          {gameId !== 'bingo25' && (
            <div className="mt-2.5 rounded-2xl bg-[#141C29]/95 border border-[#C6933E]/35 p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-extrabold tracking-widest text-[#FDE68A] uppercase">
                  Controls
                </span>
                <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-950/90 p-0.5 border border-white/10">
                  <button
                    type="button"
                    onClick={() => {
                      sfx.click();
                      setControlMode('touch');
                    }}
                    className={`px-2 py-1 rounded-lg text-[10px] font-extrabold transition ${
                      controlMode === 'touch'
                        ? 'bg-[#DAB36C] text-[#1A1205]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Full-Screen Touch (Default)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      sfx.click();
                      setControlMode('classic');
                    }}
                    className={`px-2 py-1 rounded-lg text-[10px] font-extrabold transition ${
                      controlMode === 'classic'
                        ? 'bg-[#DAB36C] text-[#1A1205]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Classic Arrow Buttons
                  </button>
                </div>
              </div>
              {(onToggleSound || onExitMatch) && (
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
                  {onToggleSound && (
                    <button
                      type="button"
                      onClick={() => onToggleSound()}
                      className="px-2.5 py-1 rounded-lg bg-slate-900 border border-white/15 text-[10px] font-extrabold text-amber-100 hover:border-amber-300/60"
                    >
                      Sound: {soundMuted ? 'MUTED' : 'ON'}
                    </button>
                  )}
                  {onExitMatch && (
                    <button
                      type="button"
                      onClick={() => {
                        sfx.click();
                        onClose();
                        onExitMatch();
                      }}
                      className="ml-auto px-2.5 py-1 rounded-lg bg-rose-950/75 border border-rose-500/40 text-[10px] font-extrabold text-rose-200 hover:border-rose-400"
                    >
                      EXIT MATCH
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Ornamental Divider & GOT IT • PLAY CTA */}
      <div className="relative z-10 shrink-0 pt-3 space-y-2.5">
        <div className="flex items-center justify-center gap-2 px-6 opacity-80">
          <div className="h-[1px] flex-1 bg-gradient-to-r from-transparent to-[#D9A74A]/80" />
          <span className="w-2.5 h-2.5 rotate-45 border border-[#FDE047] bg-[#B45309]" />
          <div className="h-[1px] flex-1 bg-gradient-to-l from-transparent to-[#D9A74A]/80" />
        </div>

        <div className="cta-aura-wrap max-w-[290px] mx-auto">
          <button
            type="button"
            onClick={handleClose}
            className="btn-gold-glow w-full py-3.5 rounded-2xl text-xl tracking-wider"
          >
            {guide.ctaLabel}
          </button>
        </div>
      </div>
    </div>
  );

  const portalRoot = typeof document !== 'undefined' ? document.body : null;
  if (portalRoot) {
    return createPortal(modalNode, portalRoot);
  }
  return modalNode;
};
