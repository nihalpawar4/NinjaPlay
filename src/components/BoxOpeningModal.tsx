import React from 'react';
import { BoxRewardResult, BoxTier, PlayerProgress } from '../types/game';
import { FramelessUnboxingStage } from './FramelessUnboxingStage';
import { backend } from '../services/backend';

/**
 * Backward-compatible wrapper delegating cleanly to the 2026 FramelessUnboxingStage (zero shakes/boxes).
 */
export const BoxOpeningModal: React.FC<{
  tier: BoxTier;
  result: BoxRewardResult;
  progress?: PlayerProgress;
  autoOpen?: boolean;
  onClose: () => void;
}> = ({ tier, result, progress, autoOpen = false, onClose }) => {
  const effectiveProgress = progress ?? backend.loadLocalProgress();
  return (
    <FramelessUnboxingStage
      tier={tier}
      result={result}
      progress={effectiveProgress}
      autoOpen={autoOpen}
      onClose={onClose}
    />
  );
};
