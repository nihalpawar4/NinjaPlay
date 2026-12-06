import React, { useEffect, useRef, useState } from 'react';
import { HeroId, PetId, ThemeId } from '../types/game';
import { getHeroMeta, getPetMeta } from '../data/catalog';
import { useParticleBurst } from './ParticleBurst';
import { sfx } from '../utils/sfx';

const THEME_LIGHTING: Record<
  ThemeId,
  {
    glow: string;
    ring: string;
    pedestalFilter: string;
    heroFilter: string;
  }
> = {
  'sunlit-courtyard': {
    glow: 'rgba(218, 179, 108, 0.24)',
    ring: '#D9A74A',
    pedestalFilter: 'drop-shadow(0 12px 20px rgba(0,0,0,0.62))',
    heroFilter: 'drop-shadow(0 10px 16px rgba(0,0,0,0.58))',
  },
  'emerald-jungle': {
    glow: 'rgba(16, 185, 129, 0.22)',
    ring: '#34D399',
    pedestalFilter:
      'hue-rotate(12deg) saturate(1.1) brightness(0.95) drop-shadow(0 14px 20px rgba(2,44,34,0.72))',
    heroFilter:
      'saturate(1.04) brightness(0.97) drop-shadow(0 12px 18px rgba(0,0,0,0.62))',
  },
  'twilight-lanterns': {
    glow: 'rgba(251, 146, 60, 0.20)',
    ring: '#93C5FD',
    pedestalFilter:
      'brightness(0.78) contrast(1.08) hue-rotate(-14deg) saturate(0.86) drop-shadow(0 14px 22px rgba(7,12,28,0.82))',
    heroFilter:
      'brightness(0.9) contrast(1.04) drop-shadow(0 12px 20px rgba(0,0,0,0.74))',
  },
  'obsidian-stealth': {
    glow: 'rgba(218, 179, 108, 0.20)',
    ring: '#E5B84B',
    pedestalFilter:
      'grayscale(0.8) brightness(0.5) contrast(1.22) drop-shadow(0 14px 22px rgba(0,0,0,0.85))',
    heroFilter:
      'contrast(1.06) brightness(0.94) drop-shadow(0 12px 20px rgba(0,0,0,0.78))',
  },
};

/**
 * Interactive 360° Hand-Rotatable 3D Hero Turntable (reusable across Home Stage and Shop Preview)
 * Strictly NO flat 2D card-flip animations.
 */
