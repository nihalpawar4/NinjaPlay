import React, { createContext, useCallback, useContext, useEffect, useRef } from 'react';
import { HeroId, PetId, PlayerProgress, ThemeId } from '../types/game';
import { getHeroMeta, getPetMeta } from '../data/catalog';
import { THEME_CATALOG } from '../theme/ThemeProvider';
import { auth } from '../firebase/firebaseConfig';
import { syncLeaderboardEntry } from '../services/rtdbService';
import {
  isWelcomeTrialActive,
  normalizePermanentHeroes,
  normalizePermanentPets,
  normalizePermanentThemes,
} from '../services/playPassService';
import { sfx } from '../utils/sfx';
import {
  FlyingGemVariant,
  GemFlightOptions,
  useFlyingGems,
} from '../components/FlyingGemsOverlay';
import {
  creditGems,
  debitGems,
  GemTxResult,
  getGemBalance,
  subscribeGemLedger,
} from '../services/gemLedger';

export type ProgressUpdater =
  | PlayerProgress
  | ((prev: PlayerProgress) => PlayerProgress);

export interface GameContextValue {
  progress: PlayerProgress;
  updateProgress: (updater: ProgressUpdater) => PlayerProgress;
  spendGems: (cost: number, insufficientMsg?: string, txId?: string) => boolean;
  commitGemReward: (
    amount: number,
    origin?: { x: number; y: number },
    variant?: FlyingGemVariant,
    txId?: string
  ) => GemTxResult;
  equipHero: (heroId: HeroId) => void;
  purchaseHero: (heroId: HeroId) => { ok: boolean; message: string };
  equipPet: (petId: PetId) => void;
  purchasePet: (petId: PetId) => { ok: boolean; message: string };
  setActiveTheme: (themeId: ThemeId) => boolean;
  purchaseTheme: (themeId: ThemeId) => { ok: boolean; message: string };
  triggerGemFlight: (
    originX: number,
    originY: number,
    amount: number,
    options?: GemFlightOptions
  ) => void;
  reservePendingGems: (amount: number) => void;
  clearPendingDelta: () => void;
}

const GameContext = createContext<GameContextValue | null>(null);

