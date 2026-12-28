
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PlayerBar from './PlayerBar';
import PlayerDock from './PlayerDock';
import PlayerSheet from './PlayerSheet';
import { SHEET_MQ, useMediaQuery } from './playerParts';
import SidebarPlayer from './SidebarPlayer';
import { useWhatsNew } from './releases';
import { usePlayback } from './usePlayback';
import { ViewState, Notification } from '../types';
import NotificationPanel from './NotificationPanel';
import { getTerm, getSeasonStyle } from '../utils';
import ArtworkImage from './ArtworkImage';
import IconTile from './IconTile';
import { NowPlayingProvider, PlaybackTimeProvider } from './NowPlayingContext';
import NowPlayingOverlay from './NowPlayingOverlay';
import { ToastHost } from './Toast';
import * as googleService from '../services/googleService';
import { MOD, isTypingTarget, dialogOpen } from './shortcuts';

interface LayoutProps {
  children: React.ReactNode;
  onToggleFeedback?: () => void;
  onOpenSearch?: () => void;
  onOpenHelp?: () => void;
  onOpenStatus?: () => void;
  currentStatus?: string;
  feedbackPanel?: React.ReactNode;
  feedbackOpen?: boolean;
  activeView: ViewState;
  onViewChange: (view: ViewState) => void;
  isSyncing?: boolean;
  isLoggedIn?: boolean;
  hasInitialData?: boolean;
  isPlayerLoading?: boolean;
  userProfile?: { name?: string; email?: string; picture?: string; pictureOverrideUrl?: string; role?: string } | null;
  player?: { src: string; title: string; artist: string; camperId?: string; submissionId?: string; versionId?: string; assignmentId?: string; assignmentTitle?: string; artworkFileId?: string; artworkUrl?: string } | null;
  queue?: { src: string; title: string; artist: string; camperId?: string; submissionId?: string; assignmentId?: string; assignmentTitle?: string; artworkFileId?: string; artworkUrl?: string }[];
  onPlayNext?: () => void;
  onPlayPrevious?: () => void;
  playHistory?: any[];
  onRemoveFromQueue?: (index: number) => void;
  onReorderQueue?: (fromIndex: number, toIndex: number) => void;
  onClearQueue?: () => void;
  onNavigateToSong?: (submissionId: string) => void;
  onNavigateToCamper?: (camperId: string) => void;
  onNavigateToAssignment?: (assignmentId: string) => void;
  isJukeboxMode?: boolean;
  onStopJukebox?: () => void;
  onLogout?: () => void;
  onStartJukebox?: () => void;
  currentTrackLyricsDocUrl?: string;
  currentTrackBocaCount?: number;
  isCurrentTrackFavorited?: boolean;
  onToggleFavorite?: (submissionId: string) => void;
  playlists?: { id: string; title: string }[];
  onAddToPlaylist?: (submissionId: string, playlistId: string, versionId?: string) => void;
  onCreatePlaylist?: (title: string) => void;
  isPublicMode?: boolean;
  onSignIn?: () => void;
  themePreference?: 'light' | 'dark' | 'system';
  onThemeChange?: (value: 'light' | 'dark' | 'system') => void;
  notifications?: Notification[];
  unreadNotificationCount?: number;
  onMarkNotificationRead?: (id: string) => void;
  onMarkAllNotificationsRead?: () => void;
  onNotificationNavigate?: (view: ViewState, id: string) => void;
}

