import React, { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import ArtworkImage from './ArtworkImage';
import Marquee from './Marquee';
import { buildPath } from '../router';
import { DocTextSegment } from '../types';
import { fetchDocContent, extractDocIdFromUrl } from '../services/googleService';

interface Track {
  src: string;
  title: string;
  artist: string;
  camperId?: string;
  submissionId?: string;
  versionId?: string;
  assignmentTitle?: string;
  artworkFileId?: string;
  artworkUrl?: string;
}

interface NowPlayingOverlayProps {
  player: Track;
  queue: Track[];
  audioRef: React.RefObject<HTMLAudioElement>;
  userPausedRef?: React.MutableRefObject<boolean>;
  isLoading?: boolean;
  onClose: () => void;
  onPlayNext: () => void;
  onPlayPrevious?: () => void;
  hasHistory?: boolean;
  onRemoveFromQueue: (index: number) => void;
  onReorderQueue?: (fromIndex: number, toIndex: number) => void;
  onClearQueue?: () => void;
  onNavigateToSong?: (submissionId: string) => void;
  onNavigateToCamper?: (camperId: string) => void;
  onNavigateToAssignment?: (assignmentId: string) => void;
  isJukeboxMode?: boolean;
  onStartJukebox?: () => void;
  onStopJukebox?: () => void;
  lyricsDocUrl?: string;
  bocaCount?: number;
  isFavorited?: boolean;
  onToggleFavorite?: (submissionId: string) => void;
  playlists?: { id: string; title: string }[];
  onAddToPlaylist?: (submissionId: string, playlistId: string, versionId?: string) => void;
  onCreatePlaylist?: (title: string) => void;
}

const formatTime = (seconds: number) => {
  if (!isFinite(seconds) || seconds < 0) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
};

const NowPlayingOverlay: React.FC<NowPlayingOverlayProps> = ({
  player,
  queue,
  audioRef,
  userPausedRef,
  isLoading,
  onClose,
  onPlayNext,
  onPlayPrevious,
  hasHistory,
  onRemoveFromQueue,
  onReorderQueue,
  onClearQueue,
  onNavigateToSong,
  onNavigateToCamper,
  onNavigateToAssignment,
  isJukeboxMode,
  onStartJukebox,
  onStopJukebox,
  lyricsDocUrl,
  bocaCount,
  isFavorited,
  onToggleFavorite,
  playlists,
  onAddToPlaylist,
  onCreatePlaylist
}) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [showQueue, setShowQueue] = useState(true);
  const [sidePanel, setSidePanel] = useState<'queue' | 'lyrics'>('lyrics');
  const [lyrics, setLyrics] = useState<DocTextSegment[] | null>(null);
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMobile] = useState(() => /iPhone|iPad|iPod|Android/i.test(navigator.userAgent));
  const [showCopied, setShowCopied] = useState(false);
  const [isCompact, setIsCompact] = useState(() => window.innerHeight < 480);
  const [isShort, setIsShort] = useState(() => window.innerHeight >= 480 && window.innerHeight < 700);
  const [showStickyMini, setShowStickyMini] = useState(false);
  const [showPlaylistPicker, setShowPlaylistPicker] = useState(false);
  const [addedToPlaylistId, setAddedToPlaylistId] = useState<string | null>(null);
  const [showCreatePlaylist, setShowCreatePlaylist] = useState(false);
  const [newPlaylistTitle, setNewPlaylistTitle] = useState('');
  const newPlaylistInputRef = useRef<HTMLInputElement>(null);
  const playlistPickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mqCompact = window.matchMedia('(max-height: 479px)');
    const mqShort = window.matchMedia('(min-height: 480px) and (max-height: 699px)');
    const handleCompact = (e: MediaQueryListEvent) => setIsCompact(e.matches);
    const handleShort = (e: MediaQueryListEvent) => setIsShort(e.matches);
    mqCompact.addEventListener('change', handleCompact);
    mqShort.addEventListener('change', handleShort);
    return () => {
      mqCompact.removeEventListener('change', handleCompact);
      mqShort.removeEventListener('change', handleShort);
    };
  }, []);

  // Click-outside for playlist picker
  useEffect(() => {
    if (!showPlaylistPicker) return;
    const handler = (e: MouseEvent) => {
      if (playlistPickerRef.current && !playlistPickerRef.current.contains(e.target as Node)) {
        setShowPlaylistPicker(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [showPlaylistPicker]);

  useEffect(() => {
    if (showCreatePlaylist) newPlaylistInputRef.current?.focus();
  }, [showCreatePlaylist]);

  // Reset "added" feedback when song changes
  useEffect(() => {
    setAddedToPlaylistId(null);
    setShowPlaylistPicker(false);
    setShowCreatePlaylist(false);
    setNewPlaylistTitle('');
  }, [player.submissionId]);

  // Sticky mini player: show compact controls when user scrolls past player on mobile
  // One-way activation — only scroll triggers show; tap-to-expand dismisses
  const stickyActiveRef = useRef(false);
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container || isCompact) return;
    if (!showQueue) {
      stickyActiveRef.current = false;
      setShowStickyMini(false);
      return;
    }
    const handleScroll = () => {
      if (window.innerWidth >= 768 || stickyActiveRef.current) return;
      if (container.scrollTop > 100) {
        stickyActiveRef.current = true;
        setShowStickyMini(true);
        // After controls hide, reset scroll so side panel starts from top
        requestAnimationFrame(() => { container.scrollTop = 0; });
      }
    };
    container.addEventListener('scroll', handleScroll, { passive: true });
    return () => container.removeEventListener('scroll', handleScroll);
  }, [isCompact, showQueue]);

  const handleExpandPlayer = useCallback(() => {
    stickyActiveRef.current = false;
    setShowStickyMini(false);
    requestAnimationFrame(() => {
      scrollContainerRef.current?.scrollTo({ top: 0 });
    });
  }, []);

  const handleShare = useCallback(() => {
    if (!player.submissionId) return;
    const path = buildPath('song-detail', player.submissionId, player.title);
    const url = `${window.location.origin}${path}`;
    navigator.clipboard.writeText(url).then(() => {
      setShowCopied(true);
      setTimeout(() => setShowCopied(false), 2000);
    });
  }, [player.submissionId, player.title]);

  // Swipe-to-remove state for queue items (iOS-style reveal)
  const swipeStartX = useRef<number | null>(null);
  const swipeStartY = useRef<number | null>(null);
  const swipeLocked = useRef(false); // locks to horizontal once direction is determined
  const [swipeOffsets, setSwipeOffsets] = useState<Record<number, number>>({});
  const [openSwipeIndex, setOpenSwipeIndex] = useState<number | null>(null);
  const [removingIndex, setRemovingIndex] = useState<number | null>(null);
  const SWIPE_SNAP = 72; // px to reveal delete button

  // Touch-based drag reorder state (mobile)
  const touchDragIndex = useRef<number | null>(null);
  const touchDragClone = useRef<HTMLDivElement | null>(null);
  const queueItemRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [touchDragOver, setTouchDragOver] = useState<number | null>(null);
  const [touchDragging, setTouchDragging] = useState<number | null>(null);

  const handleDragHandleTouchStart = useCallback((e: React.TouchEvent, index: number) => {
    e.stopPropagation(); // prevent swipe-to-delete
    e.preventDefault(); // prevent text selection
    window.getSelection()?.removeAllRanges();
    touchDragIndex.current = index;
    setTouchDragging(index);
    setTouchDragOver(index);

    // Create a floating clone of the item
    const el = queueItemRefs.current[index];
    if (el) {
      const rect = el.getBoundingClientRect();
      const clone = el.cloneNode(true) as HTMLDivElement;
      clone.style.position = 'fixed';
      clone.style.left = `${rect.left}px`;
      clone.style.top = `${rect.top}px`;
      clone.style.width = `${rect.width}px`;
      clone.style.height = `${rect.height}px`;
      clone.style.zIndex = '99999';
      clone.style.opacity = '0.9';
      clone.style.boxShadow = '0 8px 24px rgba(0,0,0,0.2)';
      clone.style.borderRadius = '8px';
      clone.style.pointerEvents = 'none';
      clone.style.transition = 'none';
      clone.style.transform = 'scale(1.03)';
      document.body.appendChild(clone);
      touchDragClone.current = clone;
    }
  }, []);

  const handleDragHandleTouchMove = useCallback((e: React.TouchEvent) => {
    if (touchDragIndex.current === null) return;
    e.preventDefault();
    const touch = e.touches[0];

    // Move clone to follow finger
    if (touchDragClone.current) {
      touchDragClone.current.style.top = `${touch.clientY - (touchDragClone.current.offsetHeight / 2)}px`;
    }

    // Determine which item we're hovering over
    for (let i = 0; i < queueItemRefs.current.length; i++) {
      const ref = queueItemRefs.current[i];
      if (ref) {
        const rect = ref.getBoundingClientRect();
        if (touch.clientY >= rect.top && touch.clientY <= rect.bottom) {
          setTouchDragOver(i);
          break;
        }
      }
    }
  }, []);

  const handleDragHandleTouchEnd = useCallback(() => {
    if (touchDragIndex.current !== null && touchDragOver !== null && touchDragIndex.current !== touchDragOver) {
      onReorderQueue?.(touchDragIndex.current, touchDragOver);
    }
    // Clean up clone
    if (touchDragClone.current) {
      document.body.removeChild(touchDragClone.current);
      touchDragClone.current = null;
    }
    touchDragIndex.current = null;
    setTouchDragging(null);
    setTouchDragOver(null);
  }, [touchDragOver, onReorderQueue]);

  // Prevent background page scroll while overlay is open
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);

  // Fetch lyrics when track changes
  useEffect(() => {
    if (!lyricsDocUrl) { setLyrics(null); return; }
    const docId = extractDocIdFromUrl(lyricsDocUrl);
    if (!docId) { setLyrics(null); return; }
    setLyricsLoading(true);
    fetchDocContent(docId)
      .then(setLyrics)
      .catch(() => setLyrics(null))
      .finally(() => setLyricsLoading(false));
  }, [lyricsDocUrl]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    setIsPlaying(!audio.paused);
    setCurrentTime(audio.currentTime);
    setDuration(audio.duration || 0);
    setVolume(audio.volume);

    const onTimeUpdate = () => setCurrentTime(audio.currentTime);
    const onDurationChange = () => setDuration(audio.duration || 0);
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('durationchange', onDurationChange);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);

    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('durationchange', onDurationChange);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
    };
  }, [audioRef, player.src]);

  const togglePlayPause = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      if (userPausedRef) userPausedRef.current = false;
      audio.play();
    } else {
      if (userPausedRef) userPausedRef.current = true;
      audio.pause();
    }
  }, [audioRef, userPausedRef]);

  const handleSeek = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const audio = audioRef.current;
    if (!audio) return;
    const time = parseFloat(e.target.value);
    audio.currentTime = time;
    setCurrentTime(time);
  }, [audioRef]);

  const handleVolumeChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const audio = audioRef.current;
    if (!audio) return;
    const vol = parseFloat(e.target.value);
    audio.volume = vol;
    setVolume(vol);
  }, [audioRef]);

  // Swipe-to-remove handlers (iOS-style snap-to-reveal)
  const handleSwipeStart = useCallback((e: React.TouchEvent, index: number) => {
    // Close any other open swipe first
    if (openSwipeIndex !== null && openSwipeIndex !== index) {
      setSwipeOffsets(prev => ({ ...prev, [openSwipeIndex]: 0 }));
      setOpenSwipeIndex(null);
    }
    swipeStartX.current = e.touches[0].clientX;
    swipeStartY.current = e.touches[0].clientY;
    swipeLocked.current = false;
    const startOffset = openSwipeIndex === index ? -SWIPE_SNAP : 0;
    setSwipeOffsets(prev => ({ ...prev, [index]: startOffset }));
  }, [openSwipeIndex, SWIPE_SNAP]);

  const handleSwipeMove = useCallback((e: React.TouchEvent, index: number) => {
    if (swipeStartX.current === null) return;
    const dx = e.touches[0].clientX - swipeStartX.current;
    const dy = e.touches[0].clientY - (swipeStartY.current || 0);
    // Determine direction on first significant move
    if (!swipeLocked.current) {
      if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 5) {
        // Vertical scroll — abort swipe
        swipeStartX.current = null;
        return;
      }
      if (Math.abs(dx) > 5) swipeLocked.current = true;
      else return;
    }
    e.preventDefault(); // prevent scroll while swiping horizontally
    const base = openSwipeIndex === index ? -SWIPE_SNAP : 0;
    const raw = base + dx;
    // Clamp: no right overshoot, allow pulling far left for full-swipe delete
    const clamped = Math.min(0, raw);
    setSwipeOffsets(prev => ({ ...prev, [index]: clamped }));
  }, [openSwipeIndex, SWIPE_SNAP]);

  const handleSwipeDelete = useCallback((index: number) => {
    setRemovingIndex(index);
    setSwipeOffsets(prev => ({ ...prev, [index]: -500 }));
    setTimeout(() => {
      onRemoveFromQueue(index);
      setRemovingIndex(null);
      setOpenSwipeIndex(null);
      setSwipeOffsets(prev => { const next = { ...prev }; delete next[index]; return next; });
    }, 250);
  }, [onRemoveFromQueue]);

  const handleSwipeEnd = useCallback((index: number) => {
    const offset = swipeOffsets[index] || 0;
    if (offset < -SWIPE_SNAP * 2.5) {
      // Full swipe — delete immediately
      handleSwipeDelete(index);
    } else if (offset < -SWIPE_SNAP * 0.4) {
      // Snap open — reveal delete button
      setSwipeOffsets(prev => ({ ...prev, [index]: -SWIPE_SNAP }));
      setOpenSwipeIndex(index);
    } else {
      // Snap closed
      setSwipeOffsets(prev => ({ ...prev, [index]: 0 }));
      setOpenSwipeIndex(prev => prev === index ? null : prev);
    }
    swipeStartX.current = null;
    swipeStartY.current = null;
    swipeLocked.current = false;
  }, [swipeOffsets, SWIPE_SNAP, handleSwipeDelete]);

  // Close on Escape
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === ' ') { e.preventDefault(); togglePlayPause(); }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose, togglePlayPause]);

  const seekPercent = duration > 0 ? (currentTime / duration) * 100 : 0;

  // Pull-down-to-dismiss gesture (works from handle + content when scrolled to top)
  const dragStartY = useRef<number | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const isDragging = dragStartY.current !== null;
  const pullDismissActive = useRef(false); // true once we've committed to a pull-dismiss
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  // Handle-only: always starts pull-dismiss
  const handleHandleTouchStart = useCallback((e: React.TouchEvent) => {
    dragStartY.current = e.touches[0].clientY;
    pullDismissActive.current = true;
    setDragOffsetY(0);
  }, []);

  // Content area: starts pull-dismiss only when scrolled to top
  const handleContentTouchStart = useCallback((e: React.TouchEvent) => {
    const container = scrollContainerRef.current;
    if (container && container.scrollTop <= 0) {
      dragStartY.current = e.touches[0].clientY;
      pullDismissActive.current = false; // not yet — wait for direction
    }
  }, []);

  const handleContentTouchMove = useCallback((e: React.TouchEvent) => {
    if (dragStartY.current === null) return;
    const delta = e.touches[0].clientY - dragStartY.current;

    if (!pullDismissActive.current) {
      // Determine intent: if pulling down and container is at top, activate pull-dismiss
      const container = scrollContainerRef.current;
      if (delta > 8 && container && container.scrollTop <= 0) {
        pullDismissActive.current = true;
      } else if (delta < -5 || (container && container.scrollTop > 0)) {
        // Scrolling up or container not at top — cancel
        dragStartY.current = null;
        return;
      } else {
        return; // waiting for clear direction
      }
    }

    e.preventDefault();
    setDragOffsetY(Math.max(0, e.touches[0].clientY - dragStartY.current));
  }, []);

  const handleContentTouchEnd = useCallback(() => {
    if (pullDismissActive.current && dragOffsetY > (showStickyMini ? 60 : 120)) {
      if (showStickyMini) {
        handleExpandPlayer();
      } else {
        onClose();
      }
    }
    dragStartY.current = null;
    pullDismissActive.current = false;
    setDragOffsetY(0);
  }, [dragOffsetY, onClose, showStickyMini, handleExpandPlayer]);

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] bg-slate-100 flex flex-col animate-in slide-in-from-bottom duration-300"
      style={{
        transform: dragOffsetY > 0 ? `translateY(${dragOffsetY}px)` : undefined,
        transition: isDragging ? 'none' : 'transform 0.3s ease-out',
        opacity: dragOffsetY > 0 ? Math.max(0.3, 1 - dragOffsetY / 400) : 1,
        borderRadius: dragOffsetY > 0 ? `${Math.min(24, dragOffsetY / 5)}px ${Math.min(24, dragOffsetY / 5)}px 0 0` : undefined,
      }}
      onClick={onClose}
    >
      {/* Full-bleed container */}
      <div
        className="flex-1 flex flex-col overflow-hidden relative"
        onClick={e => e.stopPropagation()}
      >
        {/* Mobile-only pull-down handle */}
        {!isCompact && (
          <div
            className="md:hidden flex items-center justify-center px-6 pt-3 pb-1 flex-shrink-0 touch-none"
            onTouchStart={handleHandleTouchStart}
            onTouchMove={handleContentTouchMove}
            onTouchEnd={handleContentTouchEnd}
          >
            <div className="w-10 h-1 rounded-full bg-slate-300" />
          </div>
        )}

        {/* Close button — absolute top-right, compact on short viewports */}
        {!isCompact && (
          <button
            onClick={onClose}
            title="Minimize player"
            className={`absolute top-3 right-3 z-10 w-8 h-8 rounded-full bg-slate-200/80 hover:bg-slate-300 flex items-center justify-center text-slate-400 hover:text-slate-600 active:scale-95 transition-all ${showStickyMini ? 'hidden md:flex' : ''}`}
          >
            <i className="fa-solid fa-chevron-down text-sm"></i>
          </button>
        )}

        {/* Compact mini player bar — sits above scroll container, doesn't affect scroll content */}
        {showStickyMini && !isCompact && (
          <div className="bg-slate-100 border-b border-slate-200 md:hidden flex-shrink-0">
              <div className="flex items-center gap-3 px-3 py-2">
                <button onClick={handleExpandPlayer} title="Expand player" className="w-7 h-7 rounded-full bg-slate-200/80 hover:bg-slate-300 flex items-center justify-center text-slate-400 hover:text-slate-600 active:scale-95 transition-all flex-shrink-0">
                  <i className="fa-solid fa-chevron-down text-xs"></i>
                </button>
                <button onClick={handleExpandPlayer} className="flex items-center gap-3 flex-1 min-w-0">
                  <div className="w-10 h-10 rounded-lg overflow-hidden bg-slate-200 flex-shrink-0 shadow-sm">
                    <ArtworkImage thumb={800}
                      fileId={player.artworkFileId}
                      fallbackUrl={player.artworkUrl}
                      alt={player.title}
                      className="w-full h-full object-cover"
                      containerClassName="w-full h-full"
                      fallback={
                        <div className="w-full h-full flex items-center justify-center bg-slate-200">
                          <i className={`fa-solid fa-compact-disc text-lg text-slate-400 ${isPlaying ? 'animate-spin' : ''}`} style={{ animationDuration: '3s' }}></i>
                        </div>
                      }
                      lazy={false}
                    />
                  </div>
                  <div className="flex-1 min-w-0 text-left">
                    <p className="text-slate-800 font-bold text-sm"><Marquee>{player.title}</Marquee></p>
                    <p className="text-slate-500 text-xs truncate">{player.artist}</p>
                  </div>
                </button>
                <div className="flex items-center gap-0.5 flex-shrink-0">
                  <button onClick={() => onPlayPrevious?.()} title="Previous" disabled={!hasHistory} className={`w-8 h-8 rounded-full flex items-center justify-center transition-all ${hasHistory ? 'text-slate-600 hover:bg-slate-200' : 'text-slate-300'}`}>
                    <i className="fa-solid fa-backward-step text-xs"></i>
                  </button>
                  <button onClick={togglePlayPause} title={isPlaying ? 'Pause' : 'Play'} disabled={isLoading} className={`w-10 h-10 rounded-full bg-indigo-600 text-white flex items-center justify-center shadow-sm ${isLoading ? 'opacity-50' : 'hover:bg-indigo-700 active:scale-95'} transition-all`}>
                    <i className={`fa-solid ${isLoading ? 'fa-spinner fa-spin' : isPlaying ? 'fa-pause' : 'fa-play ml-0.5'} text-sm`}></i>
                  </button>
                  <button onClick={onPlayNext} title="Next" className={`w-8 h-8 rounded-full flex items-center justify-center transition-all ${queue.length > 0 ? 'text-slate-600 hover:bg-slate-200' : 'text-slate-300'}`} disabled={queue.length === 0}>
                    <i className="fa-solid fa-forward-step text-xs"></i>
                  </button>
                </div>
              </div>
              {/* Action row + seek */}
              <div className="flex items-center gap-1 px-3 pb-1">
                {!!bocaCount && bocaCount > 0 && (
                  <span className="inline-flex items-center gap-0.5 text-amber-500 px-1">
                    {Array.from({ length: bocaCount }, (_, i) => (
                      <i key={i} className="fa-solid fa-star text-[10px]"></i>
                    ))}
                  </span>
                )}
                {onToggleFavorite && player.submissionId && (
                  <button onClick={() => onToggleFavorite(player.submissionId!)} title={isFavorited ? 'Remove from favorites' : 'Add to favorites'} className={`w-7 h-7 rounded-full flex items-center justify-center transition-all ${isFavorited ? 'text-red-500' : 'text-slate-300 hover:text-red-400'}`}>
                    <i className={`${isFavorited ? 'fa-solid' : 'fa-regular'} fa-heart text-xs`}></i>
                  </button>
                )}
                {onAddToPlaylist && player.submissionId && playlists && (
                  <button onClick={() => setShowPlaylistPicker(true)} className={`w-7 h-7 rounded-full flex items-center justify-center transition-all ${addedToPlaylistId ? 'text-green-500' : 'text-slate-300 hover:text-slate-500'}`} title="Add to playlist">
                    <i className={`fa-solid ${addedToPlaylistId ? 'fa-check' : 'fa-rectangle-list'} text-xs`}></i>
                  </button>
                )}
                {lyricsDocUrl && (
                  <button onClick={() => { if (sidePanel === 'lyrics' && showQueue) { setShowQueue(false); } else { setSidePanel('lyrics'); setShowQueue(true); } }} title={showQueue && sidePanel === 'lyrics' ? 'Hide lyrics' : 'Show lyrics'} className={`w-7 h-7 rounded-full flex items-center justify-center transition-all ${showQueue && sidePanel === 'lyrics' ? 'text-indigo-600' : 'text-slate-300 hover:text-slate-500'}`}>
                    <i className="fa-solid fa-align-left text-xs"></i>
                  </button>
                )}
                <button onClick={() => { if (sidePanel === 'queue' && showQueue) { setShowQueue(false); } else { setSidePanel('queue'); setShowQueue(true); } }} title={showQueue && sidePanel === 'queue' ? 'Hide queue' : 'Show queue'} className={`w-7 h-7 rounded-full flex items-center justify-center transition-all ${showQueue && sidePanel === 'queue' ? 'text-indigo-600' : 'text-slate-300 hover:text-slate-500'}`}>
                  <i className="fa-solid fa-list text-xs"></i>
                </button>
                <button onClick={isJukeboxMode ? onStopJukebox : onStartJukebox} title={isJukeboxMode ? 'Stop radio' : 'Start radio'} className={`w-7 h-7 rounded-full flex items-center justify-center transition-all ${isJukeboxMode ? 'text-amber-500' : 'text-slate-300 hover:text-slate-500'}`}>
                  <i className="fa-solid fa-radio text-xs"></i>
                </button>
                {player.submissionId && (
                  <button onClick={handleShare} title={showCopied ? 'Link copied!' : 'Copy link to song'} className={`w-7 h-7 rounded-full flex items-center justify-center transition-all ${showCopied ? 'text-green-500' : 'text-slate-300 hover:text-slate-500'}`}>
                    <i className={`fa-solid ${showCopied ? 'fa-check' : 'fa-share-from-square'} text-xs`}></i>
                  </button>
                )}
                <div className="flex-1 ml-1">
                  <input type="range" min={0} max={duration || 0} step={0.1} value={currentTime} onChange={handleSeek} className="w-full h-1 appearance-none bg-slate-200 rounded-full cursor-pointer accent-indigo-600" style={{ background: `linear-gradient(to right, var(--np-accent) ${seekPercent}%, var(--np-track) ${seekPercent}%)` }} />
                </div>
              </div>
          </div>
        )}

        {/* Scrollable content area */}
        <div
          ref={scrollContainerRef}
          className="flex-1 overflow-y-auto md:flex md:items-center md:justify-center"
          style={{ scrollbarWidth: 'thin', scrollbarColor: '#cbd5e1 transparent' }}
          onTouchStart={handleContentTouchStart}
          onTouchMove={handleContentTouchMove}
          onTouchEnd={handleContentTouchEnd}
        >
          {isCompact ? (
            /* ===== COMPACT MINI PLAYER (short viewports / tiny Safari windows) ===== */
            <div className="flex flex-col h-full px-3 py-2">
              <div className="flex items-center gap-3">
                {/* Close */}
                <button onClick={onClose} title="Minimize player" className="w-7 h-7 rounded-full bg-slate-200/80 hover:bg-slate-300 flex items-center justify-center text-slate-400 hover:text-slate-600 active:scale-95 transition-all flex-shrink-0">
                  <i className="fa-solid fa-chevron-down text-xs"></i>
                </button>
                {/* Tiny artwork */}
                <div className="w-11 h-11 rounded-lg overflow-hidden bg-slate-200 flex-shrink-0 shadow-sm">
                  <ArtworkImage thumb={800}
                    fileId={player.artworkFileId}
                    fallbackUrl={player.artworkUrl}
                    alt={player.title}
                    className="w-full h-full object-cover"
                    containerClassName="w-full h-full"
                    fallback={
                      <div className="w-full h-full flex items-center justify-center bg-slate-200">
                        <i className={`fa-solid fa-compact-disc text-lg text-slate-400 ${isPlaying ? 'animate-spin' : ''}`} style={{ animationDuration: '3s' }}></i>
                      </div>
                    }
                    lazy={false}
                  />
                </div>
                {/* Track info */}
                <div className="flex-1 min-w-0">
                  {player.submissionId ? (
                    <button onClick={() => onNavigateToSong?.(player.submissionId!)} className="text-slate-800 font-bold text-sm block w-full text-left hover:underline"><Marquee>{player.title}</Marquee></button>
                  ) : (
                    <p className="text-slate-800 font-bold text-sm"><Marquee>{player.title}</Marquee></p>
                  )}
                  <p className="text-slate-500 text-xs truncate">{player.artist}</p>
                </div>
                {/* Compact transport */}
                <div className="flex items-center gap-1 flex-shrink-0">
                  <button onClick={togglePlayPause} title={isPlaying ? 'Pause' : 'Play'} disabled={isLoading} className={`w-10 h-10 rounded-full bg-indigo-600 text-white flex items-center justify-center shadow-sm ${isLoading ? 'opacity-50' : 'hover:bg-indigo-700 active:scale-95'} transition-all`}>
                    <i className={`fa-solid ${isLoading ? 'fa-spinner fa-spin' : isPlaying ? 'fa-pause' : 'fa-play ml-0.5'} text-sm`}></i>
                  </button>
                  <button onClick={onPlayNext} title="Next" className={`w-8 h-8 rounded-full flex items-center justify-center transition-all ${queue.length > 0 ? 'text-slate-600 hover:bg-slate-200' : 'text-slate-400'}`} disabled={queue.length === 0}>
                    <i className="fa-solid fa-forward-step text-xs"></i>
                  </button>
                  {onToggleFavorite && player.submissionId && (
                    <button onClick={() => onToggleFavorite(player.submissionId!)} title={isFavorited ? 'Remove from favorites' : 'Add to favorites'} className={`w-8 h-8 rounded-full flex items-center justify-center transition-all ${isFavorited ? 'text-red-500' : 'text-slate-300 hover:text-red-400'}`}>
                      <i className={`${isFavorited ? 'fa-solid' : 'fa-regular'} fa-heart text-xs`}></i>
                    </button>
                  )}
                  {onAddToPlaylist && player.submissionId && playlists && (
                    <button onClick={() => setShowPlaylistPicker(true)} className={`w-8 h-8 rounded-full flex items-center justify-center transition-all ${addedToPlaylistId ? 'text-green-500' : 'text-slate-300 hover:text-slate-500'}`} title="Add to playlist">
                      <i className={`fa-solid ${addedToPlaylistId ? 'fa-check' : 'fa-rectangle-list'} text-xs`}></i>
                    </button>
                  )}
                  <button onClick={isJukeboxMode ? onStopJukebox : onStartJukebox} className={`w-8 h-8 rounded-full flex items-center justify-center transition-all ${isJukeboxMode ? 'text-amber-500' : 'text-slate-300 hover:text-slate-500'}`} title={isJukeboxMode ? 'Stop radio' : 'Start radio'}>
                    <i className="fa-solid fa-radio text-xs"></i>
                  </button>
                </div>
              </div>
              {/* Seek bar */}
              <div className="mt-1.5">
                <input type="range" min={0} max={duration || 0} step={0.1} value={currentTime} onChange={handleSeek} className="w-full h-1 appearance-none bg-slate-200 rounded-full cursor-pointer accent-indigo-600" style={{ background: `linear-gradient(to right, var(--np-accent) ${seekPercent}%, var(--np-track) ${seekPercent}%)` }} />
                <div className="flex justify-between text-[9px] text-slate-400 font-mono mt-0.5">
                  <span>{formatTime(currentTime)}</span>
                  <span>{formatTime(duration)}</span>
                </div>
              </div>
            </div>
          ) : (
          /* ===== FULL PLAYER (normal viewports) ===== */
          <div className={`flex flex-col items-center px-6 pb-6 ${isShort ? 'h-full lg:flex-row lg:items-start lg:pb-0 lg:py-4 lg:gap-6 lg:px-6' : 'md:flex-row md:items-start md:pb-0 md:py-4 md:gap-12 xl:gap-16 md:px-10 xl:px-16'}`}>
            {/* Left: Player controls — hidden on mobile when compact bar is active */}
            <div className={`flex items-center w-full ${showStickyMini ? 'hidden md:flex' : ''} ${isShort ? 'flex-row gap-5 max-w-none flex-shrink-0 lg:w-auto lg:flex-1' : 'flex-col max-w-sm md:flex-shrink-0 md:max-w-none md:w-96 lg:w-[26rem] xl:w-[32rem] 2xl:w-[40rem] min-[1800px]:w-[48rem] min-[2200px]:w-[56rem]'}`}>
              {/* Artwork — aspect-square with viewport-capped height */}
              <div className={isShort ? 'flex-shrink-0' : 'w-full mt-2 md:mt-0 flex justify-center'} style={isShort ? { width: 'min(35vh, 240px)' } : undefined}>
                <div className={`relative overflow-hidden bg-slate-200 shadow-xl aspect-square ${isShort ? 'rounded-xl w-full' : 'rounded-2xl xl:rounded-3xl max-h-[55vh] max-w-[55vh] w-full'}`}>
                  <ArtworkImage thumb={800}
                    fileId={player.artworkFileId}
                    fallbackUrl={player.artworkUrl}
                    alt={player.title}
                    className="w-full h-full object-cover"
                    containerClassName="w-full h-full"
                    fallback={
                      <div className="w-full h-full flex items-center justify-center bg-slate-200">
                        <i className={`fa-solid fa-compact-disc text-slate-400 ${isPlaying ? 'animate-spin' : ''} ${isShort ? 'text-4xl' : 'text-6xl xl:text-7xl'}`} style={{ animationDuration: '3s' }}></i>
                      </div>
                    }
                    lazy={false}
                  />
                  {isLoading && (
                    <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                      <div className="flex flex-col items-center gap-2">
                        <i className={`fa-solid fa-spinner fa-spin text-white ${isShort ? 'text-xl' : 'text-3xl'}`}></i>
                        {!isShort && <p className="text-white/70 text-sm font-medium">Loading audio...</p>}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Track Info + Controls */}
              <div className={isShort ? 'flex-1 min-w-0' : 'w-full'}>
                {/* Track Info */}
                <div className={isShort ? 'text-left' : 'w-full mt-5 xl:mt-6 text-center'}>
                  {player.submissionId ? (
                    <button
                      onClick={() => onNavigateToSong?.(player.submissionId!)}
                      className={`text-slate-800 font-bold block w-full hover:underline ${isShort ? 'text-base text-left' : 'text-xl xl:text-2xl text-center'}`}
                    >
                      <Marquee>{player.title}</Marquee>
                    </button>
                  ) : (
                    <h3 className={`text-slate-800 font-bold ${isShort ? 'text-base' : 'text-xl xl:text-2xl'}`}><Marquee>{player.title}</Marquee></h3>
                  )}
                  {player.camperId ? (
                    <button
                      onClick={() => onNavigateToCamper?.(player.camperId!)}
                      className={`text-slate-500 font-medium truncate block hover:text-indigo-600 hover:underline max-w-full mt-0.5 ${isShort ? 'text-xs' : 'text-sm xl:text-base mx-auto'}`}
                    >
                      {player.artist}
                    </button>
                  ) : (
                    <p className={`text-slate-500 font-medium truncate mt-0.5 ${isShort ? 'text-xs' : 'text-sm xl:text-base'}`}>{player.artist}</p>
                  )}
                  {player.assignmentTitle && !isShort && (
                    player.assignmentId ? (
                      <button
                        onClick={() => onNavigateToAssignment?.(player.assignmentId!)}
                        className="text-slate-400 text-xs xl:text-sm truncate block mx-auto hover:text-indigo-600 hover:underline max-w-full mt-0.5"
                      >
                        {player.assignmentTitle}
                      </button>
                    ) : (
                      <p className="text-slate-400 text-xs xl:text-sm truncate mt-0.5">{player.assignmentTitle}</p>
                    )
                  )}
                  {/* Action row — BOCA, heart, queue toggle, radio — all inline */}
                  <div className={`flex items-center gap-2 ${isShort ? 'mt-1.5' : 'justify-center gap-3 mt-3'}`}>
                    {!!bocaCount && bocaCount > 0 && (
                      <span className="inline-flex items-center gap-0.5 text-amber-500">
                        {Array.from({ length: bocaCount }, (_, i) => (
                          <i key={i} className={`fa-solid fa-star ${isShort ? 'text-xs' : 'text-sm'}`}></i>
                        ))}
                      </span>
                    )}
                    {onToggleFavorite && player.submissionId && (
                      <button
                        onClick={() => onToggleFavorite(player.submissionId!)}
                        className={`rounded-full flex items-center justify-center transition-all ${isShort ? 'w-7 h-7' : 'w-9 h-9'} ${
                          isFavorited
                            ? 'text-red-500 hover:bg-red-50'
                            : 'text-slate-300 hover:text-red-400 hover:bg-red-50'
                        }`}
                        title={isFavorited ? 'Remove from favorites' : 'Add to favorites'}
                      >
                        <i className={`${isFavorited ? 'fa-solid' : 'fa-regular'} fa-heart ${isShort ? 'text-xs' : 'text-base'}`}></i>
                      </button>
                    )}
                    {onAddToPlaylist && player.submissionId && playlists && (
                      <button
                        onClick={() => setShowPlaylistPicker(true)}
                        className={`rounded-full flex items-center justify-center transition-all ${isShort ? 'w-7 h-7' : 'w-9 h-9'} ${
                          addedToPlaylistId
                            ? 'text-green-500 hover:bg-green-50'
                            : 'text-slate-300 hover:text-slate-500 hover:bg-slate-100'
                        }`}
                        title="Add to playlist"
                      >
                        <i className={`fa-solid ${addedToPlaylistId ? 'fa-check' : 'fa-rectangle-list'} ${isShort ? 'text-xs' : 'text-sm'}`}></i>
                      </button>
                    )}
                    {lyricsDocUrl && (
                      <button
                        onClick={() => { if (sidePanel === 'lyrics' && showQueue) { setShowQueue(false); } else { setSidePanel('lyrics'); setShowQueue(true); } }}
                        className={`rounded-full flex items-center justify-center transition-all ${isShort ? 'w-7 h-7' : 'w-9 h-9'} ${
                          showQueue && sidePanel === 'lyrics'
                            ? 'text-indigo-600 hover:bg-indigo-50'
                            : 'text-slate-300 hover:text-slate-500 hover:bg-slate-100'
                        }`}
                        title={showQueue && sidePanel === 'lyrics' ? 'Hide lyrics' : 'Show lyrics'}
                      >
                        <i className={`fa-solid fa-align-left ${isShort ? 'text-xs' : 'text-sm'}`}></i>
                      </button>
                    )}
                    <button
                      onClick={() => { if (sidePanel === 'queue' && showQueue) { setShowQueue(false); } else { setSidePanel('queue'); setShowQueue(true); } }}
                      className={`rounded-full flex items-center justify-center transition-all ${isShort ? 'w-7 h-7' : 'w-9 h-9'} ${
                        showQueue && sidePanel === 'queue'
                          ? 'text-indigo-600 hover:bg-indigo-50'
                          : 'text-slate-300 hover:text-slate-500 hover:bg-slate-100'
                      }`}
                      title={showQueue && sidePanel === 'queue' ? 'Hide queue' : 'Show queue'}
                    >
                      <i className={`fa-solid fa-list ${isShort ? 'text-xs' : 'text-sm'}`}></i>
                    </button>
                    <button
                      onClick={isJukeboxMode ? onStopJukebox : onStartJukebox}
                      className={`rounded-full flex items-center justify-center transition-all ${isShort ? 'w-7 h-7' : 'w-9 h-9'} ${
                        isJukeboxMode
                          ? 'text-amber-500 hover:bg-amber-50'
                          : 'text-slate-300 hover:text-slate-500 hover:bg-slate-100'
                      }`}
                      title={isJukeboxMode ? 'Stop radio' : 'Start radio'}
                    >
                      <i className={`fa-solid fa-radio ${isShort ? 'text-xs' : 'text-sm'}`}></i>
                    </button>
                    {player.submissionId && (
                      <button
                        onClick={handleShare}
                        className={`rounded-full flex items-center justify-center transition-all ${isShort ? 'w-7 h-7' : 'w-9 h-9'} ${
                          showCopied
                            ? 'text-green-500'
                            : 'text-slate-300 hover:text-slate-500 hover:bg-slate-100'
                        }`}
                        title={showCopied ? 'Link copied!' : 'Copy link to song'}
                      >
                        <i className={`fa-solid ${showCopied ? 'fa-check' : 'fa-share-from-square'} ${isShort ? 'text-xs' : 'text-sm'}`}></i>
                      </button>
                    )}
                  </div>
                </div>

                {/* Seek Bar */}
                <div className={`w-full ${isShort ? 'mt-2' : 'mt-4 xl:mt-5'}`}>
                  <input
                    type="range"
                    min={0}
                    max={duration || 0}
                    step={0.1}
                    value={currentTime}
                    onChange={handleSeek}
                    className="w-full h-1 appearance-none bg-slate-200 rounded-full cursor-pointer accent-indigo-600"
                    style={{
                      background: `linear-gradient(to right, var(--np-accent) ${seekPercent}%, var(--np-track) ${seekPercent}%)`
                    }}
                  />
                  <div className={`flex justify-between text-slate-400 font-mono ${isShort ? 'text-[9px] mt-0.5' : 'text-[11px] mt-1'}`}>
                    <span>{formatTime(currentTime)}</span>
                    <span>{formatTime(duration)}</span>
                  </div>
                </div>

                {/* Transport Controls */}
                <div className={`flex items-center w-full ${isShort ? 'justify-start gap-3 py-1' : 'justify-center gap-6 xl:gap-8 py-3'}`}>
                  <button
                    onClick={() => onPlayPrevious?.()}
                    title="Previous"
                    className={`rounded-full flex items-center justify-center transition-colors ${hasHistory ? 'text-slate-700 hover:text-indigo-600' : 'text-slate-400 cursor-not-allowed'} ${isShort ? 'w-8 h-8' : 'w-11 h-11 xl:w-12 xl:h-12'}`}
                    disabled={!hasHistory}
                  >
                    <i className={`fa-solid fa-backward-step ${isShort ? 'text-sm' : 'text-xl'}`}></i>
                  </button>
                  <button
                    onClick={togglePlayPause}
                    title={isPlaying ? 'Pause' : 'Play'}
                    disabled={isLoading}
                    className={`rounded-full bg-indigo-600 text-white flex items-center justify-center shadow-lg ${isLoading ? 'opacity-50' : 'hover:bg-indigo-700 hover:scale-105 active:scale-95'} transition-all ${isShort ? 'w-12 h-12' : 'w-16 h-16 xl:w-20 xl:h-20'}`}
                  >
                    <i className={`fa-solid ${isLoading ? 'fa-spinner fa-spin' : isPlaying ? 'fa-pause' : 'fa-play ml-0.5'} ${isShort ? 'text-lg' : 'text-2xl xl:text-3xl'}`}></i>
                  </button>
                  <button
                    onClick={onPlayNext}
                    title="Next"
                    className={`rounded-full flex items-center justify-center transition-all ${isShort ? 'w-8 h-8' : 'w-11 h-11 xl:w-12 xl:h-12'} ${queue.length > 0 ? 'text-slate-600 hover:text-slate-800 hover:bg-slate-200 active:scale-95' : 'text-slate-400 cursor-not-allowed'}`}
                    disabled={queue.length === 0}
                  >
                    <i className={`fa-solid fa-forward-step ${isShort ? 'text-sm' : 'text-xl'}`}></i>
                  </button>
                </div>

                {/* Volume — hidden on mobile and short viewports */}
                {!isShort && (
                  isMobile ? (
                    <p className="text-[10px] text-slate-400 text-center pb-2">
                      <i className="fa-solid fa-volume-high mr-1"></i>
                      Use device volume buttons
                    </p>
                  ) : (
                    <div className="flex items-center gap-3 w-full pb-2">
                      <i className="fa-solid fa-volume-low text-slate-400 text-xs"></i>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.01}
                        value={volume}
                        onChange={handleVolumeChange}
                        className="flex-1 h-1 appearance-none bg-slate-200 rounded-full cursor-pointer accent-indigo-600"
                        style={{
                          background: `linear-gradient(to right, var(--np-accent) ${volume * 100}%, var(--np-track) ${volume * 100}%)`
                        }}
                      />
                      <i className="fa-solid fa-volume-high text-slate-400 text-xs"></i>
                    </div>
                  )
                )}
              </div>
            </div>

            {/* Right: Side panel (Queue or Lyrics) */}
            {showQueue && (sidePanel === 'lyrics' ? !!lyricsDocUrl : (queue.length > 0 || isJukeboxMode)) && (
              <div className={`w-full border-t border-slate-200 pt-3 mt-2 ${isShort ? 'flex-1 min-h-0 overflow-y-auto lg:overflow-y-visible lg:border-t-0 lg:border-l lg:pt-0 lg:mt-0 lg:max-w-none lg:flex-shrink-0 lg:flex lg:flex-col lg:py-2 lg:pl-5 lg:w-56 lg:max-h-[90vh]' : 'md:border-t-0 md:border-l md:pt-0 md:mt-0 md:max-w-none md:flex-shrink-0 md:flex md:flex-col md:py-2 max-w-sm md:pl-8 xl:pl-10 md:w-96 xl:w-[28rem] 2xl:w-[32rem] md:max-h-[85vh]'}`}>
              {sidePanel === 'lyrics' ? (
                <>
                  <div className="flex items-center justify-between mb-3 flex-shrink-0 pr-1">
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Lyrics</p>
                  </div>
                  <div className="md:overflow-y-auto md:min-h-0 pr-1" style={{ scrollbarWidth: 'thin', scrollbarColor: '#cbd5e1 transparent' }}>
                    {lyricsLoading ? (
                      <div className="flex items-center justify-center py-8 text-slate-400">
                        <i className="fa-solid fa-spinner fa-spin text-lg"></i>
                      </div>
                    ) : lyrics && lyrics.length > 0 ? (
                      <div className="text-sm text-slate-700 leading-relaxed font-serif">
                        {lyrics.map((seg, i) =>
                          seg.text === '\n' ? <br key={i} /> :
                          seg.bold && seg.italic ? <strong key={i}><em>{seg.text}</em></strong> :
                          seg.bold ? <strong key={i}>{seg.text}</strong> :
                          seg.italic ? <em key={i}>{seg.text}</em> :
                          <span key={i}>{seg.text}</span>
                        )}
                      </div>
                    ) : (
                      <p className="text-slate-400 text-sm italic py-4">No lyrics available.</p>
                    )}
                  </div>
                </>
              ) : (
                <>
                <div className="flex items-center justify-between mb-3 flex-shrink-0 pr-1">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Up Next</p>
                  {queue.length > 0 && onClearQueue && (
                    <button
                      onClick={onClearQueue}
                      className="text-[10px] font-bold text-slate-400 uppercase tracking-widest hover:text-red-500 transition-colors"
                    >
                      Clear
                    </button>
                  )}
                </div>
                {queue.length > 0 ? (
                  <div className="space-y-1 md:overflow-y-auto md:min-h-0" style={{ scrollbarWidth: 'thin', scrollbarColor: '#cbd5e1 transparent' }}>
                    {queue.map((track, i) => (
                      <div key={i} className="relative overflow-hidden rounded-lg">
                        {/* Red delete zone revealed behind the item */}
                        {isMobile && touchDragging === null && (
                          <div className="absolute inset-y-0 right-0 left-0 bg-red-500 flex items-center justify-end text-white">
                            <button title="Remove from queue"
                              onClick={() => handleSwipeDelete(i)}
                              className="w-[72px] h-full flex items-center justify-center"
                            >
                              <i className="fa-solid fa-trash text-sm"></i>
                            </button>
                          </div>
                        )}
                      <div
                        ref={el => { queueItemRefs.current[i] = el; }}
                        draggable={!isMobile}
                        onDragStart={() => setDragIndex(i)}
                        onDragOver={(e) => { e.preventDefault(); setDragOverIndex(i); }}
                        onDragEnd={() => {
                          if (dragIndex !== null && dragOverIndex !== null && dragIndex !== dragOverIndex) {
                            onReorderQueue?.(dragIndex, dragOverIndex);
                          }
                          setDragIndex(null);
                          setDragOverIndex(null);
                        }}
                        onTouchStart={(e) => { if (touchDragging === null) handleSwipeStart(e, i); }}
                        onTouchMove={(e) => { if (touchDragging === null) handleSwipeMove(e, i); }}
                        onTouchEnd={() => { if (touchDragging === null) handleSwipeEnd(i); }}
                        className={`relative flex items-center group rounded-lg bg-slate-100 hover:bg-slate-200/50 select-none ${isShort ? 'gap-2 px-1.5 py-1' : 'gap-3 px-2 py-1.5'} ${
                          dragIndex === i || touchDragging === i ? 'opacity-40' : ''
                        } ${(dragOverIndex === i && dragIndex !== i) || (touchDragOver === i && touchDragging !== null && touchDragging !== i) ? 'border-t-2 border-indigo-400' : 'border-t-2 border-transparent'}`}
                        style={{
                          transform: `translateX(${swipeOffsets[i] || 0}px)`,
                          transition: swipeStartX.current !== null ? 'none' : 'transform 0.3s cubic-bezier(0.25, 0.46, 0.45, 0.94)',
                          ...(removingIndex === i ? { transform: 'translateX(-110%)', transition: 'transform 0.25s ease-in' } : {})
                        }}
                      >
                        {!isShort && (
                          <div
                            className="flex-shrink-0 flex items-center justify-center w-6 h-8 touch-none cursor-grab active:cursor-grabbing"
                            onTouchStart={(e) => handleDragHandleTouchStart(e, i)}
                            onTouchMove={handleDragHandleTouchMove}
                            onTouchEnd={handleDragHandleTouchEnd}
                          >
                            <i className="fa-solid fa-grip-vertical text-slate-300 text-xs"></i>
                          </div>
                        )}
                        <div className={`rounded-lg overflow-hidden bg-slate-200 flex-shrink-0 ${isShort ? 'w-7 h-7' : 'w-10 h-10'}`}>
                          <ArtworkImage thumb={800}
                            fileId={track.artworkFileId}
                            fallbackUrl={track.artworkUrl}
                            alt={track.title}
                            className="w-full h-full object-cover"
                            containerClassName="w-full h-full"
                            fallback={
                              <div className="w-full h-full flex items-center justify-center">
                                <i className={`fa-solid fa-music text-slate-300 ${isShort ? 'text-[8px]' : 'text-xs'}`}></i>
                              </div>
                            }
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          {track.submissionId ? (
                            <button
                              onClick={() => onNavigateToSong?.(track.submissionId!)}
                              className={`text-slate-800 font-medium truncate block text-left hover:underline max-w-full ${isShort ? 'text-xs' : 'text-sm'}`}
                            >
                              {track.title}
                            </button>
                          ) : (
                            <p className={`text-slate-800 font-medium truncate ${isShort ? 'text-xs' : 'text-sm'}`}>{track.title}</p>
                          )}
                          <p className={`text-slate-500 truncate ${isShort ? 'text-[10px]' : 'text-xs'}`}>{track.artist}{track.assignmentTitle ? ` · ${track.assignmentTitle}` : ''}</p>
                        </div>
                        {!isMobile && (
                          <button title="Remove from queue"
                            onClick={() => onRemoveFromQueue(i)}
                            className="text-slate-300 hover:text-red-400 transition-colors opacity-0 group-hover:opacity-100"
                          >
                            <i className="fa-solid fa-xmark text-sm"></i>
                          </button>
                        )}
                      </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-slate-400 text-sm py-4">Loading next song...</p>
                )}
                </>
              )}
              </div>
            )}
          </div>
          )}
        </div>
      </div>

      {/* Playlist picker overlay */}
      {showPlaylistPicker && onAddToPlaylist && player.submissionId && playlists && (
        <div className="fixed inset-0 z-[10001] flex items-center justify-center p-4" onClick={() => { setShowPlaylistPicker(false); setShowCreatePlaylist(false); setNewPlaylistTitle(''); }}>
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
          <div ref={playlistPickerRef} className="relative bg-white rounded-2xl shadow-2xl w-72 max-h-80 flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150" onClick={e => e.stopPropagation()}>
            <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
              <div>
                <p className="text-sm font-bold text-slate-800">Add to playlist</p>
                <p className="text-[10px] text-slate-400 truncate mt-0.5">{player.title}</p>
              </div>
              {onCreatePlaylist && !showCreatePlaylist && (
                <button onClick={() => setShowCreatePlaylist(true)} className="text-[10px] font-bold text-indigo-600 uppercase tracking-widest hover:text-indigo-700">
                  <i className="fa-solid fa-plus mr-1"></i>New
                </button>
              )}
            </div>
            {showCreatePlaylist && onCreatePlaylist && (
              <div className="px-4 py-2.5 border-b border-slate-100 flex items-center gap-2">
                <input
                  ref={newPlaylistInputRef}
                  value={newPlaylistTitle}
                  onChange={e => setNewPlaylistTitle(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && newPlaylistTitle.trim()) {
                      onCreatePlaylist(newPlaylistTitle.trim());
                      setNewPlaylistTitle('');
                      setShowCreatePlaylist(false);
                      setTimeout(() => setShowPlaylistPicker(false), 300);
                    }
                    if (e.key === 'Escape') { setShowCreatePlaylist(false); setNewPlaylistTitle(''); }
                  }}
                  placeholder="Playlist name..."
                  className="flex-1 text-sm border border-slate-200 rounded-lg px-2.5 py-1.5 outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                />
                <button title="Create playlist"
                  onClick={() => {
                    if (newPlaylistTitle.trim()) {
                      onCreatePlaylist(newPlaylistTitle.trim());
                      setNewPlaylistTitle('');
                      setShowCreatePlaylist(false);
                      setTimeout(() => setShowPlaylistPicker(false), 300);
                    }
                  }}
                  disabled={!newPlaylistTitle.trim()}
                  className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center hover:bg-indigo-700 disabled:opacity-30 transition-colors flex-shrink-0"
                >
                  <i className="fa-solid fa-check text-xs"></i>
                </button>
              </div>
            )}
            <div className="overflow-y-auto flex-1" style={{ scrollbarWidth: 'thin' }}>
              {playlists.length === 0 ? (
                <p className="text-sm text-slate-400 text-center py-6">No playlists yet</p>
              ) : playlists.map(pl => {
                const alreadyIn = pl.id === addedToPlaylistId;
                return (
                  <button
                    key={pl.id}
                    onClick={() => {
                      if (player.submissionId) {
                        onAddToPlaylist(player.submissionId, pl.id, player.versionId);
                        setAddedToPlaylistId(pl.id);
                        setTimeout(() => setShowPlaylistPicker(false), 400);
                      }
                    }}
                    className={`w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors ${alreadyIn ? 'bg-green-50' : 'hover:bg-slate-50'}`}
                  >
                    <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-400 to-purple-500 flex items-center justify-center flex-shrink-0">
                      <i className="fa-solid fa-rectangle-list text-white text-[10px]"></i>
                    </div>
                    <span className={`text-sm truncate flex-1 ${alreadyIn ? 'text-green-700 font-semibold' : 'text-slate-700'}`}>{pl.title}</span>
                    {alreadyIn && <i className="fa-solid fa-check text-green-500 text-xs flex-shrink-0"></i>}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body
  );
};

export default NowPlayingOverlay;