export const GameProvider: React.FC<{
  progress: PlayerProgress;
  onUpdateProgress: (updater: ProgressUpdater) => PlayerProgress;
  onNotify?: (msg: string) => void;
  children: React.ReactNode;
}> = ({ progress, onUpdateProgress, onNotify, children }) => {
  const { triggerGemFlight, reservePendingGems, notifySpend, clearPendingDelta } = useFlyingGems();
  const progressRef = useRef<PlayerProgress>(progress);
  progressRef.current = progress;

  const updateProgress = useCallback(
    (updater: ProgressUpdater): PlayerProgress => {
      const next = onUpdateProgress((prev) => {
        const updated = typeof updater === 'function' ? updater(prev) : updater;
        return {
          ...updated,
          gems: getGemBalance(),
        };
      });
      progressRef.current = next;
      return next;
    },
    [onUpdateProgress]
  );

  useEffect(() => {
    const user = auth.currentUser;
    if (!user || user.isAnonymous || !progress?.playerId || progress.playerId !== user.uid) {
      return;
    }
    const timer = window.setTimeout(() => {
      void syncLeaderboardEntry(user.uid, progress);
    }, 150);
    return () => {
      window.clearTimeout(timer);
    };
  }, [
    progress,
    progress?.playerId,
    progress?.playerName,
    progress?.wins,
    progress?.totalMatches,
    progress?.gems,
    progress?.level,
    progress?.equippedHero,
    progress?.equippedPet,
    progress?.avatarId,
    progress?.playPass?.type,
    progress?.playPass?.expiresAt,
  ]);

  useEffect(() => {
    return subscribeGemLedger((balance) => {
      if (progressRef.current.gems !== balance) {
        onUpdateProgress((prev) => ({ ...prev, gems: balance }));
      }
    });
  }, [onUpdateProgress]);

  const spendGems = useCallback(
    (cost: number, insufficientMsg?: string, txId?: string): boolean => {
      if (cost <= 0) return true;
      const res = debitGems(cost, insufficientMsg ?? 'purchase', txId);
      if (!res.ok) {
        if (!res.duplicate) {
          sfx.error();
          onNotify?.(insufficientMsg ?? `Need ${cost} Gems`);
        }
        return false;
      }
      sfx.click();
      notifySpend(cost);
      updateProgress((prev) => ({
        ...prev,
        gems: res.balance,
      }));
      return true;
    },
    [notifySpend, onNotify, updateProgress]
  );

  const commitGemReward = useCallback(
    (
      amount: number,
      origin?: { x: number; y: number },
      variant: FlyingGemVariant = 'emerald',
      txId?: string
    ): GemTxResult => {
      const res = creditGems(amount, 'reward', txId);
      if (!res.applied) {
        return res;
      }
      updateProgress((prev) => ({
        ...prev,
        gems: res.balance,
      }));
      if (origin && res.delta > 0) {
        triggerGemFlight(origin.x, origin.y, res.delta, { variant });
      }
      return res;
    },
    [triggerGemFlight, updateProgress]
  );

  const equipHero = (heroId: HeroId) => {
    if (!progressRef.current.unlockedHeroes.includes(heroId)) return;
    sfx.click();
    const meta = getHeroMeta(heroId);
    updateProgress((prev) => ({ ...prev, equippedHero: heroId }));
    onNotify?.(`Equipped ${meta.name}!`);
  };

  const purchaseHero = (heroId: HeroId): { ok: boolean; message: string } => {
    const current = progressRef.current;
    const meta = getHeroMeta(heroId);
    if (current.unlockedHeroes.includes(heroId)) {
      equipHero(heroId);
      return { ok: true, message: `Equipped ${meta.name}` };
    }
    if (!spendGems(meta.price, `Need ${meta.price} Gems to unlock ${meta.name}`)) {
      return { ok: false, message: `Need ${meta.price} Gems to unlock ${meta.name}` };
    }
    sfx.chestOpen();
    updateProgress((prev) => {
      const inTrial = isWelcomeTrialActive(prev.playPass);
      const nextPerm = inTrial
        ? normalizePermanentHeroes(prev.permanentHeroes)
        : normalizePermanentHeroes([...(prev.permanentHeroes ?? []), heroId]);
      return {
        ...prev,
        permanentHeroes: nextPerm,
        unlockedHeroes: prev.unlockedHeroes.includes(heroId)
          ? prev.unlockedHeroes
          : [...prev.unlockedHeroes, heroId],
        equippedHero: heroId,
      };
    });
    const msg = `Unlocked & equipped ${meta.name}!`;
    onNotify?.(msg);
    return { ok: true, message: msg };
  };

  const equipPet = (petId: PetId) => {
    if (!progressRef.current.unlockedPets.includes(petId)) return;
    sfx.click();
    const meta = getPetMeta(petId);
    updateProgress((prev) => ({ ...prev, equippedPet: petId }));
    onNotify?.(`Equipped ${meta.name}!`);
  };

  const purchasePet = (petId: PetId): { ok: boolean; message: string } => {
    const current = progressRef.current;
    const meta = getPetMeta(petId);
    if (current.unlockedPets.includes(petId)) {
      equipPet(petId);
      return { ok: true, message: `Equipped ${meta.name}` };
    }
    if (!spendGems(meta.price, `Need ${meta.price} Gems to unlock ${meta.name}`)) {
      return { ok: false, message: `Need ${meta.price} Gems to unlock ${meta.name}` };
    }
    sfx.chestOpen();
    updateProgress((prev) => {
      const inTrial = isWelcomeTrialActive(prev.playPass);
      const nextPerm = inTrial
        ? normalizePermanentPets(prev.permanentPets)
        : normalizePermanentPets([...(prev.permanentPets ?? []), petId]);
      return {
        ...prev,
        permanentPets: nextPerm,
        unlockedPets: prev.unlockedPets.includes(petId)
          ? prev.unlockedPets
          : [...prev.unlockedPets, petId],
        equippedPet: petId,
      };
    });
    const msg = `Unlocked & equipped ${meta.name}!`;
    onNotify?.(msg);
    return { ok: true, message: msg };
  };

  const purchaseTheme = (themeId: ThemeId): { ok: boolean; message: string } => {
    const current = progressRef.current;
    const meta = THEME_CATALOG.find((t) => t.id === themeId);
    if (!meta) {
      return { ok: false, message: 'Theme not found' };
    }
    const alreadyOwned = current.unlockedThemes.includes(themeId) || meta.price <= 0;
    if (alreadyOwned) {
      sfx.click();
      updateProgress((prev) => ({
        ...prev,
        unlockedThemes: prev.unlockedThemes.includes(themeId)
          ? prev.unlockedThemes
          : [...prev.unlockedThemes, themeId],
        activeTheme: themeId,
      }));
      const msg = `Switched atmosphere to ${meta.name}`;
      onNotify?.(msg);
      return { ok: true, message: msg };
    }
    if (!spendGems(meta.price, `Need ${meta.price.toLocaleString()} Gems to unlock ${meta.name}`)) {
      return { ok: false, message: `Need ${meta.price.toLocaleString()} Gems to unlock ${meta.name}` };
    }
    sfx.chestOpen();
    updateProgress((prev) => {
      const inTrial = isWelcomeTrialActive(prev.playPass);
      const nextPerm = inTrial
        ? normalizePermanentThemes(prev.permanentThemes)
        : normalizePermanentThemes([...(prev.permanentThemes ?? []), themeId]);
      return {
        ...prev,
        permanentThemes: nextPerm,
        unlockedThemes: prev.unlockedThemes.includes(themeId)
          ? prev.unlockedThemes
          : [...prev.unlockedThemes, themeId],
        activeTheme: themeId,
      };
    });
    const msg = `Unlocked & activated ${meta.name}!`;
    onNotify?.(msg);
    return { ok: true, message: msg };
  };

  const setActiveTheme = (themeId: ThemeId): boolean => {
    const current = progressRef.current;
    const meta = THEME_CATALOG.find((t) => t.id === themeId);
    const alreadyOwned = current.unlockedThemes.includes(themeId) || !meta || meta.price <= 0;
    if (!alreadyOwned && meta) {
      sfx.softTap();
      onNotify?.(`Locked (${meta.price.toLocaleString()} Gems) — Unlock in Shop`);
      return false;
    }
    sfx.click();
    updateProgress((prev) => ({
      ...prev,
      unlockedThemes: prev.unlockedThemes.includes(themeId)
        ? prev.unlockedThemes
        : [...prev.unlockedThemes, themeId],
      activeTheme: themeId,
    }));
    return true;
  };

  return (
    <GameContext.Provider
      value={{
        progress,
        updateProgress,
        spendGems,
        commitGemReward,
        equipHero,
        purchaseHero,
        equipPet,
        purchasePet,
        setActiveTheme,
        purchaseTheme,
        triggerGemFlight,
        reservePendingGems,
        clearPendingDelta,
      }}
    >
      {children}
    </GameContext.Provider>
  );
};

export function useGameContext(): GameContextValue {
  const ctx = useContext(GameContext);
  if (!ctx) {
    throw new Error('useGameContext must be used inside GameProvider');
  }
  return ctx;
}

export function useOptionalGameContext(): GameContextValue | null {
  return useContext(GameContext);
}