const Layout: React.FC<LayoutProps> = ({ children, activeView, onViewChange, isSyncing, isLoggedIn, hasInitialData, isPlayerLoading, userProfile, player, queue = [], onPlayNext, onPlayPrevious, playHistory = [], onRemoveFromQueue, onReorderQueue, onClearQueue, onNavigateToSong, onNavigateToCamper, onNavigateToAssignment, isJukeboxMode, onStopJukebox, onLogout, onStartJukebox, currentTrackLyricsDocUrl, currentTrackBocaCount, isCurrentTrackFavorited, onToggleFavorite, playlists, onAddToPlaylist, onCreatePlaylist, isPublicMode, onSignIn, themePreference, onThemeChange, notifications, unreadNotificationCount, onMarkNotificationRead, onMarkAllNotificationsRead, onNotificationNavigate, onToggleFeedback, onOpenSearch, onOpenHelp, onOpenStatus, currentStatus, feedbackOpen, feedbackPanel }) => {
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const [showNowPlaying, setShowNowPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const userPausedRef = useRef(false);
  const playback = usePlayback(audioRef, userPausedRef, player?.src);
  // A "jump to" asked for before the song has loaded is kept and applied when it can be
  const pendingSeekRef = useRef<number | null>(null);
  const applyPendingSeek = useCallback(() => {
    const a = audioRef.current;
    if (a && pendingSeekRef.current !== null && a.readyState >= 1) {
      a.currentTime = Math.min(pendingSeekRef.current, a.duration || pendingSeekRef.current);
      pendingSeekRef.current = null;
    }
  }, []);
  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    a.addEventListener('loadedmetadata', applyPendingSeek);
    return () => a.removeEventListener('loadedmetadata', applyPendingSeek);
  }, [applyPendingSeek, player?.src]);
  const seekTo = useCallback((seconds: number) => {
    const a = audioRef.current;
    pendingSeekRef.current = seconds;
    window.setTimeout(() => { if (pendingSeekRef.current === seconds) pendingSeekRef.current = null; }, 20000); // give up if it never loads
    userPausedRef.current = false;
    if (a) { applyPendingSeek(); if (a.paused) a.play().catch(() => undefined); }
  }, [applyPendingSeek]);
  const getTime = useCallback(() => audioRef.current?.currentTime ?? 0, []);
  const nowPlaying = useMemo(() => ({
    versionId: player?.versionId,
    submissionId: player?.submissionId,
    isPlaying: playback.isPlaying,
    isLoading: !!isPlayerLoading,
    toggle: playback.toggle,
    getTime,
    seekTo,
  }), [player?.versionId, player?.submissionId, playback.isPlaying, isPlayerLoading, playback.toggle, getTime, seekTo]);
  // Phones (and phones on their side) get the full-screen sheet; everything else the desktop overlay
  const sheetMode = useMediaQuery(SHEET_MQ);
  // Wide screens can show the player as a panel on the right; everything else gets the bar
  const [isWide, setIsWide] = useState(() => window.matchMedia('(min-width: 1024px)').matches);
  // Room for the sidebar, the player panel AND the feedback panel beside the page.
  const [isRoomy, setIsRoomy] = useState(() => window.matchMedia('(min-width: 1400px)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1400px)');
    const on = (e: MediaQueryListEvent) => setIsRoomy(e.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const on = (e: MediaQueryListEvent) => setIsWide(e.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  const [playerMode, setPlayerMode] = useState<'mini' | 'dock'>(() => {
    try { return localStorage.getItem('camp-player-mode') === 'mini' ? 'mini' : 'dock'; } catch { return 'dock'; }
  });
  useEffect(() => {
    try { localStorage.setItem('camp-player-mode', playerMode); } catch {}
  }, [playerMode]);
  // Prev: go back a track if we're near the start and there is one; otherwise restart this song
  const goPrevOrRestart = () => {
    if (playHistory.length > 0 && playback.time <= 3) onPlayPrevious?.();
    else playback.seek(0);
  };
  // Feedback sits at the far right and the player panel moves left beside it, so you can leave feedback on the
  // player itself. On windows too narrow for both, the player steps aside into its sidebar card (still playing).
  const feedbackColumn = !!feedbackOpen && isWide;
  const playerSteppedAside = feedbackColumn && !isRoomy;
  const showDock = !!player && isWide && playerMode === 'dock' && !playerSteppedAside;
  // Minimized on wide screens: a card in the left sidebar. Narrow screens and phones get the bottom bar.
  const showMini = !!player && isWide && (playerMode === 'mini' || playerSteppedAside);
  const showBar = !!player && !isWide;
  const [isNotificationPanelOpen, setIsNotificationPanelOpen] = useState(false);
  const { unseen: whatsNewUnseen } = useWhatsNew();
  const notificationPanelRef = useRef<HTMLDivElement>(null);

  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(() => {
    try { return localStorage.getItem('sidebar-collapsed') === 'true'; } catch { return false; }
  });

  useEffect(() => {
    try { localStorage.setItem('sidebar-collapsed', String(isSidebarCollapsed)); } catch {}
  }, [isSidebarCollapsed]);

  useEffect(() => {
    if (!isUserMenuOpen) return;
    const handler = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setIsUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [isUserMenuOpen]);

  useEffect(() => {
    if (!isNotificationPanelOpen) return;
    const handler = (e: MouseEvent) => {
      if (notificationPanelRef.current && !notificationPanelRef.current.contains(e.target as Node)) {
        setIsNotificationPanelOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [isNotificationPanelOpen]);

  const allMenuGroups = [
    { label: 'Activity', items: [
      { id: 'dashboard', label: 'Home', icon: 'fa-campground' },
      { id: 'inbox', label: 'Inbox', icon: 'fa-inbox' },
    ]},
    { label: 'Music', items: [
      { id: 'submissions', label: 'Songs', icon: 'fa-music' },
      { id: 'playlists', label: 'Playlists', icon: 'fa-rectangle-list' },
      { id: 'favorites', label: 'Favorites', icon: 'fa-heart' },
      { id: 'bocas', label: 'BOCAs', icon: 'fa-star' },
    ]},
    { label: 'Program', items: [
      { id: 'assignments', label: 'Assignments', icon: 'fa-tasks' },
      { id: 'prompts', label: 'Prompts', icon: 'fa-lightbulb' },
      { id: 'events', label: 'Events', icon: 'fa-calendar-days' },
      { id: 'semesters', label: 'Semesters', icon: 'fa-book-open' },
    ]},
    { label: 'Community', items: [
      { id: 'campers', label: 'Campers', icon: 'fa-users' },
    ]},
  ];

  const PUBLIC_MENU_IDS = new Set(['submissions', 'assignments', 'semesters', 'campers', 'bocas']);
  const menuGroups = isPublicMode
    ? allMenuGroups.map(g => ({ ...g, items: g.items.filter(i => PUBLIC_MENU_IDS.has(i.id)) })).filter(g => g.items.length > 0)
    : allMenuGroups;

  const handleNavigate = (view: ViewState) => {
    onViewChange(view);
    setIsMobileNavOpen(false);
    setIsUserMenuOpen(false);
  };

  // Keyboard (see components/shortcuts.ts): Space/K play, ←/→ seek, ⇧←/⇧→ prev/next, ⇧↑/⇧↓ volume, X mute, N/P, M panel, F full screen.
  // Plain keys stay quiet while typing, and while a dialog is open.
  const pbRef = useRef(playback);
  pbRef.current = playback;
  useEffect(() => {
    if (!player) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || dialogOpen() || isTypingTarget(e.target)) return;
      const t = e.target as HTMLElement | null;
      const pb = pbRef.current;
      const k = e.key;
      if (k === ' ') {
        // Space on a focused button or link should press it; full screen handles its own Space
        if (showNowPlaying || (t && /^(BUTTON|A)$/.test(t.tagName))) return;
        e.preventDefault(); pb.toggle();
      } else if (k === 'k' || k === 'K') { pb.toggle(); }
      else if (k === 'ArrowLeft' || k === 'ArrowRight') {
        e.preventDefault();
        if (e.shiftKey) { if (k === 'ArrowRight') { if (queue.length > 0 || isJukeboxMode) onPlayNext?.(); } else goPrevOrRestart(); }
        else pb.seek(Math.max(0, Math.min(pb.duration || 0, pb.time + (k === 'ArrowRight' ? 15 : -15))));
      }
      else if ((k === 'ArrowUp' || k === 'ArrowDown') && e.shiftKey) { e.preventDefault(); pb.setVolume(Math.max(0, Math.min(1, pb.volume + (k === 'ArrowUp' ? 0.1 : -0.1)))); }
      else if (k === 'x' || k === 'X') { pb.toggleMute(); }
      else if (k === 'n' || k === 'N') { if (queue.length > 0 || isJukeboxMode) onPlayNext?.(); }
      else if (k === 'p' || k === 'P') { goPrevOrRestart(); }
      else if (k === 'f' || k === 'F') { setShowNowPlaying(v => !v); }
      else if ((k === 'm' || k === 'M') && isWide && !showNowPlaying) setPlayerMode(m => (m === 'dock' ? 'mini' : 'dock'));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [player, queue.length, isJukeboxMode, playHistory.length, onPlayNext, onPlayPrevious, isWide, showNowPlaying]);

  // [ (or ⌘\) shows and hides the sidebar
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const bare = !e.metaKey && !e.ctrlKey && !e.altKey && e.key === '[';
      const chord = (e.metaKey || e.ctrlKey) && !e.altKey && e.key === '\\';
      if (!bare && !chord) return;
      if (dialogOpen() || (bare && isTypingTarget(e.target))) return;
      e.preventDefault();
      setIsSidebarCollapsed(c => !c);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (player?.src && audioRef.current) {
      userPausedRef.current = false;
      audioRef.current.play().catch(() => undefined);
      setIsPlaying(true);
    }
  }, [player?.src]);

  // iOS background playback recovery — resume audio when page becomes visible again
  // iOS Safari can suspend audio when the screen locks or the app is backgrounded
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden || !audioRef.current || userPausedRef.current) return;
      const audio = audioRef.current;
      // If audio should be playing but got paused by the OS, resume it
      if (audio.paused && audio.src && audio.currentTime < audio.duration) {
        audio.play().catch(() => undefined);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  // Recover from audio stalls — iOS can stall audio output while reporting as playing
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    let lastTime = audio.currentTime;
    let stallCheckId: ReturnType<typeof setInterval> | null = null;

    const startStallCheck = () => {
      if (stallCheckId) return;
      stallCheckId = setInterval(() => {
        if (userPausedRef.current || !audioRef.current) return;
        const a = audioRef.current;
        // Detect phantom playing: not paused, but currentTime hasn't advanced
        if (!a.paused && a.currentTime === lastTime && a.currentTime < a.duration) {
          a.pause();
          a.play().catch(() => undefined);
        }
        lastTime = a.currentTime;
      }, 3000);
    };

    const stopStallCheck = () => {
      if (stallCheckId) { clearInterval(stallCheckId); stallCheckId = null; }
    };

    const onStalled = () => {
      if (userPausedRef.current || !audioRef.current) return;
      // Nudge playback after a brief delay
      setTimeout(() => {
        if (audioRef.current && !audioRef.current.paused && !userPausedRef.current) {
          audioRef.current.play().catch(() => undefined);
        }
      }, 500);
    };

    audio.addEventListener('stalled', onStalled);
    audio.addEventListener('playing', startStallCheck);
    audio.addEventListener('pause', stopStallCheck);
    audio.addEventListener('ended', stopStallCheck);

    if (!audio.paused) startStallCheck();

    return () => {
      stopStallCheck();
      audio.removeEventListener('stalled', onStalled);
      audio.removeEventListener('playing', startStallCheck);
      audio.removeEventListener('pause', stopStallCheck);
      audio.removeEventListener('ended', stopStallCheck);
    };
  }, [player?.src]);

  // Media Session API — system media controls (lock screen, notification area, etc.)
  const [mediaSessionArtwork, setMediaSessionArtwork] = useState<string | null>(null);

  useEffect(() => {
    if (!player?.artworkFileId) { setMediaSessionArtwork(null); return; }
    let cancelled = false;
    googleService.fetchDriveFile(player.artworkFileId)
      .then(blob => {
        if (cancelled) return;
        setMediaSessionArtwork(URL.createObjectURL(blob));
      })
      .catch(() => setMediaSessionArtwork(null));
    return () => { cancelled = true; };
  }, [player?.artworkFileId]);

  useEffect(() => {
    if (!('mediaSession' in navigator)) return;

    if (player) {
      const artwork: MediaImage[] = [];
      if (mediaSessionArtwork) {
        artwork.push({ src: mediaSessionArtwork, sizes: '512x512', type: 'image/jpeg' });
      }
      navigator.mediaSession.metadata = new MediaMetadata({
        title: player.title,
        artist: player.artist,
        album: player.assignmentTitle || 'Camp',
        artwork,
      });
    } else {
      navigator.mediaSession.metadata = null;
    }
  }, [player?.title, player?.artist, player?.assignmentTitle, mediaSessionArtwork]);

  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    const audio = audioRef.current;

    navigator.mediaSession.setActionHandler('play', () => { userPausedRef.current = false; audio?.play().catch(() => undefined); });
    navigator.mediaSession.setActionHandler('pause', () => { userPausedRef.current = true; audio?.pause(); });
    navigator.mediaSession.setActionHandler('nexttrack', queue.length > 0 || isJukeboxMode ? () => { onPlayNext?.(); } : null);
    navigator.mediaSession.setActionHandler('previoustrack', playHistory.length > 0 ? () => { onPlayPrevious?.(); } : null);

    return () => {
      navigator.mediaSession.setActionHandler('play', null);
      navigator.mediaSession.setActionHandler('pause', null);
      navigator.mediaSession.setActionHandler('nexttrack', null);
      navigator.mediaSession.setActionHandler('previoustrack', null);
    };
  }, [queue.length, isJukeboxMode, onPlayNext]);



  // Lock body scroll when mobile nav is open
  useEffect(() => {
    if (isMobileNavOpen) {
      document.body.style.overflow = 'hidden';
      return () => { document.body.style.overflow = ''; };
    }
  }, [isMobileNavOpen]);

  const renderSidebarContent = (collapsed: boolean, isMobile = false) => (
    <>
      {isMobile && (
      <div className={`flex items-center ${collapsed ? 'flex-col gap-1 px-2 py-4' : 'justify-between p-6'}`}>
        {!collapsed ? (
          <>
            <div>
              <h1 className="text-2xl font-bold flex items-center gap-2">
                <span aria-hidden="true" className="text-2xl leading-none">⛺️</span>
                <span>Camp</span>
              </h1>
              <p className="text-indigo-300 text-[10px] mt-1 uppercase tracking-widest font-bold opacity-60 flex items-center gap-1.5">
                <i className={`fa-solid ${getSeasonStyle(getTerm(new Date().toISOString())).icon}`}></i>
                {getTerm(new Date().toISOString())}
              </p>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setIsSidebarCollapsed(true)}
                className="hidden md:flex w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 items-center justify-center text-indigo-200 hover:text-white transition-colors"
                aria-label="Collapse sidebar"
              >
                <i className="fa-solid fa-angles-left text-xs"></i>
              </button>
              <button
                onClick={() => setIsMobileNavOpen(false)}
                className="md:hidden text-indigo-200 hover:text-white"
                aria-label="Close navigation"
              >
                <i className="fa-solid fa-xmark text-lg"></i>
              </button>
            </div>
          </>
        ) : (
          <>
            <span aria-hidden="true" className="text-xl leading-none">⛺️</span>
            <p className="text-indigo-300 text-[8px] uppercase tracking-widest font-bold opacity-60 flex items-center gap-1">
              <i className={`fa-solid ${getSeasonStyle(getTerm(new Date().toISOString())).icon}`}></i>
              {(() => { const t = getTerm(new Date().toISOString()); const [season, year] = t.split(' '); return `${season[0]}${year?.slice(-2)}`; })()}
            </p>
            <button
              onClick={() => setIsSidebarCollapsed(false)}
              className="w-6 h-6 rounded-md bg-white/10 hover:bg-white/20 flex items-center justify-center text-indigo-200 hover:text-white transition-colors"
              aria-label="Expand sidebar"
            >
              <i className="fa-solid fa-angles-right text-[10px]"></i>
            </button>
          </>
        )}
      </div>
      )}

      {/* Navigation */}
      <nav className={`${isMobile ? '' : 'flex-1'} overflow-y-auto ${collapsed ? 'px-2' : 'px-4'} py-4`}>
        {isMobile ? (
          /* Mobile: 2-column grid with section headers */
          <div>
            {menuGroups.map((group, gi) => (
              <div key={group.label}>
                <p className={`text-[10px] font-bold text-indigo-400/60 uppercase tracking-widest px-1 ${gi === 0 ? 'mb-1' : 'mt-3 mb-1'}`}>
                  {group.label}
                </p>
                <div className="grid grid-cols-2 gap-1">
                  {group.items.map((item) => (
                    <button
                      key={item.id}
                      data-nav-group={group.label}
                      onClick={() => handleNavigate(item.id as ViewState)}
                      disabled={!isLoggedIn && !isPublicMode && item.id !== 'dashboard'}
                      className={`flex items-center gap-2 px-3 py-1.5 rounded-lg transition-all text-sm ${
                        activeView === item.id
                          ? 'bg-indigo-700 text-white shadow-lg'
                          : 'text-indigo-100 hover:bg-indigo-800'
                      } ${!isLoggedIn && !isPublicMode && item.id !== 'dashboard' ? 'opacity-30 cursor-not-allowed' : ''}`}
                    >
                      <i className={`fa-solid ${item.icon} w-4 text-center`}></i>
                      <span className="font-medium">{item.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
            {isLoggedIn && (
              <div>
                <p className="text-[10px] font-bold text-indigo-400/60 uppercase tracking-widest px-1 mt-3 mb-1">More</p>
                <div className="grid grid-cols-2 gap-1">
                  {[
                    { id: 'settings', label: 'Settings', icon: 'fa-gear' },
                    { id: 'changelog', label: "What's New", icon: 'fa-bolt' },
                    { id: 'about', label: 'About', icon: 'fa-circle-info' },
                    { id: 'feedback', label: 'Feedback', icon: 'fa-comment-dots' },
                  ].map((item) => (
                    <button
                      key={item.id}
                      onClick={() => handleNavigate(item.id as ViewState)}
                      className={`flex items-center gap-2 px-3 py-1.5 rounded-lg transition-all text-sm ${
                        activeView === item.id
                          ? 'bg-indigo-700 text-white shadow-lg'
                          : 'text-indigo-100 hover:bg-indigo-800'
                      }`}
                    >
                      <i className={`fa-solid ${item.icon} w-4 text-center`}></i>
                      <span className="font-medium">{item.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          /* Desktop: grouped single-column list */
          menuGroups.map((group, gi) => (
            <div key={group.label}>
              {collapsed ? (
                gi > 0 && <div className="my-2 mx-2 border-t border-indigo-700/50"></div>
              ) : (
                <p className={`text-[10px] font-bold text-indigo-400/60 uppercase tracking-widest px-4 ${gi === 0 ? 'mb-1' : 'mt-4 mb-1'}`}>
                  {group.label}
                </p>
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => (
                  <button
                    key={item.id}
                    data-nav-group={group.label}
                    onClick={() => handleNavigate(item.id as ViewState)}
                    disabled={!isLoggedIn && !isPublicMode && item.id !== 'dashboard'}
                    title={collapsed ? item.label : undefined}
                    className={`w-full flex items-center ${collapsed ? 'justify-center px-0' : 'gap-2.5 px-3'} py-1.5 rounded-lg transition-all ${
                      activeView === item.id
                        ? 'bg-indigo-700 text-white shadow-lg'
                        : 'text-indigo-100 hover:bg-indigo-800'
                    } ${!isLoggedIn && !isPublicMode && item.id !== 'dashboard' ? 'opacity-30 cursor-not-allowed' : ''}`}
                  >
                    <i className={`fa-solid ${item.icon} w-5 text-center`}></i>
                    {!collapsed && <span className="font-medium">{item.label}</span>}
                  </button>
                ))}
              </div>
            </div>
          ))
        )}
      </nav>


      {/* Bottom panel */}
      <div className={`${collapsed ? 'p-2' : 'p-4'} bg-indigo-950/50 mt-auto ${collapsed ? 'space-y-3 flex flex-col items-center' : isMobile ? 'space-y-3' : 'space-y-4'}`}>
        {!isMobile && showMini && player && (
          <SidebarPlayer
            player={player}
            playback={playback}
            isLoading={isPlayerLoading}
            canNext={queue.length > 0 || isJukeboxMode}
            isJukeboxMode={isJukeboxMode}
            collapsed={collapsed}
            onPrev={goPrevOrRestart}
            onNext={() => onPlayNext?.()}
            onExpand={() => { setPlayerMode('dock'); if (playerSteppedAside) onToggleFeedback?.(); }}
            onFullScreen={() => setShowNowPlaying(true)}
          />
        )}
        {!isMobile && (isLoggedIn || isPublicMode) && onStartJukebox && (
          collapsed ? (
            <button
              onClick={isJukeboxMode ? onStopJukebox : onStartJukebox}
              title={isJukeboxMode ? 'Stop Camp Radio' : 'Start Camp Radio'}
              aria-label={isJukeboxMode ? 'Stop Camp Radio' : 'Start Camp Radio'}
              className="w-9 h-9 rounded-lg flex items-center justify-center hover:brightness-95 transition relative bg-amber-400 text-amber-950"
            >
              <i className="fa-solid fa-radio text-sm"></i>
              {isJukeboxMode && <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-red-500 animate-pulse"></span>}
            </button>
          ) : (
            <button
              onClick={isJukeboxMode ? onStopJukebox : onStartJukebox}
              className={`w-full flex items-center gap-2.5 rounded-lg px-3 py-2 hover:brightness-95 transition text-left bg-amber-400 text-amber-950 ${isUserMenuOpen ? 'opacity-0 pointer-events-none' : ''}`}
            >
              <i className="fa-solid fa-radio text-sm"></i>
              <span className="min-w-0">
                <span className="block text-sm font-bold leading-tight">Camp Radio</span>
                <span className="block text-[10px] font-bold uppercase tracking-widest opacity-70 leading-tight whitespace-nowrap">{isJukeboxMode ? 'On air · tap to stop' : 'Shuffle all songs'}</span>
              </span>
              {isJukeboxMode && <span className="ml-auto w-2 h-2 rounded-full bg-red-500 animate-pulse shrink-0"></span>}
            </button>
          )
        )}
        {isLoggedIn ? (
          isMobile ? (
            /* Mobile: inline user section — no dropdown */
            <div className="space-y-3">
              {/* Now playing / Camp Radio */}
              {player ? (
                <div
                  onClick={() => { setShowNowPlaying(true); setIsMobileNavOpen(false); }}
                  className={`rounded-xl p-3 cursor-pointer transition-colors ${isJukeboxMode ? 'bg-indigo-950/70 border border-amber-500/40 shadow-[0_0_12px_rgba(245,158,11,0.15)]' : 'bg-indigo-950/70 border border-indigo-800'}`}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg overflow-hidden flex-shrink-0">
                      <ArtworkImage
                        fileId={player.artworkFileId}
                        fallbackUrl={player.artworkUrl}
                        alt={`${player.title} artwork`}
                        className="w-full h-full object-cover"
                        containerClassName="w-full h-full flex items-center justify-center bg-indigo-100"
                        fallback={<i className="fa-solid fa-compact-disc text-sm text-indigo-400"></i>}
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-white truncate">{player.title}</p>
                      <p className="text-[10px] text-indigo-300 uppercase tracking-widest font-bold truncate">{player.artist}</p>
                    </div>
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      {!!currentTrackBocaCount && currentTrackBocaCount > 0 && (
                        <i className="fa-solid fa-star text-amber-400 text-[10px]"></i>
                      )}
                      {isPlayerLoading ? (
                        <div className="w-8 h-8 rounded-full bg-white/10 text-white flex items-center justify-center">
                          <i className="fa-solid fa-spinner fa-spin text-xs"></i>
                        </div>
                      ) : (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            if (!audioRef.current) return;
                            if (audioRef.current.paused) {
                              audioRef.current.play().catch(() => undefined);
                              setIsPlaying(true);
                            } else {
                              audioRef.current.pause();
                              setIsPlaying(false);
                            }
                          }}
                          className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-all"
                          aria-label={isPlaying ? 'Pause' : 'Play'}
                        >
                          <i className={`fa-solid ${isPlaying ? 'fa-pause' : 'fa-play'} text-xs`}></i>
                        </button>
                      )}
                      {queue.length > 0 && (
                        <button
                          onClick={(e) => { e.stopPropagation(); onPlayNext?.(); }}
                          className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-all"
                          aria-label="Next track"
                        >
                          <i className="fa-solid fa-forward-step text-xs"></i>
                        </button>
                      )}
                    </div>
                  </div>
                  {(queue.length > 0 || isJukeboxMode) && (
                    <p className="text-[10px] text-indigo-400 mt-2 pl-1 flex items-center gap-1.5">
                      {isJukeboxMode && <i className="fa-solid fa-radio text-amber-400 text-[9px]"></i>}
                      {queue.length > 0 ? `${queue.length} song${queue.length !== 1 ? 's' : ''} in queue` : 'Camp Radio'}
                    </p>
                  )}
                </div>
              ) : (isLoggedIn || isPublicMode) && onStartJukebox ? (
                <button
                  onClick={() => { onStartJukebox(); setIsMobileNavOpen(false); }}
                  className="w-full flex items-center gap-3 bg-gradient-to-r from-amber-500/20 to-orange-500/20 border border-amber-500/30 rounded-xl p-3 transition-all"
                >
                  <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-amber-400 to-amber-600 text-white flex items-center justify-center flex-shrink-0 shadow-lg shadow-amber-500/20">
                    <i className="fa-solid fa-radio text-sm"></i>
                  </div>
                  <div className="text-left">
                    <p className="text-sm font-semibold text-white">Camp Radio</p>
                    <p className="text-[10px] text-indigo-300 uppercase tracking-widest font-bold">Shuffle all songs</p>
                  </div>
                </button>
              ) : null}
              {/* User row with inline theme + logout */}
              <div className="flex items-center gap-3">
                {userProfile?.pictureOverrideUrl || userProfile?.picture ? (
                  <ArtworkImage
                    fileId={undefined}
                    fallbackUrl={userProfile.pictureOverrideUrl || userProfile.picture}
                    alt={userProfile.name || 'User profile'}
                    className="w-8 h-8 rounded-full object-cover border border-white/30"
                    fallback={
                      <div className="w-8 h-8 rounded-full bg-amber-400 text-indigo-900 flex items-center justify-center font-bold text-xs">
                        KC
                      </div>
                    }
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-amber-400 text-indigo-900 flex items-center justify-center font-bold text-xs">
                    KC
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold truncate">{userProfile?.name || 'Camp Admin'}</p>
                  {userProfile?.role === 'visitor' ? (
                    <p className="text-[10px] font-bold uppercase tracking-widest text-amber-400 flex items-center gap-1">
                      <i className="fa-solid fa-id-badge text-[8px]"></i>
                      Visitor Pass
                    </p>
                  ) : (
                    <p className="text-[10px] text-indigo-400 font-bold uppercase flex items-center gap-1">
                      <span className={`w-1.5 h-1.5 rounded-full ${isSyncing ? 'bg-amber-400 animate-pulse' : 'bg-green-400'}`}></span>
                      {isSyncing ? 'Syncing...' : 'Connected'}
                    </p>
                  )}
                </div>
                {onThemeChange && (
                  <div className="flex items-center gap-0.5">
                    {([
                      { mode: 'light' as const, icon: 'fa-sun' },
                      { mode: 'dark' as const, icon: 'fa-moon' },
                      { mode: 'system' as const, icon: 'fa-desktop' },
                    ]).map(({ mode, icon }) => (
                      <button
                        key={mode}
                        onClick={() => onThemeChange(mode)}
                        className={`theme-picker-btn w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
                          themePreference === mode
                            ? 'bg-indigo-500 text-white theme-picker-active'
                            : 'text-white/30 hover:text-white/60'
                        }`}
                        title={mode.charAt(0).toUpperCase() + mode.slice(1)}
                      >
                        <i className={`fa-solid ${icon} text-[10px]`}></i>
                      </button>
                    ))}
                  </div>
                )}
                <button
                  onClick={onLogout}
                  className="w-7 h-7 rounded-full bg-white/10 hover:bg-rose-500/20 text-indigo-200 hover:text-rose-200 flex items-center justify-center transition-colors"
                  aria-label="Log out"
                >
                  <i className="fa-solid fa-arrow-right-from-bracket text-xs"></i>
                </button>
              </div>
            </div>
          ) : (
            /* Desktop: dropdown user menu */
            <div className="relative" ref={userMenuRef}>
              <button
                onClick={() => setIsUserMenuOpen((open) => !open)}
                className={`${collapsed ? '' : 'w-full'} flex items-center ${collapsed ? 'justify-center' : 'gap-3 text-left'}`}
                aria-expanded={isUserMenuOpen}
                aria-haspopup="menu"
                title={collapsed ? (userProfile?.name || 'User menu') : undefined}
              >
              {userProfile?.pictureOverrideUrl || userProfile?.picture ? (
                <ArtworkImage
                  fileId={undefined}
                  fallbackUrl={userProfile.pictureOverrideUrl || userProfile.picture}
                  alt={userProfile.name || 'User profile'}
                  className={`${collapsed ? 'w-8 h-8' : 'w-10 h-10'} rounded-full object-cover border border-white/30`}
                  fallback={
                    <div className={`${collapsed ? 'w-8 h-8 text-xs' : 'w-10 h-10'} rounded-full bg-amber-400 text-indigo-900 flex items-center justify-center font-bold`}>
                      KC
                    </div>
                  }
                />
              ) : (
                <div className={`${collapsed ? 'w-8 h-8 text-xs' : 'w-10 h-10'} rounded-full bg-amber-400 text-indigo-900 flex items-center justify-center font-bold`}>
                  KC
                </div>
              )}
                {!collapsed && (
                  <>
                    <div className="overflow-hidden flex-1">
                      <p className="text-sm font-semibold truncate">{userProfile?.name || 'Camp Admin'}</p>
                      {userProfile?.role === 'visitor' ? (
                        <p className="text-[10px] font-bold uppercase tracking-widest text-amber-400 flex items-center gap-1">
                          <i className="fa-solid fa-id-badge text-[8px]"></i>
                          Visitor Pass
                        </p>
                      ) : (
                        <p className="text-[10px] text-indigo-400 font-bold uppercase flex items-center gap-1">
                          <span className={`w-1.5 h-1.5 rounded-full ${isSyncing ? 'bg-amber-400 animate-pulse' : 'bg-green-400'}`}></span>
                          {isSyncing ? 'Syncing...' : 'Connected'}
                        </p>
                      )}
                    </div>
                    <i className={`fa-solid ${isUserMenuOpen ? 'fa-chevron-down' : 'fa-chevron-up'} text-indigo-200 text-xs`}></i>
                  </>
                )}
              </button>
              {isUserMenuOpen && (
                <div className={`absolute z-50 bg-indigo-950 border border-indigo-800 rounded-2xl shadow-xl overflow-hidden ${collapsed ? 'bottom-0 left-full ml-2 min-w-[160px]' : 'bottom-full mb-3 left-0 right-0'}`}>
                  {onThemeChange && (
                    <div className="px-3 pt-3 pb-2">
                      <div className="flex items-center gap-1 bg-white/20 rounded-full p-1">
                        {([
                          { mode: 'light' as const, icon: 'fa-sun', label: 'Light' },
                          { mode: 'dark' as const, icon: 'fa-moon', label: 'Dark' },
                          { mode: 'system' as const, icon: 'fa-desktop', label: 'System' },
                        ]).map(({ mode, icon, label }) => (
                          <button
                            key={mode}
                            onClick={(e) => { e.stopPropagation(); onThemeChange(mode); }}
                            className={`theme-picker-btn flex-1 h-8 rounded-full flex items-center justify-center transition-colors ${
                              themePreference === mode
                                ? 'bg-indigo-500 theme-picker-active'
                                : 'opacity-50 hover:opacity-100'
                            }`}
                            title={label}
                          >
                            <i className={`fa-solid ${icon} text-xs`}></i>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  <button
                    onClick={() => handleNavigate('settings')}
                    className="w-full px-4 py-3 text-left text-sm font-semibold text-indigo-100 hover:bg-indigo-900/60 flex items-center gap-3"
                  >
                    <i className="fa-solid fa-gear"></i>
                    Settings
                  </button>
                  <button
                    onClick={() => handleNavigate('changelog')}
                    className="w-full px-4 py-3 text-left text-sm font-semibold text-indigo-100 hover:bg-indigo-900/60 flex items-center gap-3"
                  >
                    <i className="fa-solid fa-bolt"></i>
                    What's New
                  </button>
                  {onOpenStatus && (
                    <button
                      onClick={() => { setIsUserMenuOpen(false); onOpenStatus(); }}
                      className="w-full px-4 py-3 text-left text-sm font-semibold text-indigo-100 hover:bg-indigo-900/60 flex items-center gap-3"
                    >
                      <i className="fa-regular fa-face-smile"></i>
                      <span className="min-w-0">
                        <span className="block">Update status</span>
                        {currentStatus && <span className="block text-[11px] font-normal text-indigo-300 truncate max-w-[10rem]">{currentStatus}</span>}
                      </span>
                    </button>
                  )}
                  {onOpenHelp && (
                    <button
                      onClick={() => { setIsUserMenuOpen(false); onOpenHelp(); }}
                      className="w-full px-4 py-3 text-left text-sm font-semibold text-indigo-100 hover:bg-indigo-900/60 flex items-center gap-3"
                    >
                      <i className="fa-regular fa-keyboard"></i>
                      Keyboard shortcuts
                      <kbd className="ml-auto font-mono text-[10px] px-1.5 rounded border border-indigo-700 text-indigo-300">?</kbd>
                    </button>
                  )}
                  <button
                    onClick={() => handleNavigate('about')}
                    className="w-full px-4 py-3 text-left text-sm font-semibold text-indigo-100 hover:bg-indigo-900/60 flex items-center gap-3"
                  >
                    <i className="fa-solid fa-circle-info"></i>
                    About Camp
                  </button>
                  <button
                    onClick={() => handleNavigate('feedback')}
                    className="w-full px-4 py-3 text-left text-sm font-semibold text-indigo-100 hover:bg-indigo-900/60 flex items-center gap-3"
                  >
                    <i className="fa-solid fa-comment-dots"></i>
                    Feedback
                  </button>
                  {isLoggedIn && (
                    <button
                      onClick={onLogout}
                      className="w-full px-4 py-3 text-left text-sm font-semibold text-rose-200 hover:bg-rose-500/10 flex items-center gap-3"
                    >
                      <i className="fa-solid fa-arrow-right-from-bracket"></i>
                      Log out
                    </button>
                  )}
                </div>
              )}
            </div>
          )
        ) : isPublicMode && onSignIn ? (
          collapsed ? (
            <button
              onClick={onSignIn}
              className="w-10 h-10 rounded-lg bg-white/10 hover:bg-white/20 text-indigo-200 hover:text-white flex items-center justify-center transition-colors"
              title="Sign in with Google"
            >
              <i className="fa-brands fa-google text-sm"></i>
            </button>
          ) : (
            <div className="text-center p-2 space-y-2">
              <p className="text-[10px] text-indigo-400 font-bold uppercase">Read-only mode</p>
              <button
                onClick={() => { onSignIn(); setIsMobileNavOpen(false); }}
                className="text-xs bg-white/10 hover:bg-white/20 w-full py-2.5 rounded-lg font-bold transition-colors flex items-center justify-center gap-2"
              >
                <i className="fa-brands fa-google"></i>
                Sign in with Google
              </button>
            </div>
          )
        ) : (
          !collapsed && (
            <div className="text-center p-2">
              <p className="text-[10px] text-indigo-400 font-bold uppercase mb-2">Offline Mode</p>
              <button className="text-xs bg-indigo-800 hover:bg-indigo-700 w-full py-2 rounded-lg font-bold transition-colors">
                Waiting for Auth
              </button>
            </div>
          )
        )}
      </div>
    </>
  );

  return (
    <div className="flex flex-col min-h-screen bg-slate-50">
        <header className="camp-topbar h-14 shrink-0 bg-white border-b border-slate-200 flex items-center justify-between pr-4 sticky top-0 z-40">
          <div className="flex items-center gap-0 flex-1 min-w-0 h-full">
             {/* Sidebar toggle: this slot is as wide as the collapsed sidebar, so it reads as the top of that column */}
             <div className="hidden md:flex h-full w-14 shrink-0 items-center justify-center border-r border-slate-200">
               <button
                 onClick={() => setIsSidebarCollapsed(c => !c)}
                 title={`${isSidebarCollapsed ? 'Show' : 'Hide'} sidebar ([)`}
                 aria-label={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                 aria-pressed={!isSidebarCollapsed}
                 className="w-8 h-8 rounded-lg text-slate-500 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition-colors"
               >
                 <i className={`fa-solid ${isSidebarCollapsed ? 'fa-angles-right' : 'fa-angles-left'} text-xs`}></i>
               </button>
             </div>
             <button
               className="md:hidden text-indigo-900 text-xl flex-shrink-0 ml-4"
               onClick={() => setIsMobileNavOpen(true)}
               aria-label="Open navigation"
             >
               <i className="fa-solid fa-bars"></i>
             </button>
             <button onClick={() => handleNavigate('dashboard')} title="Camp home" aria-label="Camp home" className="flex items-center gap-1.5 shrink-0 text-left hover:opacity-80 transition-opacity pl-2.5 md:min-w-[10.5rem] pr-3 min-w-0 whitespace-nowrap">
               <span aria-hidden="true" className="text-xl leading-none">⛺️</span>
               <span className="hidden sm:block text-base font-bold leading-none text-slate-800">Camp</span>
               {(() => { const t = getTerm(new Date().toISOString()); const st = getSeasonStyle(t); return (
                 <span title={`${t} semester`} className={`hidden md:inline-flex camp-chip camp-tone-${st.tone} items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-normal whitespace-nowrap`}>
                   <i className={`fa-solid ${st.icon} text-[7px]`}></i>{t}
                 </span>
               ); })()}
             </button>
             <h2 className="text-base font-semibold text-slate-800 capitalize flex items-center gap-2 min-w-0 truncate">
               {(() => {
                 const labels: Record<string, string> = { dashboard: 'Home', prompts: 'Prompts', assignments: 'Assignments', submissions: 'Songs', events: 'Events', campers: 'Campers', inbox: 'Inbox', bocas: 'BOCAs', semesters: 'Semesters', settings: 'Settings', changelog: "What's New", about: 'About Camp', feedback: 'Feedback' };
                 return <>
                   {labels[activeView] || activeView.split('-').join(' ')}
                 </>;
               })()}
             </h2>
          </div>
          <div className="flex items-center gap-2">

            {onOpenSearch && (isLoggedIn || isPublicMode) && (
              <button
                onClick={onOpenSearch}
                title={`Search everything (${MOD}K)`}
                aria-label="Search"
                className="h-9 px-3 rounded-full border border-slate-200 text-slate-500 hover:text-slate-700 hover:bg-slate-50 text-sm font-semibold flex items-center gap-2 transition-colors"
              >
                <i className="fa-solid fa-magnifying-glass"></i>
                <span className="hidden lg:inline">Search</span>
                <kbd className="hidden lg:inline font-mono text-[10px] px-1.5 py-0.5 rounded-md border border-slate-200 text-slate-400 font-normal">{MOD}K</kbd>
              </button>
            )}
            {isLoggedIn && !isPublicMode && onToggleFeedback && (
              <button
                onClick={onToggleFeedback}
                aria-pressed={!!feedbackOpen}
                title={whatsNewUnseen ? "Send feedback, and see what's new" : 'Send feedback about this screen'}
                aria-label="Feedback"
                className={`relative h-9 px-3 rounded-full border text-sm font-semibold flex items-center gap-2 transition-colors ${feedbackOpen ? 'bg-indigo-600 border-indigo-600 text-white' : 'border-slate-200 text-slate-500 hover:text-slate-700 hover:bg-slate-50'}`}
              >
                <i className="fa-regular fa-comment-dots"></i>
                <span className="hidden sm:inline">Feedback</span>
                {whatsNewUnseen && !feedbackOpen && <span className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-amber-400 ring-2 ring-white" aria-hidden="true"></span>}
              </button>
            )}
            {isLoggedIn && !isPublicMode && (
              <div className="relative" ref={notificationPanelRef}>
                <button
                  onClick={() => setIsNotificationPanelOpen(prev => !prev)}
                  className="relative text-slate-500 hover:text-slate-700 text-sm w-9 h-9 rounded-full border border-slate-200 flex items-center justify-center hover:bg-slate-50 transition-colors"
                  aria-label="Notifications"
                >
                  <i className="fa-solid fa-bell"></i>
                  {(unreadNotificationCount ?? 0) > 0 && (
                    <span className="absolute -top-1 -right-1 w-5 h-5 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center leading-none">
                      {unreadNotificationCount! > 9 ? '9+' : unreadNotificationCount}
                    </span>
                  )}
                </button>

                {isNotificationPanelOpen && (
                  <NotificationPanel
                    notifications={notifications || []}
                    onMarkRead={(id) => { onMarkNotificationRead?.(id); }}
                    onMarkAllRead={() => { onMarkAllNotificationsRead?.(); }}
                    onNavigate={(view, id) => {
                      onNotificationNavigate?.(view, id);
                      setIsNotificationPanelOpen(false);
                    }}
                    onClose={() => setIsNotificationPanelOpen(false)}
                  />
                )}
              </div>
            )}
            {!player && (isLoggedIn || isPublicMode) && onStartJukebox && (
              <button
                className="md:hidden text-amber-600 text-sm w-9 h-9 rounded-full border border-amber-200 bg-amber-50 flex items-center justify-center hover:bg-amber-100 transition-colors"
                onClick={onStartJukebox}
                aria-label="Camp Radio"
              >
                <i className="fa-solid fa-radio"></i>
              </button>
            )}
          </div>
        </header>
      <div className="flex flex-1 min-w-0">
      <aside className={`camp-sidebar ${isSidebarCollapsed ? 'w-14' : 'w-56'} bg-indigo-900 text-white flex-col hidden md:flex shrink-0 h-[calc(100vh-3.5rem)] sticky top-14 z-20 transition-[width] duration-200`}>
        {renderSidebarContent(isSidebarCollapsed)}
      </aside>

      {isMobileNavOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <button
            className="absolute inset-0 bg-slate-900/60"
            onClick={() => setIsMobileNavOpen(false)}
            aria-label="Close navigation overlay"
          />
          <aside className="camp-sidebar relative z-10 w-full bg-indigo-900 text-white flex flex-col h-full shadow-2xl overflow-y-auto" style={{ scrollbarWidth: 'none' }}>
            {renderSidebarContent(false, true)}
          </aside>
        </div>
      )}

      <main className="flex-1 flex flex-col min-w-0">

        {showNowPlaying && player && sheetMode && (
          <PlayerSheet
            player={player}
            queue={queue}
            playback={playback}
            isLoading={isPlayerLoading}
            hasHistory={playHistory.length > 0}
            canNext={queue.length > 0 || isJukeboxMode}
            isJukeboxMode={isJukeboxMode}
            lyricsDocUrl={currentTrackLyricsDocUrl}
            bocaCount={currentTrackBocaCount}
            isFavorited={isCurrentTrackFavorited}
            playlists={playlists}
            onPrev={goPrevOrRestart}
            onNext={() => onPlayNext?.()}
            onClose={() => setShowNowPlaying(false)}
            onStartJukebox={onStartJukebox}
            onStopJukebox={onStopJukebox}
            onToggleFavorite={onToggleFavorite}
            onAddToPlaylist={onAddToPlaylist}
            onCreatePlaylist={onCreatePlaylist}
            onRemoveFromQueue={(i) => onRemoveFromQueue?.(i)}
            onReorderQueue={(from, to) => onReorderQueue?.(from, to)}
            onClearQueue={() => onClearQueue?.()}
            onNavigateToSong={(id) => { onNavigateToSong?.(id); setShowNowPlaying(false); setIsMobileNavOpen(false); }}
            onNavigateToCamper={(id) => { onNavigateToCamper?.(id); setShowNowPlaying(false); setIsMobileNavOpen(false); }}
            onNavigateToAssignment={(id) => { onNavigateToAssignment?.(id); setShowNowPlaying(false); setIsMobileNavOpen(false); }}
          />
        )}

        {showNowPlaying && player && !sheetMode && (
          <NowPlayingOverlay
            player={player}
            queue={queue}
            audioRef={audioRef as React.RefObject<HTMLAudioElement>}
            userPausedRef={userPausedRef}
            isLoading={isPlayerLoading}
            onClose={() => setShowNowPlaying(false)}
            onPlayNext={() => onPlayNext?.()}
            onPlayPrevious={() => onPlayPrevious?.()}
            hasHistory={playHistory.length > 0}
            onRemoveFromQueue={(i) => onRemoveFromQueue?.(i)}
            onReorderQueue={(from, to) => onReorderQueue?.(from, to)}
            onClearQueue={() => onClearQueue?.()}
            onNavigateToSong={(id) => { onNavigateToSong?.(id); setShowNowPlaying(false); setIsMobileNavOpen(false); }}
            onNavigateToCamper={(id) => { onNavigateToCamper?.(id); setShowNowPlaying(false); setIsMobileNavOpen(false); }}
            onNavigateToAssignment={(id) => { onNavigateToAssignment?.(id); setShowNowPlaying(false); setIsMobileNavOpen(false); }}
            isJukeboxMode={isJukeboxMode}
            onStartJukebox={onStartJukebox}
            onStopJukebox={onStopJukebox}
            lyricsDocUrl={currentTrackLyricsDocUrl}
            bocaCount={currentTrackBocaCount}
            isFavorited={isCurrentTrackFavorited}
            onToggleFavorite={onToggleFavorite}
            playlists={playlists}
            onAddToPlaylist={onAddToPlaylist}
            onCreatePlaylist={onCreatePlaylist}
          />
        )}

        <div className="p-4 md:p-5 overflow-auto flex-1">
          {isLoggedIn && !hasInitialData ? (
            <div className="flex flex-col items-center justify-center h-full gap-4 text-slate-400">
              <i className="fa-solid fa-arrows-rotate animate-spin text-3xl text-indigo-400"></i>
              <p className="text-sm font-semibold">Loading your data...</p>
            </div>
          ) : (
            <div className="max-w-[1600px]">
              <NowPlayingProvider value={nowPlaying}><PlaybackTimeProvider value={playback.time}>{children}</PlaybackTimeProvider></NowPlayingProvider>
              <ToastHost />
            </div>
          )}
        </div>

        <footer className="border-t border-slate-200 bg-white px-4 md:px-6 py-2 text-[10px] text-slate-400 flex items-center gap-3">
          <span>Build: {import.meta.env.VITE_BUILD_ID || 'dev'}</span>
          <span className="ml-auto flex gap-3">
            <a href="/privacy" className="hover:text-slate-600">Privacy</a>
            <a href="/terms" className="hover:text-slate-600">Terms</a>
          </span>
        </footer>

        {showBar && player && (
          <PlayerBar
            player={player}
            playback={playback}
            isLoading={isPlayerLoading}
            queueCount={queue.length}
            hasHistory={playHistory.length > 0}
            canNext={queue.length > 0 || isJukeboxMode}
            isJukeboxMode={isJukeboxMode}
            canDock={isWide}
            onPrev={goPrevOrRestart}
            onNext={() => onPlayNext?.()}
            onDock={() => setPlayerMode('dock')}
            onFullScreen={() => setShowNowPlaying(true)}
            onNavigateToSong={(id) => onNavigateToSong?.(id)}
          />
        )}
      </main>

      {showDock && player && (
        <PlayerDock
          player={player}
          playback={playback}
          isLoading={isPlayerLoading}
          queue={queue}
          hasHistory={playHistory.length > 0}
          canNext={queue.length > 0 || isJukeboxMode}
          isJukeboxMode={isJukeboxMode}
          lyricsDocUrl={currentTrackLyricsDocUrl}
          bocaCount={currentTrackBocaCount}
          isFavorited={isCurrentTrackFavorited}
          playlists={playlists}
          onPrev={goPrevOrRestart}
          onNext={() => onPlayNext?.()}
          onMinimize={() => setPlayerMode('mini')}
          onFullScreen={() => setShowNowPlaying(true)}
          onStartJukebox={onStartJukebox}
          onStopJukebox={onStopJukebox}
          onToggleFavorite={onToggleFavorite}
          onAddToPlaylist={onAddToPlaylist}
          onCreatePlaylist={onCreatePlaylist}
          onRemoveFromQueue={(i) => onRemoveFromQueue?.(i)}
          onReorderQueue={(from, to) => onReorderQueue?.(from, to)}
          onClearQueue={() => onClearQueue?.()}
          onNavigateToSong={(id) => onNavigateToSong?.(id)}
          onNavigateToCamper={(id) => onNavigateToCamper?.(id)}
          onNavigateToAssignment={(id) => onNavigateToAssignment?.(id)}
        />
      )}



      {feedbackPanel}
      </div>

      {player && (
        <audio
          ref={audioRef}
          src={player.src || undefined}
          className="hidden"
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onEnded={() => { setIsPlaying(false); onPlayNext?.(); }}
        />
      )}
    </div>
  );
};

export default Layout;
