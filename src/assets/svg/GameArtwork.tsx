import React from 'react';
import { GameId } from '../../types/game';
import { AvatarSvg } from './AnimalAvatars';

const CARD_ART_PATHS: Record<GameId, string> = {
  monsoonlane: '/art/card-monsoon.jpg',
  bingo25: '/art/card-bingo.jpg',
  marblerush: '/art/card-marble.jpg',
  stackstorm: '/art/card-stack.jpg',
  glowtrails: '/art/card-glow.jpg',
};

/**
 * High-craft 3D game artwork cards with crisp miniature companion overlays for Bingo 25.
 */
export const GameArtwork: React.FC<{
  gameId: GameId;
  className?: string;
  wide?: boolean;
  compact?: boolean;
}> = ({ gameId, className = 'w-full h-full', compact = false }) => {
  return (
    <div className={`relative overflow-hidden bg-slate-900 ${className}`}>
      <img
        src={CARD_ART_PATHS[gameId]}
        alt=""
        className="w-full h-full object-cover object-center"
        loading="eager"
      />

      {/* Extra miniature animal tokens on Bingo 25 card matching SS2 */}
      {gameId === 'bingo25' && !compact && (
        <div className="pointer-events-none absolute right-2 top-5 flex flex-col gap-1">
          <div className="w-6 h-6 rounded-full border border-amber-300 overflow-hidden shadow-md">
            <AvatarSvg avatarId="bear" />
          </div>
          <div className="w-6 h-6 rounded-full border border-sky-300 overflow-hidden shadow-md -ml-2">
            <AvatarSvg avatarId="rabbit" />
          </div>
          <div className="w-6 h-6 rounded-full border border-lime-300 overflow-hidden shadow-md">
            <AvatarSvg avatarId="cat" />
          </div>
        </div>
      )}

      {/* Glossy top inner sheen */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-1/3 bg-gradient-to-b from-white/15 to-transparent" />
    </div>
  );
};
