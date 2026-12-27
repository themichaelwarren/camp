import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import ArtworkImage from './ArtworkImage';
import Marquee from './Marquee';
import PlaylistPickerButton from './PlaylistPickerButton';
import { buildPath } from '../router';
import { formatTime, Playback } from './usePlayback';
import { LyricsText, useLyrics } from './playerParts';
import type { PlayerTrack } from './PlayerBar';

interface PlayerSheetProps {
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
  onClose: () => void;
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

const PULL_TO_CLOSE = 90;

/** The nearest ancestor that scrolls on its own (the sheet's body on a phone, the right column on its side). */
const scrollParent = (el: HTMLElement | null): HTMLElement | null => {
  for (let n = el?.parentElement ?? null; n; n = n.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(n).overflowY) && n.scrollHeight > n.clientHeight) return n;
  }
  return null;
};

/**
 * The full-screen player on phones. Same pieces as the side panel (PlayerDock), laid out like the docs
 * player's sheet: a header with the close button (so nothing sits on the cover), one scrolling body,
 * big touch targets, and a queue you can reorder by its grip.
 */
const PlayerSheet: React.FC<PlayerSheetProps> = ({
  player, queue, playback, isLoading, hasHistory, canNext, isJukeboxMode, lyricsDocUrl, bocaCount, isFavorited, playlists,
  onPrev, onNext, onClose, onStartJukebox, onStopJukebox, onToggleFavorite, onAddToPlaylist, onCreatePlaylist,
  onRemoveFromQueue, onReorderQueue, onClearQueue, onNavigateToSong, onNavigateToCamper, onNavigateToAssignment,
}) => {
  const hasLyrics = !!lyricsDocUrl;
  const [tab, setTab] = useState<'queue' | 'lyrics'>(hasLyrics ? 'lyrics' : 'queue');
  const { lyrics, loading: lyricsLoading } = useLyrics(lyricsDocUrl);
  const [copied, setCopied] = useState(false);
  const [drag, setDrag] = useState<{ from: number; k: number } | null>(null);
  const [pullY, setPullY] = useState(0);
  const pullStart = useRef<number | null>(null);
  const listRef = useRef<HTMLOListElement>(null);

  // A new song with no lyrics can't stay on the Lyrics tab
  useEffect(() => { if (!hasLyrics) setTab(t => (t === 'lyrics' ? 'queue' : t)); }, [hasLyrics]);

  // Keep the page behind from scrolling, and close on Esc (a ref, so playback ticks don't re-run this)
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeRef.current(); };
    window.addEventListener('keydown', onKey);
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = before; };
  }, []);

  const share = () => {
    if (!player.submissionId) return;
    const url = `${window.location.origin}${buildPath('song-detail', player.submissionId, player.title)}`;
    if (navigator.share) { navigator.share({ title: player.title, url }).catch(() => undefined); return; }
    navigator.clipboard.writeText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800); });
  };

  // Dragging by the grip: k = how many of the other rows sit above the finger (same math as the docs player's queue)
  const overK = (y: number, from: number) => {
    let k = 0;
    listRef.current?.querySelectorAll<HTMLElement>('li[data-i]').forEach(r => {
      if (Number(r.dataset.i) === from) return;
      const b = r.getBoundingClientRect();
      if (y > b.top + b.height / 2) k++;
    });
    return k;
  };
  const autoScroll = (y: number) => {
    const box = scrollParent(listRef.current);
    if (!box) return;
    const r = box.getBoundingClientRect();
    if (y < r.top + 56) box.scrollTop -= 14;
    else if (y > r.bottom - 56) box.scrollTop += 14;
  };
  let lineAt = -1;
  let lineAfter = false;
  if (drag && drag.k !== drag.from) {
    const others = queue.map((_, i) => i).filter(i => i !== drag.from);
    if (drag.k < others.length) lineAt = others[drag.k];
    else { lineAt = others[others.length - 1]; lineAfter = true; }
  }

  const pct = playback.duration ? Math.min(100, (playback.time / playback.duration) * 100) : 0;
  const vol = playback.muted ? 0 : playback.volume;

  return createPortal(
    <div
      className="camp-sheet"
      role="dialog"
      aria-modal="true"
      aria-label="Now playing"
      style={pullY ? { transform: `translateY(${pullY}px)`, opacity: Math.max(0.4, 1 - pullY / 400), transition: 'none' } : { transition: 'transform 0.25s ease-out' }}
    >
      <header
        className="camp-sheet-head"
        onTouchStart={e => { pullStart.current = e.touches[0].clientY; }}
        onTouchMove={e => { if (pullStart.current !== null) setPullY(Math.max(0, e.touches[0].clientY - pullStart.current)); }}
        onTouchEnd={() => { if (pullY > PULL_TO_CLOSE) onClose(); pullStart.current = null; setPullY(0); }}
        onTouchCancel={() => { pullStart.current = null; setPullY(0); }}
      >
        <button onClick={onClose} className="camp-sheet-btn" aria-label="Minimize player"><i className="fa-solid fa-chevron-down"></i></button>
        <p className="camp-sheet-label">
          {isJukeboxMode ? <><span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>On air</> : 'Now playing'}
        </p>
        {player.submissionId ? (
          <button onClick={share} className={`camp-sheet-btn ${copied ? 'is-on' : ''}`} aria-label={copied ? 'Link copied' : 'Share song'}>
            <i className={`fa-solid ${copied ? 'fa-check' : 'fa-share-from-square'}`}></i>
          </button>
        ) : <span className="w-11" aria-hidden="true" />}
      </header>

      <div className="camp-sheet-body">
        <section className="camp-sheet-now">
          <div className="camp-sheet-art">
            <ArtworkImage thumb={800}
              fileId={player.artworkFileId}
              fallbackUrl={player.artworkUrl}
              alt={`${player.title} artwork`}
              className="w-full h-full object-cover"
              containerClassName="w-full h-full flex items-center justify-center bg-indigo-50"
              fallback={<i className="fa-solid fa-compact-disc text-5xl text-indigo-300"></i>}
              lazy={false}
            />
          </div>

          <div className="camp-sheet-meta">
            {player.submissionId ? (
              <button onClick={() => onNavigateToSong?.(player.submissionId!)} className="camp-sheet-title"><Marquee>{player.title}</Marquee></button>
            ) : (
              <p className="camp-sheet-title"><Marquee>{player.title}</Marquee></p>
            )}
            <p className="camp-sheet-sub">
              {player.camperId ? (
                <button onClick={() => onNavigateToCamper?.(player.camperId!)} className="min-w-0 truncate">{player.artist}</button>
              ) : <span className="min-w-0 truncate">{player.artist}</span>}
              {!!bocaCount && bocaCount > 0 && (
                <span className="shrink-0 inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 bg-amber-100 rounded-full px-1.5 py-0.5"><i className="fa-solid fa-star text-[8px]"></i>{bocaCount}</span>
              )}
            </p>
            {player.assignmentTitle && (
              player.assignmentId ? (
                <button onClick={() => onNavigateToAssignment?.(player.assignmentId!)} className="mt-1 max-w-full truncate text-[10px] font-bold uppercase tracking-widest text-slate-400">{player.assignmentTitle}</button>
              ) : (
                <p className="mt-1 truncate text-[10px] font-bold uppercase tracking-widest text-slate-400">{player.assignmentTitle}</p>
              )
            )}
          </div>

          <div className="camp-sheet-seek">
            <input
              type="range"
              min={0}
              max={playback.duration || 0}
              step={0.1}
              value={playback.time}
              onChange={e => playback.seek(Number(e.target.value))}
              aria-label="Seek"
              className="camp-range"
              style={{ '--pct': `${pct}%` } as React.CSSProperties}
            />
            <div className="camp-sheet-times"><span>{formatTime(playback.time)}</span><span>{formatTime(playback.duration)}</span></div>
          </div>

          <div className="camp-sheet-transport">
            <button onClick={onPrev} className="camp-sheet-btn !w-12 !h-12 text-lg !text-slate-600" aria-label={hasHistory && playback.time <= 3 ? 'Previous song' : 'Restart song'}>
              <i className="fa-solid fa-backward-step"></i>
            </button>
            <button onClick={playback.toggle} disabled={isLoading} className="camp-sheet-play text-xl" aria-label={playback.isPlaying ? 'Pause' : 'Play'}>
              <i className={`fa-solid ${isLoading ? 'fa-spinner fa-spin' : playback.isPlaying ? 'fa-pause' : 'fa-play ml-0.5'}`}></i>
            </button>
            <button onClick={onNext} disabled={!canNext} className="camp-sheet-btn !w-12 !h-12 text-lg !text-slate-600" aria-label="Next song">
              <i className="fa-solid fa-forward-step"></i>
            </button>
          </div>

          <div className="camp-sheet-actions">
            {player.submissionId && onToggleFavorite && (
              <button onClick={() => onToggleFavorite(player.submissionId!)} className={`camp-sheet-btn ${isFavorited ? '!text-red-500' : ''}`} aria-label={isFavorited ? 'Remove from favorites' : 'Add to favorites'} aria-pressed={!!isFavorited}>
                <i className={`${isFavorited ? 'fa-solid' : 'fa-regular'} fa-heart`}></i>
              </button>
            )}
            {player.submissionId && playlists && onAddToPlaylist && (
              <PlaylistPickerButton submissionId={player.submissionId} versionId={player.versionId} playlists={playlists} onAddToPlaylist={onAddToPlaylist} onCreatePlaylist={onCreatePlaylist} size="md" className="!w-11 !h-11" />
            )}
            {(onStartJukebox || onStopJukebox) && (
              <button onClick={isJukeboxMode ? onStopJukebox : onStartJukebox} className={`camp-sheet-btn ${isJukeboxMode ? '!text-amber-600 !bg-amber-100' : ''}`} aria-label={isJukeboxMode ? 'Stop Camp Radio' : 'Start Camp Radio'} aria-pressed={!!isJukeboxMode}>
                <i className="fa-solid fa-radio"></i>
              </button>
            )}
          </div>

          <div className="camp-sheet-volume">
            <button onClick={playback.toggleMute} className="w-6 text-slate-400 text-xs" aria-label={vol === 0 ? 'Unmute' : 'Mute'}>
              <i className={`fa-solid ${vol === 0 ? 'fa-volume-xmark' : vol < 0.5 ? 'fa-volume-low' : 'fa-volume-high'}`}></i>
            </button>
            <input
              type="range" min={0} max={1} step={0.02} value={vol}
              onChange={e => playback.setVolume(Number(e.target.value))}
              aria-label="Volume" className="camp-range flex-1"
              style={{ '--pct': `${vol * 100}%` } as React.CSSProperties}
            />
          </div>
        </section>

        <section className="camp-sheet-side">
          <div className="camp-sheet-tabs" role="tablist">
            {hasLyrics && (
              <button role="tab" aria-selected={tab === 'lyrics'} onClick={() => setTab('lyrics')} className={tab === 'lyrics' ? 'is-on' : ''}>Lyrics</button>
            )}
            <button role="tab" aria-selected={tab === 'queue'} onClick={() => setTab('queue')} className={tab === 'queue' ? 'is-on' : ''}>Up next · {queue.length}</button>
          </div>

          {tab === 'lyrics' && hasLyrics ? (
            <div className="camp-sheet-lyrics"><LyricsText lyrics={lyrics} loading={lyricsLoading} /></div>
          ) : queue.length === 0 ? (
            <div className="camp-sheet-empty">
              <div><i className="fa-solid fa-list text-xl mb-2"></i></div>
              <p>{isJukeboxMode ? 'Camp Radio picks the next song.' : 'Nothing up next. Add songs from any song list.'}</p>
            </div>
          ) : (
            <>
              <ol className={`camp-sheet-queue${drag ? ' is-dragging' : ''}`} ref={listRef}>
                {queue.map((t, i) => (
                  <li
                    key={`${t.src}-${i}`}
                    data-i={i}
                    className={[drag?.from === i && 'is-drag', lineAt === i && (lineAfter ? 'drop-after' : 'drop-before')].filter(Boolean).join(' ')}
                  >
                    {onReorderQueue && queue.length > 1 ? (
                      <button
                        className="camp-sheet-grip"
                        aria-label={`Drag to reorder ${t.title}`}
                        onPointerDown={e => {
                          e.preventDefault();
                          e.currentTarget.setPointerCapture(e.pointerId);
                          setDrag({ from: i, k: i });
                        }}
                        onPointerMove={e => {
                          if (!drag) return;
                          autoScroll(e.clientY);
                          const k = overK(e.clientY, drag.from);
                          if (k !== drag.k) setDrag({ ...drag, k });
                        }}
                        onPointerUp={() => {
                          if (drag && drag.k !== drag.from) onReorderQueue(drag.from, drag.k);
                          setDrag(null);
                        }}
                        onPointerCancel={() => setDrag(null)}
                      >
                        <i className="fa-solid fa-grip-vertical text-sm"></i>
                      </button>
                    ) : <span className="w-2" aria-hidden="true" />}
                    <div className="camp-sheet-q-art">
                      <ArtworkImage
                        fileId={t.artworkFileId}
                        fallbackUrl={t.artworkUrl}
                        alt=""
                        className="w-full h-full object-cover"
                        containerClassName="w-full h-full flex items-center justify-center bg-indigo-50"
                        fallback={<i className="fa-solid fa-music text-xs text-indigo-300"></i>}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold leading-tight">{t.title}</p>
                      <p className="truncate text-xs text-slate-500">{t.artist}</p>
                    </div>
                    <button onClick={() => onRemoveFromQueue(i)} className="camp-sheet-btn" aria-label={`Remove ${t.title} from the queue`}>
                      <i className="fa-solid fa-xmark"></i>
                    </button>
                  </li>
                ))}
              </ol>
              {onClearQueue && (
                <button onClick={onClearQueue} className="self-end min-h-11 px-3 text-[11px] font-bold uppercase tracking-widest text-slate-400">Clear queue</button>
              )}
            </>
          )}
        </section>
      </div>
    </div>,
    document.body
  );
};

export default PlayerSheet;