export const HeroTurntable360: React.FC<{
  heroId: HeroId;
  heroFilter?: string;
  ringColor?: string;
  className?: string;
  imgClassName?: string;
  showGuideHint?: boolean;
}> = ({
  heroId,
  heroFilter = 'drop-shadow(0 10px 16px rgba(0,0,0,0.58))',
  ringColor = '#FBBF24',
  className = 'w-[172px]',
  imgClassName = 'w-full h-auto',
  showGuideHint = true,
}) => {
  const hero = getHeroMeta(heroId);
  const [angleDeg, setAngleDeg] = useState(0);
  const [dragging, setDragging] = useState(false);

  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    lastX: number;
    lastTime: number;
    velocity: number;
  }>({ active: false, pointerId: -1, lastX: 0, lastTime: 0, velocity: 0 });
  const rafRef = useRef<number | null>(null);

  // Preload all 8 angles cleanly
  useEffect(() => {
    setAngleDeg(0);
    hero.angles.forEach((frame) => {
      const img = new Image();
      img.src = frame.src;
    });
  }, [hero]);

  const stopInertia = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  useEffect(() => stopInertia, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    stopInertia();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      lastX: e.clientX,
      lastTime: performance.now(),
      velocity: 0,
    };
    setDragging(true);
    sfx.softTap();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active || dragRef.current.pointerId !== e.pointerId) return;
    const now = performance.now();
    const dx = e.clientX - dragRef.current.lastX;
    const dt = Math.max(8, now - dragRef.current.lastTime);
    const deltaDeg = dx * 1.35;
    dragRef.current.lastX = e.clientX;
    dragRef.current.lastTime = now;
    dragRef.current.velocity = (deltaDeg / dt) * 16;
    setAngleDeg((prev) => prev + deltaDeg);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active || dragRef.current.pointerId !== e.pointerId) return;
    dragRef.current.active = false;
    setDragging(false);

    let vel = Math.max(-18, Math.min(18, dragRef.current.velocity));
    if (Math.abs(vel) > 0.35) {
      const glide = () => {
        vel *= 0.91;
        if (Math.abs(vel) < 0.12) {
          rafRef.current = null;
          return;
        }
        setAngleDeg((prev) => prev + vel);
        rafRef.current = requestAnimationFrame(glide);
      };
      rafRef.current = requestAnimationFrame(glide);
    }
  };

  const normalized = ((angleDeg % 360) + 360) % 360;
  const frameIndex = Math.round(normalized / 45) % 8;
  const frame = hero.angles[frameIndex] ?? hero.angles[0];

  return (
    <div
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      role="slider"
      aria-label={`Rotate ${hero.name} 360 degrees`}
      aria-valuenow={Math.round(normalized)}
      aria-valuemin={0}
      aria-valuemax={360}
      className={`relative touch-none select-none cursor-grab active:cursor-grabbing ${className}`}
    >
      {/* Subtle 360° Curved Floor Guide beneath boots on pedestal deck */}
      {showGuideHint && (
        <svg
          viewBox="0 0 180 42"
          className={`pointer-events-none absolute -bottom-2 left-1/2 -translate-x-1/2 w-[72%] h-8 z-20 transition-opacity duration-200 ${
            dragging ? 'opacity-100' : 'opacity-65'
          }`}
          fill="none"
        >
          <path
            d="M18 16 C35 32 145 32 162 16"
            stroke={ringColor}
            strokeWidth={dragging ? '2.8' : '1.9'}
            strokeDasharray={dragging ? 'none' : '5 4'}
            strokeLinecap="round"
          />
          <polygon points="15,14 25,14 19,22" fill={ringColor} />
          <polygon points="165,14 155,14 161,22" fill={ringColor} />
        </svg>
      )}

      {/* Grounded contact shadow directly beneath Hero boots */}
      <div className="pointer-events-none absolute -bottom-1 left-1/2 -translate-x-1/2 w-[54%] h-4 rounded-full bg-black/65 blur-md z-0" />

      <div className={dragging ? 'relative z-10' : 'relative z-10 anim-ninja-idle'}>
        <img
          src={frame.src}
          alt={hero.name}
          draggable={false}
          className={`${imgClassName} select-none pointer-events-none transition-[filter] duration-300`}
          style={{
            filter: heroFilter,
            transform: frame.flipX ? 'scaleX(-1)' : undefined,
          }}
        />
      </div>
    </div>
  );
};

/**
 * Interactive Full-Body Natural 3D Pet with vertical parabolic hop on tap (NO FLIP).
 */
export const LiveNaturalPet: React.FC<{
  petId: PetId;
  heroFilter?: string;
  ringColor?: string;
  className?: string;
  imgClassName?: string;
}> = ({
  petId,
  heroFilter = 'drop-shadow(0 10px 14px rgba(0,0,0,0.58))',
  ringColor = '#FBBF24',
  className = 'w-[78px]',
  imgClassName = 'w-full h-auto',
}) => {
  const pet = getPetMeta(petId);
  const [jumping, setJumping] = useState(false);
  const { burst } = useParticleBurst();

  const handleJump = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (jumping) return;
    sfx.reward();
    setJumping(true);
    const rect = e.currentTarget.getBoundingClientRect();
    setTimeout(() => {
      burst(rect.left + rect.width * 0.5, rect.bottom - 12, 'gold', 22);
    }, 560);
    setTimeout(() => setJumping(false), 820);
  };

  return (
    <button
      type="button"
      onClick={handleJump}
      aria-label={`Tap ${pet.name} to jump`}
      className={`relative cursor-pointer focus:outline-none select-none ${className}`}
    >
      {/* Dynamic floor contact shadow that shrinks & softens proportionally while jumping */}
      <div
        className="pointer-events-none absolute -bottom-1 left-1/2 w-[66%] h-3 rounded-full bg-black/50 blur-md z-0"
        style={{
          transform: jumping ? 'translateX(-50%) scale(0.55)' : 'translateX(-50%) scale(1)',
          opacity: jumping ? 0.25 : 0.72,
          transition: 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1), opacity 340ms ease',
        }}
      />

      {/* Expanding stone dust ring on landing */}
      {jumping && (
        <div
          className="pointer-events-none absolute -bottom-1 inset-x-0 h-5 rounded-full border-2 anim-shockwave"
          style={{ borderColor: ringColor }}
        />
      )}
      <div className={jumping ? 'relative z-10 anim-pet-natural-jump' : 'relative z-10 anim-pet-natural-idle'}>
        <img
          src={pet.image}
          alt={pet.name}
          draggable={false}
          className={`${imgClassName} select-none pointer-events-none`}
          style={{ filter: heroFilter }}
        />
      </div>
    </button>
  );
};

