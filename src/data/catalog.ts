import { AvatarId, HeroId, PetId } from '../types/game';

export interface HeroTurntableFrame {
  src: string;
  flipX?: boolean;
}

export interface HeroMeta {
  id: HeroId;
  name: string;
  subtitle: string;
  price: number;
  shardCost: number;
  rarity: 'Starter' | 'Rare' | 'Epic' | 'Legendary';
  accent: string;
  previewImage: string;
  /** 8 angles corresponding to 0, 45, 90, 135, 180, 225, 270, 315 degrees */
  angles: HeroTurntableFrame[];
}

export interface PetMeta {
  id: PetId;
  name: string;
  subtitle: string;
  price: number;
  shardCost: number;
  rarity: 'Starter' | 'Natural' | 'Rare' | 'Royal';
  accent: string;
  image: string;
  avatarFallback: AvatarId;
}

export interface AvatarPortraitMeta {
  id: AvatarId;
  name: string;
  title: string;
  rarity: 'Starter' | 'Common' | 'Rare' | 'Royal';
  ringColor: string;
  portraitSrc: string;
}

export const HERO_CATALOG: HeroMeta[] = [
  {
    id: 'kaze',
    name: 'Kaze Ninja',
    subtitle: 'Emerald-lime & coral-red ninja explorer',
    price: 0,
    shardCost: 0,
    rarity: 'Starter',
    accent: '#C6FF00',
    previewImage: '/assets/heroes/kaze/angle_0.png',
    angles: [
      { src: '/assets/heroes/kaze/angle_0.png' },
      { src: '/assets/heroes/kaze/angle_1.png' },
      { src: '/assets/heroes/kaze/angle_2.png' },
      { src: '/assets/heroes/kaze/angle_3.png' },
      { src: '/assets/heroes/kaze/angle_4.png' },
      { src: '/assets/heroes/kaze/angle_5.png' },
      { src: '/assets/heroes/kaze/angle_6.png' },
      { src: '/assets/heroes/kaze/angle_7.png' },
    ],
  },
  {
    id: 'sora',
    name: 'Sora Kunoichi',
    subtitle: 'Midnight-navy & silver shadow scout',
    price: 4500,
    shardCost: 60,
    rarity: 'Rare',
    accent: '#93C5FD',
    previewImage: '/assets/heroes/sora/angle_0.png',
    angles: [
      { src: '/assets/heroes/sora/angle_0.png' },
      { src: '/assets/heroes/sora/angle_1.png' },
      { src: '/assets/heroes/sora/angle_2.png' },
      { src: '/assets/heroes/sora/angle_4.png', flipX: true },
      { src: '/assets/heroes/sora/angle_4.png' },
      { src: '/assets/heroes/sora/angle_4.png', flipX: true },
      { src: '/assets/heroes/sora/angle_2.png', flipX: true },
      { src: '/assets/heroes/sora/angle_1.png', flipX: true },
    ],
  },
  {
    id: 'arjun',
    name: 'Arjun Ronin',
    subtitle: 'Sunlit gold & crimson temple samurai',
    price: 7500,
    shardCost: 80,
    rarity: 'Epic',
    accent: '#FBBF24',
    previewImage: '/assets/heroes/arjun/angle_0.png',
    angles: [
      { src: '/assets/heroes/arjun/angle_0.png' },
      { src: '/assets/heroes/arjun/angle_1.png' },
      { src: '/assets/heroes/arjun/angle_2.png' },
      { src: '/assets/heroes/arjun/angle_4.png', flipX: true },
      { src: '/assets/heroes/arjun/angle_4.png' },
      { src: '/assets/heroes/arjun/angle_4.png', flipX: true },
      { src: '/assets/heroes/arjun/angle_2.png', flipX: true },
      { src: '/assets/heroes/arjun/angle_1.png', flipX: true },
    ],
  },
  {
    id: 'mira',
    name: 'Mira Ranger',
    subtitle: 'Forest emerald hooded archer-tracker',
    price: 11000,
    shardCost: 100,
    rarity: 'Epic',
    accent: '#34D399',
    previewImage: '/assets/heroes/mira/angle_0.png',
    angles: [
      { src: '/assets/heroes/mira/angle_0.png' },
      { src: '/assets/heroes/mira/angle_1.png' },
      { src: '/assets/heroes/mira/angle_2.png' },
      { src: '/assets/heroes/mira/angle_4.png', flipX: true },
      { src: '/assets/heroes/mira/angle_4.png' },
      { src: '/assets/heroes/mira/angle_4.png', flipX: true },
      { src: '/assets/heroes/mira/angle_2.png', flipX: true },
      { src: '/assets/heroes/mira/angle_1.png', flipX: true },
    ],
  },
  {
    id: 'vayu',
    name: 'Vayu Guardian',
    subtitle: 'Ancient sunlit temple monk with gilded bracers',
    price: 16000,
    shardCost: 125,
    rarity: 'Legendary',
    accent: '#FB923C',
    previewImage: '/assets/heroes/vayu/angle_0.png',
    angles: [
      { src: '/assets/heroes/vayu/angle_0.png' },
      { src: '/assets/heroes/vayu/angle_1.png' },
      { src: '/assets/heroes/vayu/angle_2.png' },
      { src: '/assets/heroes/vayu/angle_4.png', flipX: true },
      { src: '/assets/heroes/vayu/angle_4.png' },
      { src: '/assets/heroes/vayu/angle_4.png', flipX: true },
      { src: '/assets/heroes/vayu/angle_2.png', flipX: true },
      { src: '/assets/heroes/vayu/angle_1.png', flipX: true },
    ],
  },
  {
    id: 'zara',
    name: 'Zara Corsair',
    subtitle: 'Royal sapphire & 24k gold adventure captain',
    price: 24000,
    shardCost: 150,
    rarity: 'Legendary',
    accent: '#60A5FA',
    previewImage: '/assets/heroes/zara/angle_0.png',
    angles: [
      { src: '/assets/heroes/zara/angle_0.png' },
      { src: '/assets/heroes/zara/angle_1.png' },
      { src: '/assets/heroes/zara/angle_2.png' },
      { src: '/assets/heroes/zara/angle_4.png', flipX: true },
      { src: '/assets/heroes/zara/angle_4.png' },
      { src: '/assets/heroes/zara/angle_4.png', flipX: true },
      { src: '/assets/heroes/zara/angle_2.png', flipX: true },
      { src: '/assets/heroes/zara/angle_1.png', flipX: true },
    ],
  },
];

