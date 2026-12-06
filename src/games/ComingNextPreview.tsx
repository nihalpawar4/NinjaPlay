import React, { useMemo } from 'react';
import { GameComponentProps, GAMES_CATALOG } from './registry';
import { GameArtwork } from '../assets/svg/GameArtwork';
import { BackRoundButton, GemsPill } from '../components/HudChrome';
import { generateProceduralLevel } from '../engine/levelEngine';
import { GemIcon, SparkleIcon } from '../assets/svg/Icons';
import { sfx } from '../utils/sfx';

/**
 * Lightweight coming-in-next-phase preview screen for Monsoon Lane, Marble Rush,
 * Stack Storm, and Glow Trails, complete with their deterministic procedural level preview.
 */
export const ComingNextPreview: React.FC<GameComponentProps> = ({
  gameId,
  level,
  progress,
  onExit,
  onSelectNextLevel,
}) => {
  const meta = GAMES_CATALOG.find((g) => g.id === gameId) ?? GAMES_CATALOG[0];
  const cfg = useMemo(() => generateProceduralLevel(gameId, level), [gameId, level]);

  return (
    <div className="relative flex flex-col justify-between h-full w-full px-3 pt-2.5 pb-4 overflow-hidden">
      <div className="flex items-center justify-between gap-2">
        <BackRoundButton onClick={onExit} />
        <span className="font-display font-black text-xl tracking-wider text-embossed-gold">
          {meta.name.toUpperCase()}
        </span>
        <GemsPill gems={progress.gems} />
      </div>

      <div className="hud-panel rounded-3xl overflow-hidden my-3 flex-1 flex flex-col">
        <div className="relative h-48 w-full">
          <GameArtwork gameId={gameId} wide className="w-full h-full" />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-transparent to-transparent" />
          <span className="absolute top-3 right-3 px-3 py-1 rounded-full bg-amber-400 text-slate-950 font-display font-black text-xs tracking-wider">
            COMING IN NEXT PHASE
          </span>
          <div className="absolute bottom-3 left-3">
            <p className="font-display font-black text-2xl text-white">{meta.name.toUpperCase()}</p>
            <p className="text-xs text-slate-200">{meta.tagline}</p>
          </div>
        </div>

        <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
          <div className="rounded-2xl bg-slate-900/85 border border-amber-300/30 p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-display font-black text-base text-amber-300">
                PROCEDURAL LEVEL {cfg.level} SEEDED
              </span>
              <span className="text-[11px] font-bold text-emerald-300">#{cfg.seed.toString(16).slice(0, 6).toUpperCase()}</span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-slate-950/75 p-2">
                <p className="text-[10px] text-slate-400">CHAPTER</p>
                <p className="text-xs font-extrabold text-white truncate">{cfg.chapterTitle}</p>
              </div>
              <div className="rounded-xl bg-slate-950/75 p-2">
                <p className="text-[10px] text-slate-400">DIFFICULTY</p>
                <p className="text-xs font-extrabold text-amber-300">{cfg.difficulty} / 10</p>
              </div>
              <div className="rounded-xl bg-slate-950/75 p-2">
                <p className="text-[10px] text-slate-400">PAYOUT</p>
                <p className="text-xs font-extrabold text-emerald-300 inline-flex items-center gap-0.5">
                  <GemIcon className="w-3 h-3" />+{cfg.gemReward}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-emerald-950/40 border border-emerald-400/30 p-3 flex items-center gap-2.5">
            <SparkleIcon className="w-6 h-6 shrink-0" />
            <p className="text-xs text-slate-200 leading-relaxed">
              {meta.name}&apos;s 120-level procedural map is ready! Jump into{' '}
              <strong className="text-amber-300">Bingo 25</strong> right now to play full solo &amp;
              live room matches and earn Gems &amp; Stars.
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => {
            sfx.click();
            onExit();
          }}
          className="btn-emerald-glow py-3 rounded-2xl text-base"
        >
          WORLD MAP
        </button>
        <button
          type="button"
          onClick={() => {
            sfx.click();
            onSelectNextLevel(level + 1);
          }}
          className="btn-gold-glow py-3 rounded-2xl text-base"
        >
          PLAY BINGO 25
        </button>
      </div>
    </div>
  );
};

export default ComingNextPreview;
