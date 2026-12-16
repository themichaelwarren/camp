import React from 'react';
import ArtworkImage from './ArtworkImage';
import Marquee from './Marquee';
import { useMediaQuery } from './playerParts';
import { formatTime, Playback } from './usePlayback';

export interface PlayerTrack {
  src: string;
  title: string;
  artist: string;
  camperId?: string;
  submissionId?: string;
  versionId?: string;
  assignmentId?: string;
  assignmentTitle?: string;
  artworkFileId?: string;
  artworkUrl?: string;
}

interface PlayerBarProps {
  player: PlayerTrack;
  playback: Playback;
  isLoading?: boolean;
  queueCount: number;
  hasHistory: boolean;
  canNext: boolean;
  isJukeboxMode?: boolean;
  /** The right-hand dock fits (wide screens only) */
  canDock: boolean;
  onPrev: () => void;
  onNext: () => void;
  onDock: () => void;
  onFullScreen: () => void;
  onNavigateToSong?: (submissionId: string) => void;
}

const iconBtn = 'w-11 h-11 md:w-8 md:h-8 rounded-full flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors shrink-0';

/** The mini player: always at the bottom of the page while something is playing. */
const PlayerBar: React.FC<PlayerBarProps> = ({ player, playback, isLoading, queueCount, hasHistory, canNext, isJukeboxMode, canDock, onPrev, onNext, onDock, onFullScreen, onNavigateToSong }) => {
  const pct = playback.duration ? Math.min(100, (playback.time / playback.duration) * 100) : 0;
  const phone = useMediaQuery('(max-width: 767px)');

  return (
    <div className="camp-player-bar sticky bottom-0 z-30 bg-white border-t border-slate-200 pb-[env(safe-area-inset-bottom)]">
      {/* Phones: a hairline of progress along the top edge */}
      <div className="md:hidden absolute top-0 left-0 h-[3px] bg-indigo-600 transition-[width] duration-300" style={{ width: `${pct}%` }} />

      <div className="flex items-center gap-2 md:gap-3 px-3 md:px-4 h-16 md:h-14">
        <button onClick={onFullScreen} title="Open full screen" className="w-11 h-11 md:w-10 md:h-10 rounded-md overflow-hidden shrink-0 ring-1 ring-slate-200 relative group/art">
          <ArtworkImage
            fileId={player.artworkFileId}
            fallbackUrl={player.artworkUrl}
            alt={`${player.title} artwork`}
            className="w-full h-full object-cover"
            containerClassName="w-full h-full flex items-center justify-center bg-indigo-100"
            fallback={<i className="fa-solid fa-compact-disc text-indigo-400"></i>}
          />
          <span className="absolute inset-0 bg-black/45 text-white flex items-center justify-center opacity-0 group-hover/art:opacity-100 transition-opacity">
            <i className="fa-solid fa-up-right-and-down-left-from-center text-xs"></i>
          </span>
        </button>

        {/* Phones: the whole title area opens the player, like every music app */}
        {phone ? (
          <button onClick={onFullScreen} aria-label="Open the player" className="min-w-0 flex-1 text-left">
            <span className="block text-sm font-semibold text-slate-800 leading-tight"><Marquee>{player.title}</Marquee></span>
            <span className="flex items-center gap-1.5 text-[11px] text-slate-500 leading-tight mt-0.5">
              {isJukeboxMode && <span className="inline-flex items-center gap-1 text-amber-600 font-bold uppercase tracking-widest text-[9px] shrink-0"><i className="fa-solid fa-radio"></i>On air</span>}
              <span className="min-w-0 flex-1"><Marquee>{player.artist}</Marquee></span>
            </span>
          </button>
        ) : (
        <div className="min-w-0 flex-1 md:flex-none md:w-60">
          {player.submissionId ? (
            <button onClick={() => onNavigateToSong?.(player.submissionId!)} className="block max-w-full truncate text-sm font-semibold text-slate-800 hover:underline text-left">
              {player.title}
            </button>
          ) : (
            <p className="truncate text-sm font-semibold text-slate-800">{player.title}</p>
          )}
          <p className="truncate text-[11px] text-slate-500 flex items-center gap-1.5">
            {isJukeboxMode && <span className="inline-flex items-center gap-1 text-amber-600 font-bold uppercase tracking-widest text-[9px]"><i className="fa-solid fa-radio"></i>On air</span>}
            <span className="truncate">{player.artist}</span>
          </p>
        </div>
        )}

        <div className="flex items-center gap-0.5 shrink-0">
          <button onClick={onPrev} title={hasHistory && playback.time <= 3 ? "Previous song" : "Restart song"} aria-label="Previous song" className={`${iconBtn} max-[399px]:hidden disabled:opacity-30 disabled:hover:bg-transparent`}>
            <i className="fa-solid fa-backward-step text-sm"></i>
          </button>
          <button
            onClick={playback.toggle}
            disabled={isLoading}
            title={playback.isPlaying ? 'Pause' : 'Play'}
            className="w-11 h-11 md:w-9 md:h-9 shrink-0 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white flex items-center justify-center shadow-sm active:scale-95 transition disabled:opacity-60" aria-label={playback.isPlaying ? "Pause" : "Play"}
          >
            <i className={`fa-solid ${isLoading ? 'fa-spinner fa-spin' : playback.isPlaying ? 'fa-pause' : 'fa-play ml-0.5'} text-xs`}></i>
          </button>
          <button onClick={onNext} disabled={!canNext} title="Next" aria-label="Next song" className={`${iconBtn} disabled:opacity-30 disabled:hover:bg-transparent`}>
            <i className="fa-solid fa-forward-step text-sm"></i>
          </button>
        </div>

        {/* Seek (tablets and up) */}
        <div className="hidden md:flex items-center gap-2 flex-1 min-w-0">
          <span className="text-[11px] text-slate-500 tabular-nums w-9 text-right">{formatTime(playback.time)}</span>
          <input
            type="range"
            min={0}
            max={playback.duration || 0}
            step={0.1}
            value={playback.time}
            onChange={e => playback.seek(Number(e.target.value))}
            aria-label="Seek"
            className="camp-range flex-1 min-w-0"
            style={{ '--pct': `${pct}%` } as React.CSSProperties}
          />
          <span className="text-[11px] text-slate-500 tabular-nums w-9">{formatTime(playback.duration)}</span>
        </div>

        <div className="hidden md:flex items-center gap-0.5 shrink-0">
          <button onClick={canDock ? onDock : onFullScreen} title={canDock ? 'Up next and lyrics' : 'Open full screen'} className={`${iconBtn} w-auto px-2 gap-1.5 text-[11px] font-bold tabular-nums`}>
            <i className="fa-solid fa-list text-xs"></i>
            <span className="hidden sm:inline">{queueCount}</span>
          </button>
          {canDock && (
            <button onClick={onDock} title="Open the side panel (M)" className={iconBtn}>
              <i className="fa-solid fa-table-columns text-xs"></i>
            </button>
          )}
          <button onClick={onFullScreen} title="Full screen" className={iconBtn}>
            <i className="fa-solid fa-up-right-and-down-left-from-center text-xs"></i>
          </button>
        </div>
      </div>
    </div>
  );
};

export default PlayerBar;
