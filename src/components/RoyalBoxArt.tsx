import React, { useEffect, useState } from 'react';
import { BoxTier } from '../types/game';

/**
 * Renders transparent studio-3D loot box models (`paper`, `jade`, `solar`, `royal`, `mythic`).
 * Uses transparent PNG cutouts `/art/box-paper-cutout.png` & `/art/box-jade-cutout.png`
 * and cleanly re-tints green jade panels via offscreen canvas into warm Solar Amber-Gold,
 * Royal Amethyst Violet, or Mythic Crimson-Magenta while preserving alpha transparency.
 */
export const RealisticLootBoxModel: React.FC<{
  tier: BoxTier;
  className?: string;
}> = ({ tier, className = 'w-20 h-20' }) => {
  const [tintedSrc, setTintedSrc] = useState<string>('/art/box-jade-cutout.png');

  useEffect(() => {
    if (tier === 'paper' || tier === 'jade') return;
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = '/art/box-jade-cutout.png';
    img.onload = () => {
      if (cancelled) return;
      try {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.clearRect(0, 0, size, size);
        ctx.drawImage(img, 0, 0, size, size);
        const frame = ctx.getImageData(0, 0, size, size);
        const d = frame.data;
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] <= 10) continue;
          const r = d[i];
          const g = d[i + 1];
          const b = d[i + 2];
          if (g > r * 1.08 && g > b * 1.03 && g > 28) {
            if (tier === 'royal') {
              // Royal amethyst violet
              d[i] = Math.min(255, Math.round(g * 0.85 + b * 0.15));
              d[i + 1] = Math.round(g * 0.28);
              d[i + 2] = Math.min(255, Math.round(g * 1.25));
            } else if (tier === 'solar') {
              // Solar molten gold & sunset amber
              d[i] = Math.min(255, Math.round(g * 1.28));
              d[i + 1] = Math.min(255, Math.round(g * 0.84));
              d[i + 2] = Math.round(g * 0.16);
            } else if (tier === 'mythic') {
              // Mythic celestial crimson-magenta & cyan gem aura
              d[i] = Math.min(255, Math.round(g * 1.18 + r * 0.2));
              d[i + 1] = Math.round(g * 0.34);
              d[i + 2] = Math.min(255, Math.round(g * 0.92 + b * 0.2));
            }
          }
        }
        ctx.putImageData(frame, 0, 0);
        setTintedSrc(canvas.toDataURL('image/png'));
      } catch {
        // keep fallback
      }
    };
    return () => {
      cancelled = true;
    };
  }, [tier]);

  const src =
    tier === 'paper'
      ? '/art/box-paper-cutout.png'
      : tier === 'jade'
        ? '/art/box-jade-cutout.png'
        : tintedSrc;

  return (
    <div className={`relative select-none ${className}`}>
      <img
        src={src}
        alt={`${tier} box`}
        draggable={false}
        className="w-full h-full object-contain drop-shadow-[0_14px_24px_rgba(0,0,0,0.65)]"
      />
    </div>
  );
};
