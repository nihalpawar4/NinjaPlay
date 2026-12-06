import React from 'react';
import { AvatarId, HeroId, PetId, ThemeId } from '../../types/game';
import { HeroPedestalStage } from '../../components/HeroPedestalStage';

/**
 * Backward-compatible wrapper exporting NinjaHeroStage backed by HeroPedestalStage
 */
export const NinjaHeroStage: React.FC<{
  companionId?: AvatarId;
  heroId?: HeroId;
  petId?: PetId;
  activeTheme: ThemeId;
  onChestTap?: () => void;
}> = ({ heroId = 'kaze', petId = 'rabbit', activeTheme, onChestTap }) => (
  <HeroPedestalStage
    heroId={heroId}
    petId={petId}
    activeTheme={activeTheme}
    onChestTap={onChestTap}
  />
);
