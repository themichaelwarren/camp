import React, { useEffect, useState } from 'react';
import ArtworkImage from './ArtworkImage';
import PlaylistPickerButton from './PlaylistPickerButton';
import { buildPath } from '../router';
import { DocTextSegment } from '../types';
import { extractDocIdFromUrl, fetchDocContent } from '../services/googleService';
import { formatTime, Playback } from './usePlayback';
import type { PlayerTrack } from './PlayerBar';

interface PlayerDockProps {
  player: PlayerTrack;
  queue: PlayerTrack[];
  playback: Playback;
  isLoading?: boolean;
  hasHistory: boolean;
  canNext: boolean;
  isJukeboxMode?: boolean;
  lyricsDocUrl?: string;
  bocaCount?: number;
  isFavorited?: boolean;
  playlists?: { id: string; title: string }[];
  onPrev: () => void;
  onNext: () => void;
  onMinimize: () => void;
  onFullScreen: () => void;
  onStartJukebox?: () => void;
  onStopJukebox?: () => void;
  onToggleFavorite?: (submissionId: string) => void;
  onAddToPlaylist?: (submissionId: string, playlistId: string, versionId?: string) => void;
  onCreatePlaylist?: (title: string) => void;
  onRemoveFromQueue: (index: number) => void;
  onReorderQueue?: (from: number, to: number) => void;
  onClearQueue?: () => void;
  onNavigateToSong?: (submissionId: string) => void;
  onNavigateToCamper?: (camperId: string) => void;
  onNavigateToAssignment?: (assignmentId: string) => void;
}

const head = 'w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors';
const act = 'w-9 h-9 rounded-full flex items-center justify-center transition-colors';

