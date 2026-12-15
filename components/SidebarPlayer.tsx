import React from 'react';
import ArtworkImage from './ArtworkImage';
import { Playback } from './usePlayback';
import type { PlayerTrack } from './PlayerBar';

interface SidebarPlayerProps {
  player: PlayerTrack;
  playback: Playback;
  isLoading?: boolean;
  canNext: boolean;
  isJukeboxMode?: boolean;
  /** The sidebar is collapsed to its icon rail */
  collapsed: boolean;
  onPrev: () => void;
  onNext: () => void;
  /** Bring the right-hand player panel back */
  onExpand: () => void;
  onFullScreen: () => void;
}

const btn = 'w-7 h-7 rounded-full flex items-center justify-center text-white/70 hover:text-white hover:bg-white/15 transition-colors shrink-0';

/** The minimised player: a small card at the bottom of the left sidebar. */
const SidebarPlayer: React.FC<SidebarPlayerProps> = ({ player, playback, isLoading, canNext, isJukeboxMode, collapsed, onPrev, onNext, onExpand, onFullScreen }) => {
  const pct = playback.duration ? Math.min(100, (playback.time / playback.duration) * 100) : 0;
  const art = (
    <ArtworkImage
      fileId={player.artworkFileId}
      fallbackUrl={player.artworkUrl}
      alt={`${player.title} artwork`}
      className="w-full h-full object-cover"
      containerClassName="w-full h-full flex items-center justify-center bg-white/10"
      fallback={<i className="fa-solid fa-compact-disc text-white/60"></i>}
    />
  );
  const playBtn = (size: string) => (
    <button
      onClick={playback.toggle}
      disabled={isLoading}
      title={playback.isPlaying ? 'Pause' : 'Play'}
      aria-label={playback.isPlaying ? 'Pause' : 'Play'}
      className={`${size} rounded-full bg-indigo-600 hover:bg-indigo-500 text-white flex items-center justify-center shrink-0 transition disabled:opacity-60`}
    >
      <i className={`fa-solid ${playback.isPlaying ? 'fa-pause' : 'fa-play'} text-[10px]`}></i>
    </button>
  );

  if (collapsed) {
    return (
      <div className="flex flex-col items-center gap-2">
        <button onClick={onExpand} title="Show player panel" className="w-10 h-10 rounded-md overflow-hidden ring-1 ring-white/20">{art}</button>
        {playBtn('w-8 h-8')}
      </div>
    );
  }

  return (
    <div className="rounded-xl bg-white/10 p-2.5 relative overflow-hidden">
      <div className="flex items-center gap-2.5">
        <button onClick={onFullScreen} title="Open full screen" className="w-10 h-10 rounded-md overflow-hidden shrink-0 ring-1 ring-white/20">{art}</button>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-white truncate leading-tight">{player.title}</p>
          <p className="text-[10px] uppercase tracking-widest font-bold text-white/60 truncate leading-tight mt-0.5">
            {isJukeboxMode && <i className="fa-solid fa-radio text-amber-400 mr-1"></i>}{player.artist}
          </p>
        </div>
        <button onClick={onExpand} title="Show player panel" aria-label="Show player panel" className={btn}>
          <i className="fa-solid fa-table-columns text-[11px] -scale-x-100"></i>
        </button>
      </div>
      <div className="flex items-center justify-center gap-1.5 mt-2">
        <button onClick={onPrev} title="Previous" aria-label="Previous" className={btn}><i className="fa-solid fa-backward-step text-xs"></i></button>
        {playBtn('w-8 h-8')}
        <button onClick={onNext} disabled={!canNext} title="Next" aria-label="Next" className={`${btn} disabled:opacity-30 disabled:hover:bg-transparent`}><i className="fa-solid fa-forward-step text-xs"></i></button>
      </div>
      <div className="absolute left-0 bottom-0 h-0.5 bg-indigo-500 transition-[width] duration-300" style={{ width: `${pct}%` }} />
    </div>
  );
};

export default SidebarPlayer;
