import { RivalChallengerMeta, RivalId, RivalModeConfig } from '../types/game';

export const RIVAL_ROSTER: readonly RivalChallengerMeta[] = [
  {
    id: 'piku',
    name: 'Piku',
    tier: 'EASY',
    badgeColor: 'emerald',
    portrait: '/assets/pets/rabbit.png',
    avatarId: 'rabbit',
    tagline: 'Relaxed pace • Great for warmup',
    skillFactor: 0.42,
    gemReward: 6,
  },
  {
    id: 'roko',
    name: 'Roko',
    tier: 'INTERMEDIATE',
    badgeColor: 'amber',
    portrait: '/assets/pets/fox.png',
    avatarId: 'fox',
    tagline: 'Smart lines • Balanced rival duel',
    skillFactor: 0.72,
    gemReward: 12,
  },
  {
    id: 'kaizen',
    name: 'Kaizen',
    tier: 'HARD',
    badgeColor: 'ruby',
    portrait: '/assets/pets/tiger.png',
    avatarId: 'cat',
    tagline: 'Master speed • Pro temple rival',
    skillFactor: 0.94,
    gemReward: 22,
  },
];

let rememberedRivalId: RivalId = 'roko';

export function getRememberedRivalId(): RivalId {
  return rememberedRivalId;
}

export function setRememberedRivalId(rivalId: RivalId): void {
  rememberedRivalId = rivalId;
}

export function getRivalMeta(rivalId: RivalId): RivalChallengerMeta {
  return RIVAL_ROSTER.find((r) => r.id === rivalId) ?? RIVAL_ROSTER[1];
}

export function toRivalModeConfig(rivalId: RivalId): RivalModeConfig {
  const meta = getRivalMeta(rivalId);
  return {
    rivalId: meta.id,
    name: meta.name,
    portrait: meta.portrait,
    skillFactor: meta.skillFactor,
    gemReward: meta.gemReward,
  };
}