/** The "Now playing" panel on the right of the page (wide screens). */
const PlayerDock: React.FC<PlayerDockProps> = ({
  player, queue, playback, isLoading, hasHistory, canNext, isJukeboxMode, lyricsDocUrl, bocaCount, isFavorited, playlists,
  onPrev, onNext, onMinimize, onFullScreen, onStartJukebox, onStopJukebox, onToggleFavorite, onAddToPlaylist, onCreatePlaylist,
  onRemoveFromQueue, onReorderQueue, onClearQueue, onNavigateToSong, onNavigateToCamper, onNavigateToAssignment,
}) => {
  const [tab, setTab] = useState<'queue' | 'lyrics'>('queue');
  const [lyrics, setLyrics] = useState<DocTextSegment[] | null>(null);
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);

  const hasLyrics = !!lyricsDocUrl;
  useEffect(() => {
    setLyrics(null);
    if (!lyricsDocUrl) { setTab(t => (t === 'lyrics' ? 'queue' : t)); return; }
    const docId = extractDocIdFromUrl(lyricsDocUrl);
    if (!docId) return;
    let cancelled = false;
    setLyricsLoading(true);
    fetchDocContent(docId)
      .then(s => { if (!cancelled) setLyrics(s); })
      .catch(() => { if (!cancelled) setLyrics(null); })
      .finally(() => { if (!cancelled) setLyricsLoading(false); });
    return () => { cancelled = true; };
  }, [lyricsDocUrl]);

  const share = () => {
    if (!player.submissionId) return;
    const url = `${window.location.origin}${buildPath('song-detail', player.submissionId, player.title)}`;
    navigator.clipboard.writeText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800); });
  };

  const pct = playback.duration ? Math.min(100, (playback.time / playback.duration) * 100) : 0;
  const vol = playback.muted ? 0 : playback.volume;

  return (
    <aside className="camp-player-dock hidden lg:flex flex-col w-[21rem] xl:w-[23rem] shrink-0 sticky top-14 h-[calc(100vh-3.5rem)] bg-white border-l border-slate-200 z-20">
      {/* Header */}
      <div className="h-11 px-4 flex items-center justify-between border-b border-slate-200 shrink-0">
        <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500 flex items-center gap-1.5">
          {isJukeboxMode ? <><span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>On air</> : 'Now playing'}
        </p>
        <div className="flex items-center gap-0.5">
          {player.submissionId && (
            <button onClick={share} title={copied ? 'Link copied!' : 'Copy link to song'} className={`${head} ${copied ? '!text-green-600' : ''}`}>
              <i className={`fa-solid ${copied ? 'fa-check' : 'fa-share-from-square'} text-xs`}></i>
            </button>
          )}
          <button onClick={onFullScreen} title="Full screen" className={head}>
            <i className="fa-solid fa-up-right-and-down-left-from-center text-xs"></i>
          </button>
          <button onClick={onMinimize} title="Minimize to the sidebar (M)" className={head}>
            <i className="fa-solid fa-angles-down text-xs"></i>
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 flex flex-col overflow-y-auto">
        {/* Art: a little polaroid, slightly crooked, for the fun of it */}
        <div className="px-6 pt-5 pb-3 shrink-0">
          <button
            onClick={onFullScreen}
            title="Full screen"
            className="block w-full aspect-square max-h-[19rem] mx-auto bg-white p-2.5 rounded-sm border border-slate-200 shadow-lg -rotate-1 hover:rotate-0 transition-transform duration-300"
          >
            <ArtworkImage
              fileId={player.artworkFileId}
              fallbackUrl={player.artworkUrl}
              alt={`${player.title} artwork`}
              className="w-full h-full object-cover"
              containerClassName="w-full h-full flex items-center justify-center bg-indigo-50"
              fallback={<i className="fa-solid fa-compact-disc text-5xl text-indigo-300"></i>}
              lazy={false}
            />
          </button>
        </div>

        {/* Title and credits */}
        <div className="px-6 text-center shrink-0">
          {player.submissionId ? (
            <button onClick={() => onNavigateToSong?.(player.submissionId!)} className="block max-w-full mx-auto text-lg font-bold text-slate-800 hover:underline leading-tight">
              {player.title}
            </button>
          ) : (
            <p className="text-lg font-bold text-slate-800 leading-tight">{player.title}</p>
          )}
          <p className="text-sm text-slate-500 mt-0.5 flex items-center justify-center gap-1.5 flex-wrap">
            {player.camperId ? (
              <button onClick={() => onNavigateToCamper?.(player.camperId!)} className="hover:underline hover:text-slate-700">{player.artist}</button>
            ) : <span>{player.artist}</span>}
            {!!bocaCount && bocaCount > 0 && (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 bg-amber-100 rounded-full px-1.5 py-0.5"><i className="fa-solid fa-star text-[8px]"></i>{bocaCount}</span>
            )}
          </p>
          {player.assignmentTitle && (
            player.assignmentId ? (
              <button onClick={() => onNavigateToAssignment?.(player.assignmentId!)} className="mt-1 text-[10px] font-bold uppercase tracking-widest text-slate-400 hover:text-indigo-600 truncate max-w-full">
                {player.assignmentTitle}
              </button>
            ) : (
              <p className="mt-1 text-[10px] font-bold uppercase tracking-widest text-slate-400 truncate">{player.assignmentTitle}</p>
            )
          )}
        </div>

        {/* Seek */}
        <div className="px-6 pt-4 shrink-0">
          <input
            type="range"
            min={0}
            max={playback.duration || 0}
            step={0.1}
            value={playback.time}
            onChange={e => playback.seek(Number(e.target.value))}
            aria-label="Seek"
            className="camp-range w-full"
            style={{ '--pct': `${pct}%` } as React.CSSProperties}
          />
          <div className="flex justify-between text-[11px] text-slate-500 tabular-nums mt-1.5">
            <span>{formatTime(playback.time)}</span>
            <span>{formatTime(playback.duration)}</span>
          </div>
        </div>

        {/* Transport */}
        <div className="flex items-center justify-center gap-5 pt-1 shrink-0">
          <button onClick={onPrev} title={hasHistory && playback.time <= 3 ? "Previous song" : "Restart song"} className="w-10 h-10 rounded-full flex items-center justify-center text-slate-600 hover:text-indigo-600 disabled:opacity-30 disabled:hover:text-slate-600 transition-colors">
            <i className="fa-solid fa-backward-step"></i>
          </button>
          <button
            onClick={playback.toggle}
            disabled={isLoading}
            title={playback.isPlaying ? 'Pause (Space)' : 'Play (Space)'}
            className="w-14 h-14 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white flex items-center justify-center shadow-lg hover:scale-105 active:scale-95 transition disabled:opacity-60"
          >
            <i className={`fa-solid ${isLoading ? 'fa-spinner fa-spin' : playback.isPlaying ? 'fa-pause' : 'fa-play ml-0.5'} text-lg`}></i>
          </button>
          <button onClick={onNext} disabled={!canNext} title="Next" className="w-10 h-10 rounded-full flex items-center justify-center text-slate-600 hover:text-indigo-600 disabled:opacity-30 disabled:hover:text-slate-600 transition-colors">
            <i className="fa-solid fa-forward-step"></i>
          </button>
        </div>

        {/* Volume */}
        <div className="px-6 pt-2 flex items-center gap-2 shrink-0">
          <button onClick={playback.toggleMute} title={vol === 0 ? 'Unmute' : 'Mute'} className="w-6 text-slate-400 hover:text-slate-700 text-xs">
            <i className={`fa-solid ${vol === 0 ? 'fa-volume-xmark' : vol < 0.5 ? 'fa-volume-low' : 'fa-volume-high'}`}></i>
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={vol}
            onChange={e => playback.setVolume(Number(e.target.value))}
            aria-label="Volume"
            className="camp-range flex-1"
            style={{ '--pct': `${vol * 100}%` } as React.CSSProperties}
          />
        </div>

        {/* Camp actions */}
        <div className="flex items-center justify-center gap-1 pt-2 pb-3 shrink-0">
          {player.submissionId && onToggleFavorite && (
            <button onClick={() => onToggleFavorite(player.submissionId!)} title={isFavorited ? 'Remove from favorites' : 'Add to favorites'} className={`${act} ${isFavorited ? 'text-red-500' : 'text-slate-400 hover:text-red-400 hover:bg-red-50'}`}>
              <i className={`${isFavorited ? 'fa-solid' : 'fa-regular'} fa-heart text-sm`}></i>
            </button>
          )}
          {player.submissionId && playlists && onAddToPlaylist && (
            <PlaylistPickerButton submissionId={player.submissionId} versionId={player.versionId} playlists={playlists} onAddToPlaylist={onAddToPlaylist} onCreatePlaylist={onCreatePlaylist} size="md" />
          )}
          {(onStartJukebox || onStopJukebox) && (
            <button
              onClick={isJukeboxMode ? onStopJukebox : onStartJukebox}
              title={isJukeboxMode ? 'Stop Camp Radio' : 'Start Camp Radio'}
              className={`${act} ${isJukeboxMode ? 'text-amber-600 bg-amber-100' : 'text-slate-400 hover:text-amber-600 hover:bg-amber-50'}`}
            >
              <i className="fa-solid fa-radio text-sm"></i>
            </button>
          )}
        </div>

        {/* Up next / Lyrics */}
        <div className="px-4 pb-4 flex-1 min-h-[12rem] flex flex-col">
          <div className="flex items-stretch border border-slate-200 rounded-lg overflow-hidden shrink-0 text-[11px] font-bold uppercase tracking-widest">
            <button onClick={() => setTab('queue')} className={`flex-1 py-2 transition-colors ${tab === 'queue' ? 'bg-indigo-50 text-indigo-700' : 'text-slate-500 hover:bg-slate-50'}`}>
              Up next · {queue.length}
            </button>
            {hasLyrics && (
              <button onClick={() => setTab('lyrics')} className={`flex-1 py-2 border-l border-slate-200 transition-colors ${tab === 'lyrics' ? 'bg-indigo-50 text-indigo-700' : 'text-slate-500 hover:bg-slate-50'}`}>
                Lyrics
              </button>
            )}
          </div>

          {tab === 'queue' ? (
            queue.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center gap-2 py-6 text-slate-400">
                <i className="fa-solid fa-list text-xl"></i>
                <p className="text-xs">{isJukeboxMode ? 'Camp Radio picks the next song.' : 'Nothing up next. Add songs from any song list.'}</p>
              </div>
            ) : (
              <>
                <ul className="mt-2 space-y-0.5">
                  {queue.map((t, i) => (
                    <li
                      key={`${t.src}-${i}`}
                      draggable={!!onReorderQueue}
                      onDragStart={() => setDragIndex(i)}
                      onDragOver={e => { e.preventDefault(); setOverIndex(i); }}
                      onDrop={() => { if (dragIndex !== null && dragIndex !== i) onReorderQueue?.(dragIndex, i); setDragIndex(null); setOverIndex(null); }}
                      onDragEnd={() => { setDragIndex(null); setOverIndex(null); }}
                      className={`group/q flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-slate-50 ${overIndex === i && dragIndex !== null && dragIndex !== i ? 'ring-1 ring-indigo-400' : ''} ${dragIndex === i ? 'opacity-40' : ''}`}
                    >
                      <span className="w-4 text-[10px] text-slate-300 tabular-nums text-right">{i + 1}</span>
                      <div className="w-8 h-8 rounded overflow-hidden shrink-0 ring-1 ring-slate-200">
                        <ArtworkImage
                          fileId={t.artworkFileId}
                          fallbackUrl={t.artworkUrl}
                          alt=""
                          className="w-full h-full object-cover"
                          containerClassName="w-full h-full flex items-center justify-center bg-indigo-50"
                          fallback={<i className="fa-solid fa-music text-[10px] text-indigo-300"></i>}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-semibold text-slate-800 leading-tight">{t.title}</p>
                        <p className="truncate text-[11px] text-slate-500">{t.artist}</p>
                      </div>
                      <button onClick={() => onRemoveFromQueue(i)} title="Remove from queue" className="w-6 h-6 rounded-full flex items-center justify-center text-slate-300 hover:text-red-500 opacity-0 group-hover/q:opacity-100 focus:opacity-100 transition">
                        <i className="fa-solid fa-xmark text-xs"></i>
                      </button>
                    </li>
                  ))}
                </ul>
                {onClearQueue && (
                  <button onClick={onClearQueue} className="mt-2 self-end text-[10px] font-bold uppercase tracking-widest text-slate-400 hover:text-red-500">Clear queue</button>
                )}
              </>
            )
          ) : (
            <div className="mt-3 text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
              {lyricsLoading ? (
                <p className="text-slate-400 text-xs flex items-center gap-2"><i className="fa-solid fa-spinner fa-spin"></i>Loading lyrics…</p>
              ) : lyrics ? lyrics.map((seg, i) =>
                seg.text === '\n' ? <br key={i} /> :
                seg.bold && seg.italic ? <strong key={i}><em>{seg.text}</em></strong> :
                seg.bold ? <strong key={i}>{seg.text}</strong> :
                seg.italic ? <em key={i}>{seg.text}</em> :
                <span key={i}>{seg.text}</span>
              ) : (
                <p className="text-slate-400 text-xs">Couldn't load the lyrics.</p>
              )}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};

export default PlayerDock;