/**
 * Home Hub Interactive 3D Hero Pedestal Stage:
 * - Zero circular pet badge on pedestal
 * - 360° hand-rotatable 3D Hero
 * - Lifelike full-body 3D Pet that jumps naturally on tap
 * - Interactive glowing 3D Treasure Chest
 */
export const HeroPedestalStage: React.FC<{
  heroId: HeroId;
  petId: PetId;
  activeTheme: ThemeId;
  onChestTap?: () => void;
}> = ({ heroId, petId, activeTheme, onChestTap }) => {
  const light = THEME_LIGHTING[activeTheme];
  const { burst } = useParticleBurst();

  return (
    <div className="relative flex flex-col items-center justify-end w-full h-full select-none pb-0.5">
      {/* Ambient Warm Pedestal Spotlight Behind Hero */}
      <div
        className="pointer-events-none absolute bottom-16 w-64 h-44 rounded-full blur-2xl opacity-55 transition-colors duration-500"
        style={{ background: `radial-gradient(circle, ${light.glow} 0%, transparent 72%)` }}
      />

      {/* Clean Interactive Hint Pill docked discreetly near top of center stage */}
      <div className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 z-30 px-2.5 py-0.5 rounded-full hud-panel border-amber-300/35 text-[9px] font-display font-black tracking-widest text-amber-200 whitespace-nowrap shadow">
        DRAG HERO 360&deg; &bull; TAP PET TO JUMP
      </div>

      {/* Carved Sunlit Stone Pedestal + Aligned Companion Baseline */}
      <div className="relative w-[clamp(216px,min(62vw,31dvh),268px)] flex items-end justify-center mt-5">
        {/* Crisp Carved Rim Shadow under Pedestal */}
        <div
          className="pointer-events-none absolute -bottom-1 inset-x-[4%] h-[18px] rounded-full border opacity-55 transition-colors duration-500"
          style={{
            borderColor: light.ring,
            boxShadow: '0 8px 18px rgba(0, 0, 0, 0.55)',
          }}
        />

        {/* Realistic 3D Carved Sunlit Stone Pedestal */}
        <img
          src="/art/pedestal-3d.png"
          alt="Carved stone pedestal"
          draggable={false}
          className="relative z-0 w-full h-auto select-none pointer-events-none transition-all duration-500"
          style={{ filter: light.pedestalFilter }}
        />

        {/* Unified Stone Top-Deck Baseline (exact ground contact across Pet, Hero, and Chest) */}
        <div className="absolute bottom-[89%] left-1/2 -translate-x-1/2 z-20 flex items-end justify-center">
          {/* Natural Full-Body 3D Pet anchored directly left beside Hero boots */}
          <div className="relative z-30 -mr-14 sm:-mr-16 shrink-0">
            <LiveNaturalPet
              petId={petId}
              heroFilter={light.heroFilter}
              ringColor={light.ring}
              className="w-auto block"
              imgClassName="h-[14.5dvh] max-h-[130px] min-h-[92px] w-auto object-contain translate-y-[4.4%]"
            />
          </div>

          {/* Bold 360° Hand-Rotatable 3D Hero centered on stone pedestal */}
          <div className="relative z-20 shrink-0">
            <HeroTurntable360
              heroId={heroId}
              heroFilter={light.heroFilter}
              ringColor={light.ring}
              className="w-auto"
              imgClassName="h-[36dvh] max-h-[325px] min-h-[220px] w-auto object-contain translate-y-[3.8%]"
            />
          </div>

          {/* Glowing 3D Treasure Chest anchored right beside Hero boots on same stone deck */}
          <button
            type="button"
            onClick={(e) => {
              sfx.chestOpen();
              const rect = e.currentTarget.getBoundingClientRect();
              burst(rect.left + rect.width * 0.5, rect.top + rect.height * 0.5, 'gold', 24);
              onChestTap?.();
            }}
            aria-label="Open rewards chest"
            className="relative z-30 -ml-14 sm:-ml-16 shrink-0 group cursor-pointer transition-transform hover:scale-105 active:scale-95 focus:outline-none"
          >
            <div className="pointer-events-none absolute -bottom-1 left-1/2 -translate-x-1/2 w-[82%] h-3 rounded-full bg-black/50 blur-md" />
            <img
              src="/art/chest-3d.png"
              alt="Treasure chest"
              draggable={false}
              className="relative h-[12dvh] max-h-[108px] min-h-[70px] w-auto object-contain select-none"
              style={{ filter: 'drop-shadow(0 8px 14px rgba(0,0,0,0.58))' }}
            />
          </button>
        </div>
      </div>
    </div>
  );
};