export const PET_CATALOG: PetMeta[] = [
  {
    id: 'rabbit',
    name: 'Monsoon Rabbit',
    subtitle: 'Natural lifelike white courtyard rabbit',
    price: 0,
    shardCost: 0,
    rarity: 'Starter',
    accent: '#FDE047',
    image: '/assets/pets/rabbit.png',
    avatarFallback: 'rabbit',
  },
  {
    id: 'fox',
    name: 'Ember Fox',
    subtitle: 'Sunlit red forest fox standing alert',
    price: 3200,
    shardCost: 50,
    rarity: 'Natural',
    accent: '#FB923C',
    image: '/assets/pets/fox.png',
    avatarFallback: 'fox',
  },
  {
    id: 'cat',
    name: 'Temple Cat',
    subtitle: 'Graceful golden-brown courtyard tabby',
    price: 5000,
    shardCost: 65,
    rarity: 'Natural',
    accent: '#FBBF24',
    image: '/assets/pets/cat.png',
    avatarFallback: 'cat',
  },
  {
    id: 'owl',
    name: 'Snow Owl',
    subtitle: 'Feathered white & amber-eyed watcher',
    price: 8000,
    shardCost: 85,
    rarity: 'Rare',
    accent: '#38BDF8',
    image: '/assets/pets/owl.png',
    avatarFallback: 'owl',
  },
  {
    id: 'bear',
    name: 'Forest Bear Cub',
    subtitle: 'Lifelike soft brown bamboo bear cub',
    price: 12500,
    shardCost: 110,
    rarity: 'Rare',
    accent: '#34D399',
    image: '/assets/pets/bear.png',
    avatarFallback: 'bear',
  },
  {
    id: 'tiger',
    name: 'Royal Tiger Cub',
    subtitle: 'Regal Bengal tiger cub with black stripes',
    price: 18000,
    shardCost: 140,
    rarity: 'Royal',
    accent: '#F97316',
    image: '/assets/pets/tiger.png',
    avatarFallback: 'cat',
  },
];

export const AVATAR_CATALOG: AvatarPortraitMeta[] = [
  { id: 'rabbit', name: 'Mochi Rabbit', title: 'Courtyard Hopper', rarity: 'Starter', ringColor: '#FDE047', portraitSrc: '/assets/avatars/rabbit.png' },
  { id: 'cat', name: 'Kiko Cat', title: 'Rooftop Scout', rarity: 'Starter', ringColor: '#FB923C', portraitSrc: '/assets/avatars/cat.png' },
  { id: 'fox', name: 'Ren Fox', title: 'Ember Trickster', rarity: 'Common', ringColor: '#F97316', portraitSrc: '/assets/avatars/fox.png' },
  { id: 'owl', name: 'Sora Owl', title: 'Night Watcher', rarity: 'Common', ringColor: '#38BDF8', portraitSrc: '/assets/avatars/owl.png' },
  { id: 'bear', name: 'Kuma Bear', title: 'Bamboo Guardian', rarity: 'Rare', ringColor: '#34D399', portraitSrc: '/assets/avatars/bear.png' },
  { id: 'parrot', name: 'Pico Parrot', title: 'Canopy Herald', rarity: 'Royal', ringColor: '#C6FF00', portraitSrc: '/assets/avatars/parrot.png' },
];

export function getHeroMeta(id: HeroId): HeroMeta {
  return HERO_CATALOG.find((h) => h.id === id) ?? HERO_CATALOG[0];
}

export function getPetMeta(id: PetId): PetMeta {
  return PET_CATALOG.find((p) => p.id === id) ?? PET_CATALOG[0];
}
