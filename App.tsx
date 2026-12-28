import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Prompt, Assignment, Submission, ViewState, PromptStatus, CamperProfile, CamperRole, Event, PlayableTrack, Boca, StatusUpdate, Comment, Collaboration, CollaboratorRole, Notification, Playlist } from './types';
import { buildPath, parsePath, parseHash, resolveShortId, getDefaultPageMeta, updateMetaTags, PageMeta, isPublicView, PUBLIC_DEFAULT_VIEW } from './router';
import LegalPage from './views/LegalPage';
import { DateFormat } from './utils';
import Layout from './components/Layout';
import SearchDialog from './components/SearchDialog';
import ShortcutsSheet from './components/ShortcutsSheet';
import StatusDialog from './components/StatusDialog';
import { buildIndex, Hit } from './components/searchIndex';
import { useDocText } from './components/useDocText';
import { GO_KEYS, isTypingTarget, dialogOpen } from './components/shortcuts';
import Dashboard from './views/Dashboard';
import PromptsPage from './views/PromptsPage';
import AssignmentsPage from './views/AssignmentsPage';
import SubmissionsPage from './views/SubmissionsPage';
import EventsPage from './views/EventsPage';
import PromptDetail from './views/PromptDetail';
import AssignmentDetail from './views/AssignmentDetail';
import SongDetail from './views/SongDetail';
import SettingsPage from './views/SettingsPage';
import ChangelogPage from './views/ChangelogPage';
import AboutPage from './views/AboutPage';
import CampersPage from './views/CampersPage';
import CamperDetail from './views/CamperDetail';
import InboxPage from './views/InboxPage';
import BOCAsPage from './views/BOCAsPage';
import FavoritesPage from './views/FavoritesPage';
import SemestersPage from './views/SemestersPage';
import SemesterDetail from './views/SemesterDetail';
import FeedbackPage from './views/FeedbackPage';
import FeedbackPanel from './components/FeedbackPanel';
import NotFoundState from './components/NotFoundState';
import PlaylistsPage from './views/PlaylistsPage';
import PlaylistDetail from './views/PlaylistDetail';
import * as googleService from './services/googleService';
import { getTerm, getTermSortKey, getDisplayArtist, getPrimaryVersion, isSubmissionVisible, isPlaylistVisible, smartShuffle } from './utils';

const CAMP_QUOTES = [
  'Raise a flag, grab your sleeping bag, every song lights a lamp, at camp sweet camp',
  "I've folded my sorrows, makes sense I've been long in that rut",
  "Bury all the memories with your mother's shovel, do a couple pushups and build up those chest muscles",
  'Two pieces white bread, horseradish mustard',
];

// Pick the best next track for jukebox auto-replenishment
function pickReplenishment(
  pool: PlayableTrack[],
  currentQueue: { submissionId?: string; camperId?: string; artist: string }[],
  recentHistory: { submissionId?: string; camperId?: string; artist: string }[],
  nowPlaying: { submissionId?: string; camperId?: string; artist: string } | null
): PlayableTrack | null {
  if (pool.length === 0) return null;

  // Build sets of recently played/queued submission IDs
  const recentIds = new Set<string>();
  const queuedIds = new Set<string>();
  const queueArtists = new Map<string, number>();

  if (nowPlaying?.submissionId) recentIds.add(nowPlaying.submissionId);
  for (const t of recentHistory) {
    if (t.submissionId) recentIds.add(t.submissionId);
  }
  for (const t of currentQueue) {
    if (t.submissionId) queuedIds.add(t.submissionId);
    const key = t.camperId || t.artist;
    queueArtists.set(key, (queueArtists.get(key) || 0) + 1);
  }

  // Score each candidate: lower = better
  const scored = pool
    .filter(t => !queuedIds.has(t.submissionId || ''))
    .map(t => {
      let score = 0;
      // Heavily penalize recently played songs
      if (recentIds.has(t.submissionId || '')) score += 100;
      // Penalize artists already in queue (proportional to count)
      const key = t.camperId || t.artist;
      score += (queueArtists.get(key) || 0) * 10;
      // Add small random jitter for variety
      score += Math.random() * 5;
      return { track: t, score };
    });

  if (scored.length === 0) {
    // All songs already queued — fall back to any song not currently playing
    const fallback = pool.filter(t => t.submissionId !== nowPlaying?.submissionId);
    return fallback.length > 0
      ? fallback[Math.floor(Math.random() * fallback.length)]
      : pool[Math.floor(Math.random() * pool.length)];
  }

  scored.sort((a, b) => a.score - b.score);
  // Pick from the top ~3 candidates randomly for some variety
  const topN = scored.slice(0, Math.min(3, scored.length));
  return topN[Math.floor(Math.random() * topN.length)].track;
}

const App: React.FC = () => {
  const [activeView, setActiveView] = useState<ViewState>('dashboard');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [prompts, setPrompts] = useState<Prompt[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [events, setEvents] = useState<Event[]>([]);

  const [isLoggedIn, setIsLoggedIn] = useState(false);
  // Set when a Google account signs in that isn't on the invite list
  const [notInvitedEmail, setNotInvitedEmail] = useState<string | null>(null);
  const [hasPublicData, setHasPublicData] = useState(false);
  const [isLoadingPublicData, setIsLoadingPublicData] = useState(true);
  const [isInitialSyncDone, setIsInitialSyncDone] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [spreadsheetId, setSpreadsheetId] = useState<string | null>(null);
  const [userProfile, setUserProfile] = useState<{ id?: string; name?: string; email?: string; picture?: string; location?: string; status?: string; pictureOverrideUrl?: string; intakeSemester?: string; role?: CamperRole } | null>(null);
  const [campers, setCampers] = useState<CamperProfile[]>([]);
  const [upvotedPromptIds, setUpvotedPromptIds] = useState<string[]>([]);
  const [favoritedSubmissionIds, setFavoritedSubmissionIds] = useState<string[]>([]);
  const [upvotedIssueNumbers, setUpvotedIssueNumbers] = useState<number[]>([]);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackUpvoteCounts, setFeedbackUpvoteCounts] = useState<Record<number, number>>({});
  const [collaborations, setCollaborations] = useState<Collaboration[]>([]);
  const [availableTags, setAvailableTags] = useState<string[]>([]);
  const [bocas, setBocas] = useState<Boca[]>([]);
  const [statusUpdates, setStatusUpdates] = useState<StatusUpdate[]>([]);
  const [comments, setComments] = useState<Comment[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);

  // Persist read notification IDs in localStorage so they survive re-auth
  const cacheReadNotificationIds = (ids: string[]) => {
    try {
      const existing = JSON.parse(localStorage.getItem('camp-read-notifications') || '[]') as string[];
      const merged = Array.from(new Set([...existing, ...ids]));
      localStorage.setItem('camp-read-notifications', JSON.stringify(merged));
    } catch {}
  };
  const mergeReadStatus = (notifs: Notification[]): Notification[] => {
    try {
      const cached = new Set(JSON.parse(localStorage.getItem('camp-read-notifications') || '[]') as string[]);
      if (cached.size === 0) return notifs;
      // Only clean up stale IDs when we actually have notifications to compare against;
      // an empty list means we didn't fetch (e.g. not logged in), not that there are none.
      if (notifs.length > 0) {
        const currentIds = new Set(notifs.map(n => n.id));
        const cleaned = [...cached].filter(id => currentIds.has(id));
        if (cleaned.length !== cached.size) {
          localStorage.setItem('camp-read-notifications', JSON.stringify(cleaned));
        }
      }
      return notifs.map(n => cached.has(n.id) ? { ...n, read: true } : n);
    } catch { return notifs; }
  };
  const [promptsSearch, setPromptsSearch] = useState('');
  const [promptsStatusFilter, setPromptsStatusFilter] = useState<'all' | PromptStatus>('all');
  const [promptsSortBy, setPromptsSortBy] = useState<'newest' | 'oldest' | 'upvotes' | 'title'>('newest');
  const [promptsViewMode, setPromptsViewMode] = useState<'cards' | 'list'>(() => window.localStorage.getItem('camp-prompts-view') === 'cards' ? 'cards' : 'list');
  const [assignmentsViewMode, setAssignmentsViewMode] = useState<'list' | 'cards'>(() => window.localStorage.getItem('camp-assignments-view') === 'cards' ? 'cards' : 'list');
  const [assignmentsSearch, setAssignmentsSearch] = useState('');
  const [assignmentsStatusFilter, setAssignmentsStatusFilter] = useState<'all' | 'Open' | 'Closed'>('all');
  const [assignmentsPromptFilter, setAssignmentsPromptFilter] = useState('all');
  const [assignmentsSortBy, setAssignmentsSortBy] = useState<'title-asc' | 'title-desc' | 'due-asc' | 'due-desc' | 'start-asc' | 'start-desc' | 'prompt-asc' | 'prompt-desc' | 'semester-desc' | 'semester-asc'>('due-asc');
  const [assignmentsSemesterFilter, setAssignmentsSemesterFilter] = useState('all');
  const [submissionsViewMode, setSubmissionsViewMode] = useState<'cards' | 'list'>(() => window.localStorage.getItem('camp-submissions-view') === 'cards' ? 'cards' : 'list');
  const [submissionsGridSize, setSubmissionsGridSize] = useState<3 | 4 | 5>(() => {
    const stored = window.localStorage.getItem('camp-songs-grid');
    if (stored === '3' || stored === '4' || stored === '5') return Number(stored) as 3 | 4 | 5;
    return 4;
  });
  const [submissionsSearch, setSubmissionsSearch] = useState('');
  const [submissionsAssignmentFilter, setSubmissionsAssignmentFilter] = useState('all');
  const [submissionsPromptFilter, setSubmissionsPromptFilter] = useState('all');
  const [submissionsSortBy, setSubmissionsSortBy] = useState<'date-desc' | 'date-asc' | 'title-asc' | 'title-desc' | 'assignment-asc' | 'assignment-desc' | 'prompt-asc' | 'prompt-desc' | 'semester-desc' | 'semester-asc'>('date-desc');
  const [submissionsSemesterFilter, setSubmissionsSemesterFilter] = useState('all');
  const [campersViewMode, setCampersViewMode] = useState<'list' | 'cards'>(() => window.localStorage.getItem('camp-campers-view') === 'cards' ? 'cards' : 'list');
  const [camperDetailSongsView, setCamperDetailSongsView] = useState<'cards' | 'list'>('list');
  const [camperDetailSearch, setCamperDetailSearch] = useState('');
  const [camperDetailSelectedTags, setCamperDetailSelectedTags] = useState<string[]>([]);
  const [bocasViewMode, setBocasViewMode] = useState<'cards' | 'list'>(() => {
    const stored = window.localStorage.getItem('camp-bocas-view');
    return stored === 'list' ? 'list' : 'cards';
  });
  const [bocasSearch, setBocasSearch] = useState('');
  const [semestersViewMode, setSemestersViewMode] = useState<'cards' | 'list'>(() => window.localStorage.getItem('camp-semesters-view') === 'cards' ? 'cards' : 'list');
  const [eventsViewMode, setEventsViewMode] = useState<'cards' | 'list'>(() => window.localStorage.getItem('camp-events-view') === 'cards' ? 'cards' : 'list');
  const [bocasSortBy, setBocasSortBy] = useState<'count-desc' | 'count-asc' | 'title-asc' | 'title-desc' | 'artist-asc' | 'artist-desc' | 'recent'>('count-desc');
  const [player, setPlayer] = useState<{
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
  } | null>(null);
  const [isPlayerLoading, setIsPlayerLoading] = useState(false);
  const [playingTrackId, setPlayingTrackId] = useState<string | null>(null);
  const [queueingTrackId, setQueueingTrackId] = useState<string | null>(null);
  const [upvotingPromptId, setUpvotingPromptId] = useState<string | null>(null);
  const [togglingFavoriteId, setTogglingFavoriteId] = useState<string | null>(null);
  const [queue, setQueue] = useState<{
    src: string;
    title: string;
    artist: string;
    camperId?: string;
    submissionId?: string;
    assignmentId?: string;
    assignmentTitle?: string;
    artworkFileId?: string;
    artworkUrl?: string;
  }[]>([]);
  const [playHistory, setPlayHistory] = useState<{
    src: string;
    title: string;
    artist: string;
    camperId?: string;
    submissionId?: string;
    assignmentId?: string;
    assignmentTitle?: string;
    artworkFileId?: string;
    artworkUrl?: string;
  }[]>([]);
  const [rememberMe, setRememberMe] = useState(() => window.localStorage.getItem('camp-remember') !== '0');
  const previousAudioUrl = useRef<string | null>(null);
  const [isJukeboxMode, setIsJukeboxMode] = useState(false);
  const isJukeboxModeRef = useRef(false);
  const jukeboxPoolRef = useRef<PlayableTrack[]>([]);
  const [themePreference, setThemePreference] = useState<'light' | 'dark' | 'system'>(() => {
    const stored = window.localStorage.getItem('camp-theme');
    if (stored === 'light' || stored === 'dark' || stored === 'system') {
      return stored;
    }
    return 'system';
  });
  const [dateFormat, setDateFormat] = useState<DateFormat>(() => {
    const stored = window.localStorage.getItem('camp-date-format');
    if (stored === 'yyyy-mm-dd' || stored === 'mm/dd/yyyy' || stored === 'dd/mm/yyyy' || stored === 'short' || stored === 'system') {
      return stored as DateFormat;
    }
    return 'system';
  });

  useEffect(() => {
    const onAuthSuccess = () => {
      setIsLoggedIn(true);
      googleService.fetchUserProfile()
        .then((profile) => {
          const normalized = {
            id: profile.sub || profile.id,
            name: profile.name,
            email: profile.email,
            picture: profile.picture
          };
          setUserProfile(normalized);
          window.localStorage.setItem('camp-auth', '1');
          if (normalized.email) {
            window.localStorage.setItem('camp-last-email', normalized.email);
          }
          handleInitialSync(normalized);
        })
        .catch((err) => {
          console.error('Failed to fetch user profile', err);
          handleInitialSync(null);
        });
    };

    // Try cached token immediately (no popup needed, no GSI script needed)
    if (window.localStorage.getItem('camp-auth') === '1') {
      if (googleService.tryCachedSignIn(onAuthSuccess)) {
        // Token restored from cache — still init GSI in background for future sign-ins
        const waitForGsi = setInterval(() => {
          // @ts-ignore
          if (typeof google !== 'undefined') {
            clearInterval(waitForGsi);
            googleService.initGoogleAuth(onAuthSuccess);
          }
        }, 500);
        return () => clearInterval(waitForGsi);
      }
    }

    // No cached token — wait for GSI then try silent sign-in (may show popup)
    const init = () => {
      googleService.initGoogleAuth(onAuthSuccess);
      if (window.localStorage.getItem('camp-auth') === '1') {
        const hint = window.localStorage.getItem('camp-last-email') || undefined;
        googleService.trySilentSignIn(hint);
      }
    };

    let retries = 0;
    const checkGoogle = setInterval(() => {
      // @ts-ignore
      if (typeof google !== 'undefined') {
        clearInterval(checkGoogle);
        init();
      } else if (retries > 20) {
        clearInterval(checkGoogle);
        console.error('Google GSI script failed to load.');
      }
      retries++;
    }, 500);

    return () => clearInterval(checkGoogle);
  }, []);

  // Fetch public data immediately (no auth needed) for visitors
  useEffect(() => {
    if (isLoggedIn || hasPublicData) return;
    googleService.fetchPublicData()
      .then(data => {
        // Only apply if auth hasn't succeeded in the meantime
        if (isLoggedIn) return;
        setAssignments(data.assignments);
        setSubmissions(data.submissions.map(s => s.lyricsDocUrl ? { ...s, lyrics: '' } : s));
        setCampers(data.campers);
        setCollaborations(data.collaborations);
        setBocas(data.bocas);
        setStatusUpdates(data.statusUpdates);
        setHasPublicData(true);
      })
      .catch(err => console.error('Public data fetch failed:', err))
      .finally(() => setIsLoadingPublicData(false));
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const applyTheme = () => {
      const resolved = themePreference === 'system' ? (media.matches ? 'dark' : 'light') : themePreference;
      root.dataset.theme = resolved;
      // Browser chrome (mobile address bar) matches the paper color (styles/app.css --bg)
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolved === 'dark' ? '#17150f' : '#f6f3ec');
    };

    applyTheme();
    if (themePreference === 'system') {
      const handler = () => applyTheme();
      media.addEventListener('change', handler);
      return () => media.removeEventListener('change', handler);
    }
  }, [themePreference]);

  useEffect(() => {
    window.localStorage.setItem('camp-theme', themePreference);
  }, [themePreference]);

  useEffect(() => {
    window.localStorage.setItem('camp-date-format', dateFormat);
  }, [dateFormat]);

  useEffect(() => {
    window.localStorage.setItem('camp-songs-grid', String(submissionsGridSize));
  }, [submissionsGridSize]);

  useEffect(() => {
    window.localStorage.setItem('camp-prompts-view', promptsViewMode);
    window.localStorage.setItem('camp-assignments-view', assignmentsViewMode);
    window.localStorage.setItem('camp-submissions-view', submissionsViewMode);
    window.localStorage.setItem('camp-campers-view', campersViewMode);
    window.localStorage.setItem('camp-bocas-view', bocasViewMode);
    window.localStorage.setItem('camp-semesters-view', semestersViewMode);
    window.localStorage.setItem('camp-events-view', eventsViewMode);
  }, [promptsViewMode, assignmentsViewMode, submissionsViewMode, campersViewMode, bocasViewMode, semestersViewMode, eventsViewMode]);

  useEffect(() => {
    window.localStorage.setItem('camp-remember', rememberMe ? '1' : '0');
  }, [rememberMe]);


  useEffect(() => {
    return () => {
      if (previousAudioUrl.current) {
        URL.revokeObjectURL(previousAudioUrl.current);
      }
    };
  }, []);

  // Polling effect: refresh data every 10 seconds
  useEffect(() => {
    if (!isLoggedIn || !spreadsheetId) return;

    const POLL_INTERVAL = 30000; // 30 seconds
    let intervalId: NodeJS.Timeout | null = null;
    let isPageVisible = !document.hidden;

    const startPolling = () => {
      if (intervalId) return; // Already polling
      intervalId = setInterval(() => {
        if (isPageVisible) {
          syncData();
        }
      }, POLL_INTERVAL);
    };

    const stopPolling = () => {
      if (intervalId) {
        clearInterval(intervalId);
        intervalId = null;
      }
    };

    const handleVisibilityChange = () => {
      isPageVisible = !document.hidden;
      if (isPageVisible) {
        // Page became visible - sync immediately and resume polling
        syncData();
        startPolling();
      } else {
        // Page hidden - stop polling to save quota
        stopPolling();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    startPolling();

    return () => {
      stopPolling();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isLoggedIn, spreadsheetId, userProfile?.email]);

  const handleInitialSync = async (profile: { id?: string; name?: string; email?: string; picture?: string } | null) => {
    setIsSyncing(true);
    try {
      const sId = await googleService.findOrCreateDatabase();
      setSpreadsheetId(sId);
      if (profile?.email) {
        try {
          await googleService.upsertUserProfile(sId, {
            id: profile.id || profile.email,
            name: profile.name || profile.email,
            email: profile.email,
            picture: profile.picture
          });
        } catch (e) {
          // Visitors in local dev may not have sheet write access — continue with read-only
          console.warn('Could not upsert user profile (read-only access?)', e);
        }
      } else {
        window.localStorage.removeItem('camp-auth');
      }
      const data = await googleService.fetchAllData(sId, profile?.email);
      setPrompts(data.prompts);
      setAssignments(data.assignments);
      setSubmissions(data.submissions.map(s => s.lyricsDocUrl ? { ...s, lyrics: '' } : s));
      setComments(data.comments);
      setCampers(data.campers);
      setEvents(data.events);
      setAvailableTags(data.tags);
      setCollaborations(data.collaborations);
      setBocas(data.bocas);
      setStatusUpdates(data.statusUpdates);
      setNotifications(mergeReadStatus(data.notifications));
      setPlaylists(data.playlists || []);
      if (profile?.email && sId) {
        googleService.checkDeadlineReminders(sId, data.assignments, data.notifications, profile.email)
          .then(newReminders => {
            if (newReminders.length > 0) {
              setNotifications(prev => [...newReminders, ...prev]);
            }
          })
          .catch(err => console.error('Failed to check deadline reminders', err));
      }
      if (profile?.email) {
        setUpvotedPromptIds(data.upvotedPromptIds);
        setFavoritedSubmissionIds(data.favoritedSubmissionIds);
        setUpvotedIssueNumbers(data.upvotedIssueNumbers);
        const match = data.campers.find((camper) => camper.email === profile.email);
        if (match) {
          let intakeSemester = match.intakeSemester;
          // Backfill: if no intake semester, compute from earliest submission
          if (!intakeSemester) {
            const userSubs = data.submissions.filter(s => s.camperId === profile.email && !s.deletedAt);
            if (userSubs.length > 0) {
              const earliest = userSubs.reduce((min, s) => {
                const date = s.versions?.length ? s.versions[0].timestamp : s.updatedAt;
                return date < min ? date : min;
              }, userSubs[0].versions?.length ? userSubs[0].versions[0].timestamp : userSubs[0].updatedAt);
              intakeSemester = getTerm(earliest);
            } else {
              intakeSemester = getTerm(new Date().toISOString());
            }
            // Persist to sheet
            googleService.updateUserProfileDetails(sId, { id: match.id, email: match.email, intakeSemester }).catch(() => {});
          }
          setUserProfile((prev) => ({
            ...prev,
            location: match.location,
            status: match.status,
            pictureOverrideUrl: match.pictureOverrideUrl,
            intakeSemester,
            role: match.role || 'camper'
          }));
        }
      } else {
        setUpvotedPromptIds([]);
        setFavoritedSubmissionIds([]);
      }

      // One-time: clear lyrics from sheet for songs that have a Google Doc
      googleService.clearLyricsForDocSongs(sId).catch(e => console.error('Failed to clear lyrics', e));

    } catch (e) {
      if (e instanceof googleService.NotInvitedError) {
        googleService.endSession();
        setIsLoggedIn(false);
        setUserProfile(null);
        setSpreadsheetId(null);
        setNotInvitedEmail(e.email || profile?.email || '');
        return;
      }
      console.error('Initial sync failed', e);
    } finally {
      setIsSyncing(false);
      setIsInitialSyncDone(true);
    }
  };

  const syncData = async () => {
    if (!spreadsheetId || !isLoggedIn) return;

    try {
      const data = await googleService.fetchAllData(spreadsheetId, userProfile?.email);
      setPrompts(data.prompts);
      setAssignments(data.assignments);
      setSubmissions(data.submissions.map(s => s.lyricsDocUrl ? { ...s, lyrics: '' } : s));
      setComments(data.comments);
      setCampers(data.campers);
      setEvents(data.events);
      setAvailableTags(data.tags);
      setCollaborations(data.collaborations);
      setBocas(data.bocas);
      setStatusUpdates(data.statusUpdates);
      setNotifications(mergeReadStatus(data.notifications));
      setPlaylists(data.playlists || []);

      if (userProfile?.email) {
        setUpvotedPromptIds(data.upvotedPromptIds);
        setFavoritedSubmissionIds(data.favoritedSubmissionIds);
        setUpvotedIssueNumbers(data.upvotedIssueNumbers);
        const match = data.campers.find((camper) => camper.email === userProfile.email);
        if (match) {
          setUserProfile((prev) => ({
            ...prev,
            location: match.location,
            status: match.status,
            pictureOverrideUrl: match.pictureOverrideUrl,
            intakeSemester: match.intakeSemester || prev?.intakeSemester,
            role: match.role || 'camper'
          }));
        }
      }
    } catch (e) {
      console.error('Background sync failed', e);
    }
  };

  const handleGiveBoca = async (submissionId: string, reason?: string) => {
    if (!userProfile?.email || !spreadsheetId) return;
    const boca = await googleService.createBoca(spreadsheetId, {
      fromEmail: userProfile.email,
      submissionId,
      reason
    });
    setBocas(prev => [...prev, boca]);

    const submission = submissions.find(s => s.id === submissionId);
    if (submission && submission.camperId !== userProfile.email) {
      googleService.createNotification(spreadsheetId, {
        recipientEmail: submission.camperId,
        type: 'boca_received',
        triggerUserEmail: userProfile.email,
        triggerUserName: userProfile.name || userProfile.email,
        entityType: 'song',
        entityId: submissionId,
        referenceId: boca.id,
        message: `gave a BOCA to "${submission.title}"`
      }).catch(err => console.error('Failed to create BOCA notification', err));
    }
  };

  const handleUpdateBocaReason = async (bocaId: string, reason: string) => {
    if (!spreadsheetId) return;
    setBocas(prev => prev.map(b => b.id === bocaId ? { ...b, reason } : b));
    await googleService.updateBocaReason(spreadsheetId, bocaId, reason);
  };

  const getTitleForEntity = (view: ViewState, id: string | null): string | null => {
    if (!id) return null;
    switch (view) {
      case 'prompt-detail':
        return prompts.find(p => p.id === id)?.title || null;
      case 'assignment-detail':
        return assignments.find(a => a.id === id)?.title || null;
      case 'song-detail':
        return submissions.find(s => s.id === id)?.title || null;
      case 'event-detail':
        return events.find(e => e.id === id)?.title || null;
      case 'camper-detail': {
        const camper = campers.find(c => c.id === id || c.email === id);
        return camper?.name || null;
      }
      case 'semester-detail':
        return id;
      default:
        return null;
    }
  };

  const getPageMeta = (view: ViewState, id: string | null): PageMeta => {
    if (!id) return getDefaultPageMeta(view);
    switch (view) {
      case 'song-detail': {
        const sub = submissions.find(s => s.id === id);
        if (!sub) return { title: 'Song' };
        const assignment = assignments.find(a => a.id === sub.assignmentId);
        const image = sub.artworkFileId
          ? `https://drive.google.com/thumbnail?id=${sub.artworkFileId}&sz=w600`
          : undefined;
        return {
          title: sub.title,
          description: `By ${sub.camperName}${assignment ? ` · ${assignment.title}` : ''}`,
          image,
        };
      }
      case 'prompt-detail': {
        const prompt = prompts.find(p => p.id === id);
        if (!prompt) return { title: 'Prompt' };
        return {
          title: prompt.title,
          description: prompt.description?.slice(0, 200) || undefined,
        };
      }
      case 'assignment-detail': {
        const a = assignments.find(x => x.id === id);
        if (!a) return { title: 'Assignment' };
        return {
          title: a.title,
          description: a.instructions?.slice(0, 200) || undefined,
        };
      }
      case 'event-detail': {
        const ev = events.find(e => e.id === id);
        if (!ev) return { title: 'Event' };
        const dateStr = new Date(ev.startDateTime).toLocaleDateString('en-US', {
          weekday: 'long', month: 'long', day: 'numeric',
        });
        return {
          title: ev.title,
          description: `${dateStr}${ev.description ? ` · ${ev.description.slice(0, 150)}` : ''}`,
        };
      }
      case 'camper-detail': {
        const camper = campers.find(c => c.id === id || c.email === id);
        if (!camper) return { title: 'Camper' };
        return {
          title: camper.name,
          description: camper.status ? `"${camper.status}"${camper.location ? ` · ${camper.location}` : ''}` : camper.location || undefined,
        };
      }
      case 'semester-detail':
        return { title: id || 'Semester' };
      default:
        return getDefaultPageMeta(view);
    }
  };

  const navigateTo = (view: ViewState, id: string | null = null, { replace = false } = {}) => {
    setActiveView(view);
    setSelectedId(id);
    window.scrollTo(0, 0);
    const title = getTitleForEntity(view, id);
    const urlPath = buildPath(view, id, title);
    const state = { view, id };
    if (replace) {
      window.history.replaceState(state, '', urlPath);
    } else {
      window.history.pushState(state, '', urlPath);
    }
    updateMetaTags(getPageMeta(view, id));
  };

  // Handle URL routing: initialize from pathname on mount + browser back/forward
  useEffect(() => {
    // Legacy hash redirect: convert old /#/songs/... URLs to path URLs
    const hash = window.location.hash;
    if (hash && hash !== '#/' && hash !== '#') {
      const parsed = parseHash(hash);
      const title = getTitleForEntity(parsed.view, parsed.id);
      const newPath = buildPath(parsed.view, parsed.id, title);
      setActiveView(parsed.view);
      setSelectedId(parsed.id);
      window.history.replaceState({ view: parsed.view, id: parsed.id }, '', newPath);
    } else {
      // Normal path-based routing
      const parsed = parsePath(window.location.pathname);
      if (parsed.view !== 'dashboard' || parsed.id) {
        setActiveView(parsed.view);
        setSelectedId(parsed.id);
        window.history.replaceState({ view: parsed.view, id: parsed.id }, '', window.location.pathname);
      } else {
        window.history.replaceState({ view: activeView, id: selectedId }, '', window.location.pathname);
      }
    }

    const handlePopState = (e: PopStateEvent) => {
      const view = e.state?.view || parsePath(window.location.pathname).view;
      const id = e.state?.id || parsePath(window.location.pathname).id;
      setActiveView(view);
      setSelectedId(id || null);
      window.scrollTo(0, 0);
      updateMetaTags(getPageMeta(view, id || null));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Re-resolve URL after data loads (handles shared links opened in new tab)
  const hasResolvedUrl = useRef(false);
  useEffect(() => {
    if (hasResolvedUrl.current) return;
    if (assignments.length === 0 && submissions.length === 0 && campers.length === 0) return;

    const parsed = parsePath(window.location.pathname);
    if (!parsed.id) return;

    let resolvedId: string | null = parsed.id;
    switch (parsed.view) {
      case 'prompt-detail':
        resolvedId = resolveShortId(parsed.id, prompts.map(p => p.id));
        break;
      case 'assignment-detail':
        resolvedId = resolveShortId(parsed.id, assignments.map(a => a.id));
        break;
      case 'song-detail':
        resolvedId = resolveShortId(parsed.id, submissions.map(s => s.id));
        break;
      case 'event-detail':
        resolvedId = resolveShortId(parsed.id, events.map(e => e.id));
        break;
      case 'camper-detail':
        resolvedId = resolveShortId(parsed.id, [
          ...campers.map(c => c.id),
          ...campers.map(c => c.email)
        ]);
        break;
    }

    // Only stop once the slug really resolved. Data loads in stages (campers or
    // assignments can arrive before submissions), so an early miss must retry.
    if (resolvedId) {
      hasResolvedUrl.current = true;
      setActiveView(parsed.view);
      setSelectedId(resolvedId);
      window.history.replaceState({ view: parsed.view, id: resolvedId }, '', window.location.pathname);
      updateMetaTags(getPageMeta(parsed.view, resolvedId));
    }
  }, [prompts, assignments, submissions, campers, events]);

  // Route guard: redirect non-public views when in public mode
  const isPublicMode = !isLoggedIn && hasPublicData;
  const isVisitor = userProfile?.role === 'visitor';
  const canWrite = isLoggedIn && !isVisitor;
  useEffect(() => {
    if (isPublicMode && !isPublicView(activeView)) {
      navigateTo(PUBLIC_DEFAULT_VIEW);
    }
  }, [isPublicMode, activeView]);

  const handleAddPrompt = async (newPrompt: Prompt) => {
    setPrompts(prev => [newPrompt, ...prev]);
    if (spreadsheetId) {
      try {
        await googleService.appendSheetRow(spreadsheetId, 'Prompts!A1', [[
          newPrompt.id, newPrompt.title, newPrompt.description, newPrompt.tags.join(','),
          newPrompt.upvotes, newPrompt.status, newPrompt.createdAt, newPrompt.createdBy,
          newPrompt.deletedAt || '', newPrompt.deletedBy || ''
        ]]);
      } catch (error) {
        console.error('Failed to save prompt to sheet', error);
        alert('Prompt saved locally, but failed to sync to the sheet. Please try again.');
      }
    }
  };

  const handleUpdatePrompt = async (updatedPrompt: Prompt) => {
    setPrompts(prev => prev.map(p => p.id === updatedPrompt.id ? updatedPrompt : p));
    if (spreadsheetId) {
      try {
        await googleService.updatePromptRow(spreadsheetId, updatedPrompt);
      } catch (error) {
        console.error('Failed to update prompt in sheet', error);
        alert('Prompt updated locally, but failed to sync to the sheet. Please try again.');
      }
    }
  };

  const handlePromptUpvote = async (prompt: Prompt) => {
    if (!userProfile?.email) {
      alert('Please sign in to upvote prompts.');
      return;
    }
    if (upvotingPromptId === prompt.id) return;

    // Hearting a prompt you already hearted takes the heart back
    if (upvotedPromptIds.includes(prompt.id)) {
      setUpvotingPromptId(prompt.id);
      const reduced = { ...prompt, upvotes: Math.max(prompt.upvotes - 1, 0) };
      setPrompts(prev => prev.map(p => p.id === prompt.id ? reduced : p));
      setUpvotedPromptIds(prev => prev.filter(id => id !== prompt.id));
      if (!spreadsheetId) { setUpvotingPromptId(null); return; }
      try {
        await googleService.removePromptUpvote(spreadsheetId, prompt.id, userProfile.email);
        await googleService.updatePromptRow(spreadsheetId, reduced);
      } catch (error) {
        console.error('Failed to remove prompt upvote', error);
        setPrompts(prev => prev.map(p => p.id === prompt.id ? prompt : p));
        setUpvotedPromptIds(prev => prev.includes(prompt.id) ? prev : [...prev, prompt.id]);
        alert('Couldn\'t remove your heart. Please try again.');
      } finally {
        setUpvotingPromptId(null);
      }
      return;
    }

    setUpvotingPromptId(prompt.id);
    const updatedPrompt = { ...prompt, upvotes: prompt.upvotes + 1 };
    setPrompts(prev => prev.map(p => p.id === prompt.id ? updatedPrompt : p));
    setUpvotedPromptIds(prev => [...prev, prompt.id]);

    if (!spreadsheetId) { setUpvotingPromptId(null); return; }
    try {
      await googleService.appendPromptUpvote(spreadsheetId, {
        promptId: prompt.id,
        userEmail: userProfile.email,
        userName: userProfile.name || userProfile.email
      });
      await googleService.updatePromptRow(spreadsheetId, updatedPrompt);
    } catch (error) {
      console.error('Failed to upvote prompt', error);
      setPrompts(prev => prev.map(p => p.id === prompt.id ? prompt : p));
      setUpvotedPromptIds(prev => prev.filter(id => id !== prompt.id));
      alert('Upvote failed to sync. Please try again.');
    } finally {
      setUpvotingPromptId(null);
    }
  };

  const handleFeedbackUpvote = async (issueNumber: number) => {
    if (!userProfile?.email || !spreadsheetId) return;
    if (upvotedIssueNumbers.includes(issueNumber)) return;

    setUpvotedIssueNumbers(prev => [...prev, issueNumber]);
    setFeedbackUpvoteCounts(prev => ({ ...prev, [issueNumber]: (prev[issueNumber] || 0) + 1 }));

    try {
      await googleService.appendFeedbackUpvote(spreadsheetId, {
        issueNumber,
        userEmail: userProfile.email,
        userName: userProfile.name || userProfile.email
      });
    } catch (error) {
      console.error('Failed to upvote issue', error);
      setUpvotedIssueNumbers(prev => prev.filter(n => n !== issueNumber));
      setFeedbackUpvoteCounts(prev => ({ ...prev, [issueNumber]: Math.max((prev[issueNumber] || 1) - 1, 0) }));
    }
  };

  const handleSubmitFeedback = async (data: { type: 'bug' | 'feature'; title: string; body: string; screen?: string; element?: string }) => {
    if (!userProfile?.name) return;
    const label = data.type === 'bug' ? 'bug' : 'enhancement';
    // The screen is a view name plus a short id (see feedbackShared.ts): issues are public.
    const meta = [data.screen && `Screen: ${data.screen}`, data.element].filter(Boolean).join('\n');
    const body = meta ? `${data.body}${data.body ? '\n\n' : ''}${meta}` : data.body;
    return googleService.createGitHubIssue({
      title: data.title,
      body,
      labels: [label],
      submittedBy: userProfile.name,
    });
  };

  const handleLoadFeedbackUpvoteCounts = async () => {
    if (!spreadsheetId) return;
    try {
      const counts = await googleService.fetchFeedbackUpvoteCounts(spreadsheetId);
      setFeedbackUpvoteCounts(counts);
    } catch (error) {
      console.error('Failed to load feedback upvote counts', error);
    }
  };

  const handleToggleFavorite = async (submissionId: string) => {
    if (!userProfile?.email || !spreadsheetId) return;
    setTogglingFavoriteId(submissionId);
    const isFavorited = favoritedSubmissionIds.includes(submissionId);
    if (isFavorited) {
      setFavoritedSubmissionIds(prev => prev.filter(id => id !== submissionId));
      try {
        await googleService.removeFavorite(spreadsheetId, userProfile.email, submissionId);
      } catch (error) {
        console.error('Failed to remove favorite', error);
        setFavoritedSubmissionIds(prev => [...prev, submissionId]);
      }
    } else {
      setFavoritedSubmissionIds(prev => [...prev, submissionId]);
      try {
        await googleService.appendFavorite(spreadsheetId, {
          userEmail: userProfile.email,
          submissionId
        });
      } catch (error) {
        console.error('Failed to add favorite', error);
        setFavoritedSubmissionIds(prev => prev.filter(id => id !== submissionId));
      }
    }
    setTogglingFavoriteId(null);
  };

  const handleAddCollaborator = async (submissionId: string, camperId: string, camperName: string, role: string) => {
    if (!spreadsheetId) return;
    const tempId = Math.random().toString(36).substr(2, 9);
    const newCollab: Collaboration = { id: tempId, submissionId, camperId, camperName, role: role as CollaboratorRole, createdAt: new Date().toISOString() };
    setCollaborations(prev => [...prev, newCollab]);
    try {
      const realId = await googleService.addCollaborator(spreadsheetId, { submissionId, camperId, camperName, role });
      setCollaborations(prev => prev.map(c => c.id === tempId ? { ...c, id: realId } : c));
    } catch (error) {
      console.error('Failed to add collaborator', error);
      setCollaborations(prev => prev.filter(c => c.id !== tempId));
    }
  };

  const handleRemoveCollaborator = async (collaboratorId: string) => {
    if (!spreadsheetId) return;
    const removed = collaborations.find(c => c.id === collaboratorId);
    setCollaborations(prev => prev.filter(c => c.id !== collaboratorId));
    try {
      await googleService.removeCollaborator(spreadsheetId, collaboratorId);
    } catch (error) {
      console.error('Failed to remove collaborator', error);
      if (removed) setCollaborations(prev => [...prev, removed]);
    }
  };

  const handleAddCollaborators = (submissionId: string, collaborators: Array<{ camperId: string; camperName: string; role: string }>) => {
    for (const c of collaborators) {
      handleAddCollaborator(submissionId, c.camperId, c.camperName, c.role);
    }
  };

  const handleAddAssignment = async (newAssignment: Assignment) => {
    let assignmentWithFolderAndEvent = newAssignment;
    if (spreadsheetId && userProfile?.email) {
      // Create Drive folder
      try {
        const folderId = await googleService.createAssignmentFolder(newAssignment.title);
        assignmentWithFolderAndEvent = { ...assignmentWithFolderAndEvent, driveFolderId: folderId };
      } catch (error) {
        console.error('Failed to create Drive folder for assignment', error);
        alert('Assignment saved, but Drive folder could not be created.');
      }

      // Auto-create the listening party (7pm on due date)
      try {
        const [y, m, d] = newAssignment.dueDate.split('-').map(Number);
        const eventStart = new Date(y, m - 1, d, 19, 0, 0, 0); // 7:00 PM local
        const eventEnd = new Date(y, m - 1, d, 21, 0, 0, 0); // 9:00 PM local

        const event = await googleService.createEvent(spreadsheetId, {
          assignmentId: newAssignment.id,
          title: `${newAssignment.title} - Listening Party`,
          description: newAssignment.instructions,
          startDateTime: eventStart.toISOString(),
          endDateTime: eventEnd.toISOString(),
          location: 'Virtual',
          createdBy: userProfile.email
        });

        assignmentWithFolderAndEvent = { ...assignmentWithFolderAndEvent, eventId: event.id };
        setEvents(prev => [event, ...prev]);
      } catch (error) {
        console.error('Failed to create listening party for assignment', error);
        alert('Assignment saved, but the listening party event could not be created.');
      }
    }

    setAssignments(prev => [assignmentWithFolderAndEvent, ...prev]);
    if (spreadsheetId) {
      try {
        const promptIdsStr = (assignmentWithFolderAndEvent.promptIds?.length ? assignmentWithFolderAndEvent.promptIds : [assignmentWithFolderAndEvent.promptId]).filter(Boolean).join(',');
        await googleService.appendSheetRow(spreadsheetId, 'Assignments!A1', [[
          assignmentWithFolderAndEvent.id,
          promptIdsStr,
          assignmentWithFolderAndEvent.title,
          assignmentWithFolderAndEvent.startDate || '',
          assignmentWithFolderAndEvent.dueDate,
          assignmentWithFolderAndEvent.assignedTo.join(','),
          assignmentWithFolderAndEvent.instructions,
          assignmentWithFolderAndEvent.status,
          assignmentWithFolderAndEvent.driveFolderId || '',
          assignmentWithFolderAndEvent.eventId || '',
          assignmentWithFolderAndEvent.deletedAt || '',
          assignmentWithFolderAndEvent.deletedBy || '',
          assignmentWithFolderAndEvent.createdAt || new Date().toISOString(),
          (assignmentWithFolderAndEvent.extraCreditPromptIds || []).join(',')
        ]]);
      } catch (error) {
        console.error('Failed to save assignment to sheet', error);
        alert('Assignment saved locally, but failed to sync to the sheet. Please try again.');
      }

      // Notify assigned campers
      if (userProfile?.email) {
        const recipients = assignmentWithFolderAndEvent.assignedTo
          .map(email => email.trim())
          .filter(email => email && email.includes('@'));
        googleService.createNotifications(spreadsheetId, recipients.map(email => ({
          recipientEmail: email,
          type: 'new_assignment' as const,
          triggerUserEmail: userProfile.email,
          triggerUserName: userProfile.name || userProfile.email,
          entityType: 'assignment' as const,
          entityId: assignmentWithFolderAndEvent.id,
          referenceId: assignmentWithFolderAndEvent.id,
          message: `posted a new assignment: "${assignmentWithFolderAndEvent.title}"`
        }))).catch(err => console.error('Failed to create assignment notifications', err));
      }
    }
  };

  const handleAddSubmission = async (newSubmission: Submission) => {
    setSubmissions(prev => [newSubmission, ...prev]);
    if (spreadsheetId) {
      try {
        await googleService.appendSheetRow(spreadsheetId, 'Submissions!A1', [[
          newSubmission.id, newSubmission.assignmentId, newSubmission.camperId, newSubmission.camperName,
          newSubmission.title, newSubmission.lyrics, JSON.stringify(newSubmission.versions),
          newSubmission.details, newSubmission.updatedAt, newSubmission.lyricsDocUrl || '',
          newSubmission.lyricsRevisionCount ?? 0,
          newSubmission.artworkFileId || '', newSubmission.artworkUrl || '',
          newSubmission.deletedAt || '', newSubmission.deletedBy || '',
          newSubmission.primaryVersionId || '',
          newSubmission.status || '',
          newSubmission.isExtraCredit ? 'true' : '',
          newSubmission.aboutDocUrl || ''
        ]]);
      } catch (error) {
        console.error('Failed to save submission to sheet', error);
        alert('Submission saved locally, but failed to sync to the sheet. Please try again.');
      }
    }
  };

  const handleUpdateSubmission = async (updatedSubmission: Submission) => {
    setSubmissions(prev => prev.map(s => s.id === updatedSubmission.id ? updatedSubmission : s));
    if (spreadsheetId) {
      try {
        await googleService.updateSubmissionRow(spreadsheetId, updatedSubmission);
      } catch (error) {
        console.error('Failed to update submission in sheet', error);
        alert('Song updated locally, but failed to sync to the sheet. Please try again.');
      }
    }
  };

  const handleCreateEventForAssignment = async (assignmentId: string) => {
    if (!spreadsheetId || !userProfile?.email) return;

    const assignment = assignments.find(a => a.id === assignmentId);
    if (!assignment) return;

    try {
      const [y, m, d] = assignment.dueDate.split('-').map(Number);
      const eventStart = new Date(y, m - 1, d, 19, 0, 0, 0); // 7:00 PM local
      const eventEnd = new Date(y, m - 1, d, 21, 0, 0, 0); // 9:00 PM local

      const event = await googleService.createEvent(spreadsheetId, {
        assignmentId: assignment.id,
        title: `${assignment.title} - Listening Party`,
        description: assignment.instructions,
        startDateTime: eventStart.toISOString(),
        endDateTime: eventEnd.toISOString(),
        location: 'Virtual',
        createdBy: userProfile.email
      });

      setEvents(prev => [event, ...prev]);

      const updatedAssignment = { ...assignment, eventId: event.id };
      setAssignments(prev => prev.map(a => a.id === assignmentId ? updatedAssignment : a));

      try {
        await googleService.updateAssignmentRow(spreadsheetId, updatedAssignment);
      } catch (error) {
        console.error('Failed to update assignment with event ID', error);
      }
    } catch (error: any) {
      console.error('Failed to create event', error);
      alert(`Failed to create the listening party: ${error?.message || error}`);
    }
  };

  const handleUpdateAssignment = async (updatedAssignment: Assignment) => {
    setAssignments(prev => prev.map(a => a.id === updatedAssignment.id ? updatedAssignment : a));
    if (spreadsheetId) {
      try {
        await googleService.updateAssignmentRow(spreadsheetId, updatedAssignment);
      } catch (error) {
        console.error('Failed to update assignment in sheet', error);
        alert('Assignment updated locally, but failed to sync to the sheet. Please try again.');
      }
    }
  };

  const handleUpdateEvent = async (updatedEvent: Event) => {
    setEvents(prev => prev.map(e => e.id === updatedEvent.id ? updatedEvent : e));
    if (spreadsheetId) {
      try {
        await googleService.updateEventRow(spreadsheetId, updatedEvent);
      } catch (error) {
        console.error('Failed to update event', error);
        alert('Event updated locally, but failed to save to the sheet. Please try again.');
      }
    }
  };

  const getAssignmentInfo = (submissionId?: string): { id?: string; title?: string } => {
    if (!submissionId) return {};
    const sub = submissions.find(s => s.id === submissionId);
    if (!sub?.assignmentId) return {};
    const a = assignments.find(a => a.id === sub.assignmentId);
    return a ? { id: a.id, title: a.title } : {};
  };

  const handlePlayTrack = async (track: {
    versionId: string;
    title: string;
    artist: string;
    camperId?: string;
    submissionId?: string;
    assignmentId?: string;
    assignmentTitle?: string;
    artworkFileId?: string;
    artworkUrl?: string;
  }) => {
    // Save current track to history before playing new one
    if (player && player.src) {
      setPlayHistory(prev => [player, ...prev].slice(0, 50));
    }
    setPlayingTrackId(track.versionId);
    const info = getAssignmentInfo(track.submissionId);
    const assignmentId = track.assignmentId || info.id;
    const assignmentTitle = track.assignmentTitle || info.title;
    // Show player immediately with track info while audio loads
    setPlayer({
      src: '',
      title: track.title,
      artist: track.artist,
      camperId: track.camperId,
      submissionId: track.submissionId,
      versionId: track.versionId,
      assignmentId,
      assignmentTitle,
      artworkFileId: track.artworkFileId,
      artworkUrl: track.artworkUrl
    });
    setIsPlayerLoading(true);
    try {
      const blob = await googleService.fetchDriveFile(track.versionId);
      const url = URL.createObjectURL(blob);
      if (previousAudioUrl.current) {
        URL.revokeObjectURL(previousAudioUrl.current);
      }
      previousAudioUrl.current = url;
      setPlayer({
        src: url,
        title: track.title,
        artist: track.artist,
        camperId: track.camperId,
        submissionId: track.submissionId,
        versionId: track.versionId,
        assignmentId,
        assignmentTitle,
        artworkFileId: track.artworkFileId,
        artworkUrl: track.artworkUrl
      });
    } catch (error) {
      console.error('Failed to load audio', error);
      if (error instanceof googleService.DriveAccessError) {
        // File needs re-authorization via Picker — keep overlay open
        const confirmed = window.confirm(
          'This song was uploaded before the app\'s permissions were updated. To play it, select the file from your Google Drive.\n\nOpen Google Drive file picker?'
        );
        if (confirmed) {
          try {
            const files = await googleService.openDrivePicker({
              mimeTypes: googleService.AUDIO_PICKER_MIME_TYPES,
              multiSelect: false,
              title: 'Select the audio file to re-authorize',
            });
            if (files.length > 0) {
              // Share re-linked file so all campers can access it
              googleService.shareFilePublicly(files[0].id).catch(() => {});
              // Retry playback — Picker granted access to the selected file
              await handlePlayTrack({ ...track, versionId: files[0].id });
            }
          } catch (pickerError) {
            console.error('Picker failed', pickerError);
          }
        }
      } else {
        alert('Failed to load audio from Drive. Please try again.');
      }
    } finally {
      setIsPlayerLoading(false);
      setPlayingTrackId(null);
    }
  };

  const handleAddToQueue = async (track: {
    versionId: string;
    title: string;
    artist: string;
    camperId?: string;
    submissionId?: string;
    assignmentId?: string;
    assignmentTitle?: string;
    artworkFileId?: string;
    artworkUrl?: string;
  }) => {
    setQueueingTrackId(track.versionId);
    try {
      const blob = await googleService.fetchDriveFile(track.versionId);
      const url = URL.createObjectURL(blob);
      const info = getAssignmentInfo(track.submissionId);
      const assignmentId = track.assignmentId || info.id;
      const assignmentTitle = track.assignmentTitle || info.title;
      setQueue(prev => [...prev, {
        src: url,
        title: track.title,
        artist: track.artist,
        camperId: track.camperId,
        submissionId: track.submissionId,
        assignmentId,
        assignmentTitle,
        artworkFileId: track.artworkFileId,
        artworkUrl: track.artworkUrl
      }]);
    } catch (error) {
      console.error('Failed to add to queue', error);
      if (error instanceof googleService.DriveAccessError) {
        const confirmed = window.confirm(
          'This song needs to be re-authorized. Select the file from your Google Drive to re-link it.\n\nOpen Google Drive file picker?'
        );
        if (confirmed) {
          try {
            const files = await googleService.openDrivePicker({
              mimeTypes: googleService.AUDIO_PICKER_MIME_TYPES,
              multiSelect: false,
              title: 'Select the audio file to re-authorize',
            });
            if (files.length > 0) {
              // Share re-linked file so all campers can access it
              googleService.shareFilePublicly(files[0].id).catch(() => {});
              await handleAddToQueue({ ...track, versionId: files[0].id });
            }
          } catch (pickerError) {
            console.error('Picker failed', pickerError);
          }
        }
      } else {
        alert('Failed to load audio from Drive. Please try again.');
      }
    } finally {
      setQueueingTrackId(null);
    }
  };

  const handleReorderQueue = (fromIndex: number, toIndex: number) => {
    setQueue(prev => {
      const updated = [...prev];
      const [moved] = updated.splice(fromIndex, 1);
      updated.splice(toIndex, 0, moved);
      return updated;
    });
  };

  const handleClearQueue = () => {
    setQueue(prev => {
      prev.forEach(t => URL.revokeObjectURL(t.src));
      return [];
    });
  };

  const handleRemoveFromQueue = (index: number) => {
    setQueue(prev => {
      const removed = prev[index];
      if (removed) URL.revokeObjectURL(removed.src);
      return prev.filter((_, i) => i !== index);
    });
  };

  useEffect(() => { isJukeboxModeRef.current = isJukeboxMode; }, [isJukeboxMode]);

  const handlePlayPrevious = () => {
    if (playHistory.length === 0) return;
    const [prev, ...restHistory] = playHistory;
    // Push current track back to front of queue
    if (player && player.src) {
      setQueue(q => [player, ...q]);
    }
    previousAudioUrl.current = prev.src;
    setPlayer(prev);
    setPlayHistory(restHistory);
  };

  const handlePlayNext = () => {
    if (queue.length === 0) {
      setPlayer(null);
      setIsJukeboxMode(false);
      return;
    }
    // Save current track to history
    if (player && player.src) {
      setPlayHistory(prev => [player, ...prev].slice(0, 50));
    }
    const [next, ...rest] = queue;
    previousAudioUrl.current = next.src;
    setPlayer(next);
    setQueue(rest);

    // Jukebox: smart replenishment — avoids recently played songs, spreads artists
    if (isJukeboxModeRef.current && jukeboxPoolRef.current.length > 0) {
      const historyForPick = player ? [player, ...playHistory] : playHistory;
      const replenishment = pickReplenishment(
        jukeboxPoolRef.current,
        rest,
        historyForPick,
        next
      );
      if (replenishment) handleAddToQueue(replenishment);
    }
  };

  const handleStartJukebox = async (tracks: PlayableTrack[]) => {
    if (tracks.length === 0) return;
    jukeboxPoolRef.current = tracks;
    setIsJukeboxMode(true);
    queue.forEach(t => URL.revokeObjectURL(t.src));
    setQueue([]);
    // Smart shuffle: spread artists apart, avoid clusters
    const shuffled = smartShuffle(tracks);
    await handlePlayTrack(shuffled[0]);
    const queueSize = Math.min(9, shuffled.length - 1);
    for (let i = 1; i <= queueSize; i++) {
      handleAddToQueue(shuffled[i]);
    }
  };

  const handleStopJukebox = () => {
    setIsJukeboxMode(false);
    jukeboxPoolRef.current = [];
  };

  // Shuffle play: clears queue, smart-shuffles tracks, plays first, queues rest in order
  const handleShufflePlay = async (tracks: PlayableTrack[]) => {
    if (tracks.length === 0) return;
    setQueue(prev => { prev.forEach(t => URL.revokeObjectURL(t.src)); return []; });
    const shuffled = smartShuffle(tracks);
    await handlePlayTrack(shuffled[0]);
    for (let i = 1; i < shuffled.length; i++) {
      await handleAddToQueue(shuffled[i]);
    }
  };

  const handleProfileUpdate = async (updates: { location?: string; status?: string; pictureOverrideUrl?: string; intakeSemester?: string }) => {
    if (!spreadsheetId || !userProfile?.email) return;
    try {
      await googleService.updateUserProfileDetails(spreadsheetId, {
        id: userProfile.id,
        email: userProfile.email,
        name: userProfile.name,
        location: updates.location,
        status: updates.status,
        pictureOverrideUrl: updates.pictureOverrideUrl,
        intakeSemester: updates.intakeSemester
      });
      setUserProfile((prev) => ({
        ...prev,
        location: updates.location ?? prev?.location,
        status: updates.status ?? prev?.status,
        pictureOverrideUrl: updates.pictureOverrideUrl ?? prev?.pictureOverrideUrl,
        intakeSemester: updates.intakeSemester ?? prev?.intakeSemester
      }));
      const statusChanged = updates.status !== undefined && updates.status !== userProfile?.status;
      setCampers((prev) =>
        prev.map((camper) =>
          camper.email === userProfile.email
            ? {
                ...camper,
                location: updates.location ?? camper.location,
                status: updates.status ?? camper.status,
                pictureOverrideUrl: updates.pictureOverrideUrl ?? camper.pictureOverrideUrl,
                intakeSemester: updates.intakeSemester ?? camper.intakeSemester,
              }
            : camper
        )
      );
      if (statusChanged && updates.status) {
        const entry = await googleService.createStatusUpdate(spreadsheetId, {
          camperEmail: userProfile.email,
          camperName: userProfile.name,
          status: updates.status
        });
        setStatusUpdates(prev => [entry, ...prev]);
      }
    } catch (error) {
      console.error('Failed to update profile', error);
      alert('Profile update failed. Please try again.');
    }
  };

  const handleAddCamper = async (email: string, role: CamperRole, name?: string) => {
    if (!spreadsheetId) return;
    await googleService.addInvitedUser(spreadsheetId, { email, name, role });
    // Send invite email via worker
    try {
      const baseUrl = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') ? 'https://camp.themichaelwarren.com' : '';
      await fetch(`${baseUrl}/api/send-invite`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${googleService.getAccessToken()}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email, name, role }),
      });
    } catch (err) {
      console.error('Failed to send invite email', err);
    }
    // Refresh campers list
    const updatedCampers = await googleService.fetchCampers(spreadsheetId);
    setCampers(updatedCampers);
  };

  const handleCancelInvite = async (email: string) => {
    if (!spreadsheetId) return;
    await googleService.deletePendingUser(spreadsheetId, email);
    const updatedCampers = await googleService.fetchCampers(spreadsheetId);
    setCampers(updatedCampers);
  };

  // --- Playlists ---
  const handleCreatePlaylist = async (title: string) => {
    if (!spreadsheetId || !userProfile?.email) return;
    const tempId = Math.random().toString(36).substr(2, 9);
    const now = new Date().toISOString();
    const newPlaylist: Playlist = {
      id: tempId, title, description: '', creatorEmail: userProfile.email, creatorName: userProfile.name || 'Unknown',
      submissionIds: [], createdAt: now, updatedAt: now
    };
    setPlaylists(prev => [newPlaylist, ...prev]);
    try {
      const realId = await googleService.createPlaylist(spreadsheetId, { title, creatorEmail: userProfile.email, creatorName: userProfile.name || 'Unknown' });
      setPlaylists(prev => prev.map(p => p.id === tempId ? { ...p, id: realId } : p));
    } catch (e) {
      console.error('Failed to create playlist', e);
      setPlaylists(prev => prev.filter(p => p.id !== tempId));
    }
  };

  const handleUpdatePlaylist = async (playlist: Playlist) => {
    if (!spreadsheetId) return;
    setPlaylists(prev => prev.map(p => p.id === playlist.id ? playlist : p));
    try {
      await googleService.updatePlaylistRow(spreadsheetId, playlist);
    } catch (e) {
      console.error('Failed to update playlist', e);
    }
  };

  const handleDeletePlaylist = async (playlistId: string) => {
    if (!spreadsheetId || !userProfile?.email) return;
    const prev = playlists;
    setPlaylists(p => p.map(pl => pl.id === playlistId ? { ...pl, deletedAt: new Date().toISOString(), deletedBy: userProfile.email } : pl));
    try {
      await googleService.deletePlaylist(spreadsheetId, playlistId, userProfile.email);
    } catch (e) {
      console.error('Failed to delete playlist', e);
      setPlaylists(prev);
    }
  };

  const userPlaylistsList = playlists.filter(p => !p.deletedAt && p.creatorEmail === userProfile?.email).map(p => ({ id: p.id, title: p.title }));
  const handleAddToPlaylist = (submissionId: string, playlistId: string, versionId?: string) => {
    const pl = playlists.find(p => p.id === playlistId);
    if (!pl) return;
    const entry = versionId ? `${submissionId}:${versionId}` : submissionId;
    // Allow the same song with a different version (but not duplicate entries)
    if (!pl.submissionIds.includes(entry)) {
      handleUpdatePlaylist({ ...pl, submissionIds: [...pl.submissionIds, entry], updatedAt: new Date().toISOString() });
    }
  };

  const [heroQuote] = useState(() => CAMP_QUOTES[Math.floor(Math.random() * CAMP_QUOTES.length)]);

  const visibleNotifications = useMemo(() => {
    return notifications.filter(n => {
      if (n.entityType === 'song') {
        const sub = submissions.find(s => s.id === n.entityId);
        if (!sub || sub.deletedAt || sub.status === 'private') return false;
      }
      if (n.entityType === 'playlist') {
        const pl = playlists.find(p => p.id === n.entityId);
        if (!pl || pl.deletedAt || !pl.status || pl.status === 'private') return false;
      }
      return true;
    });
  }, [notifications, submissions, playlists]);

  const unreadNotificationCount = useMemo(
    () => visibleNotifications.filter(n => !n.read).length,
    [visibleNotifications]
  );

  const handleMarkNotificationRead = async (notificationId: string) => {
    setNotifications(prev => prev.map(n =>
      n.id === notificationId ? { ...n, read: true } : n
    ));
    cacheReadNotificationIds([notificationId]);
    if (spreadsheetId) {
      googleService.markNotificationRead(spreadsheetId, notificationId)
        .catch(err => console.error('Failed to mark notification read', err));
    }
  };

  const handleMarkAllNotificationsRead = async () => {
    if (!userProfile?.email || !spreadsheetId) return;
    cacheReadNotificationIds(notifications.map(n => n.id));
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    googleService.markAllNotificationsRead(spreadsheetId, userProfile.email)
      .catch(err => console.error('Failed to mark all notifications read', err));
  };

  // ---- Your own profile: location and status (camper page, user menu and search all use this) ----
  const updateMyProfile = async (data: { location?: string; status?: string }) => {
    const email = userProfile?.email;
    if (!spreadsheetId || !email) return;
    const updates = data.status !== undefined ? { ...data, statusUpdatedAt: new Date().toISOString() } : data;
    await googleService.updateUserProfileDetails(spreadsheetId, { email, ...updates });
    setCampers(prev => prev.map(c => c.email === email ? { ...c, ...updates } : c));
    if (data.status && userProfile) {
      const entry = await googleService.createStatusUpdate(spreadsheetId, { camperEmail: email, camperName: userProfile.name || email, status: data.status });
      setStatusUpdates(prev => [entry, ...prev]);
    }
  };
  const [statusOpen, setStatusOpen] = useState(false);
  const myStatus = campers.find(c => c.email === userProfile?.email)?.status || '';
  const myRecentStatuses = useMemo(
    () => Array.from(new Set(statusUpdates.filter(u => u.camperEmail === userProfile?.email).sort((a, b) => b.timestamp.localeCompare(a.timestamp)).map(u => u.status))),
    [statusUpdates, userProfile?.email]
  );
  const canSetStatus = isLoggedIn && !isPublicMode && !!userProfile?.email && campers.some(c => c.email === userProfile.email);

  // ---- Search, keyboard shortcuts ----
  const startRadio = () => {
    const tracks = submissions
      .filter(s => getPrimaryVersion(s)?.id)
      .map(s => {
        const primary = getPrimaryVersion(s)!;
        return {
          versionId: primary.id,
          title: s.title,
          artist: getDisplayArtist(s, collaborations),
          camperId: s.camperId,
          submissionId: s.id,
          artworkFileId: s.artworkFileId,
          artworkUrl: s.artworkUrl,
        } as PlayableTrack;
      });
    if (tracks.length > 0) handleStartJukebox(tracks);
  };
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchEverOpened, setSearchEverOpened] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [goPending, setGoPending] = useState(false);
  useEffect(() => { if (searchOpen) setSearchEverOpened(true); }, [searchOpen]);
  const searchableSubmissions = useMemo(
    () => submissions.filter(s => !s.deletedAt && isSubmissionVisible(s, userProfile?.email || '', collaborations)),
    [submissions, userProfile?.email, collaborations]
  );
  // Lyrics and About text are fetched from Google Docs in the background, only once search has been opened
  const docText = useDocText(searchableSubmissions, searchEverOpened);
  const canGoTo = (view: ViewState) => (isPublicMode ? isPublicView(view) : isLoggedIn);
  const searchDocs = useMemo(() => {
    if (!searchEverOpened) return [];
    const semesterNames = Array.from(new Set<string>(assignments.filter(a => !a.deletedAt).map(a => getTerm(a.dueDate))));
    return buildIndex({
      submissions: searchableSubmissions,
      assignments: assignments.filter(a => !a.deletedAt),
      prompts: isPublicMode ? [] : prompts,
      campers,
      events: isPublicMode ? [] : events,
      playlists: playlists.filter(pl => isPlaylistVisible(pl, userProfile?.email || '', submissions)),
      comments: isPublicMode ? [] : comments,
      bocas,
      statusUpdates,
      semesters: semesterNames,
      lyrics: docText.lyrics,
      about: docText.about,
      canGo: canGoTo,
      actions: [
        ...(isLoggedIn || isPublicMode ? [{ id: 'radio', title: 'Start Camp Radio', sub: 'Shuffle all songs', keywords: 'radio shuffle play jukebox music' }] : []),
        { id: 'theme-light', title: 'Theme: light', keywords: 'appearance color' },
        { id: 'theme-dark', title: 'Theme: dark', keywords: 'appearance color night' },
        { id: 'theme-system', title: 'Theme: match my device', keywords: 'appearance color system auto' },
        ...(canSetStatus ? [{ id: 'status', title: 'Update my status', sub: myStatus ? `Now: ${myStatus}` : 'Tell camp what you are up to', keywords: 'status mood away busy writing what am i doing' }] : []),
        ...(isLoggedIn && !isPublicMode ? [{ id: 'feedback', title: 'Send feedback', sub: 'Report a bug or share an idea', keywords: 'report bug idea problem' }] : []),
        { id: 'help', title: 'Keyboard shortcuts', sub: 'Press ?', keywords: 'keys hotkeys help' },
      ],
    });
  }, [searchEverOpened, searchableSubmissions, assignments, prompts, campers, events, playlists, comments, bocas, statusUpdates, docText.lyrics, docText.about, isPublicMode, isLoggedIn, userProfile?.email, canSetStatus, myStatus]);

  const openSearchHit = (hit: Hit, { play }: { play?: boolean }) => {
    const t = hit.target;
    if (t.action) {
      if (t.action === 'radio') startRadio();
      else if (t.action.startsWith('theme-')) setThemePreference(t.action.slice(6) as 'light' | 'dark' | 'system');
      else if (t.action === 'status') setStatusOpen(true);
      else if (t.action === 'feedback') setFeedbackOpen(true);
      else if (t.action === 'help') setHelpOpen(true);
      return;
    }
    if (t.view) navigateTo(t.view, t.id ?? null);
    if (play && t.submissionId) {
      const sub = submissions.find(x => x.id === t.submissionId);
      const primary = sub && getPrimaryVersion(sub);
      if (sub && primary) handlePlayTrack({ versionId: primary.id, title: sub.title, artist: getDisplayArtist(sub, collaborations), camperId: sub.camperId, submissionId: sub.id, assignmentId: sub.assignmentId, artworkFileId: sub.artworkFileId, artworkUrl: sub.artworkUrl });
    }
  };

  // ⌘K / "/" search, "?" help, "g" then a letter to jump to a screen. Plain keys stay quiet while typing or while a dialog is open.
  const keyCtx = useRef({ navigateTo, canGoTo });
  keyCtx.current = { navigateTo, canGoTo };
  useEffect(() => {
    let goAt = 0;
    let goTimer: ReturnType<typeof setTimeout> | undefined;
    const endGo = () => { goAt = 0; setGoPending(false); if (goTimer) clearTimeout(goTimer); };
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'k') { e.preventDefault(); setHelpOpen(false); setSearchOpen(o => !o); return; }
      if (e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target) || dialogOpen()) return;
      if (e.key === '/') { e.preventDefault(); setSearchOpen(true); return; }
      if (e.key === '?') { e.preventDefault(); setHelpOpen(true); return; }
      if (goAt && Date.now() - goAt < 1500) {
        const hit = GO_KEYS.find(g => g.key === e.key.toLowerCase());
        endGo();
        if (hit && keyCtx.current.canGoTo(hit.view)) { e.preventDefault(); keyCtx.current.navigateTo(hit.view); }
        return;
      }
      if (e.key === 'g' && !e.shiftKey) { goAt = Date.now(); setGoPending(true); goTimer = setTimeout(endGo, 1500); }
    };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); if (goTimer) clearTimeout(goTimer); };
  }, []);

  const allSemesters = useMemo(() => {
    const terms = new Set<string>();
    assignments.filter(a => !a.deletedAt).forEach(a => terms.add(getTerm(a.dueDate)));
    submissions.filter(s => isSubmissionVisible(s, userProfile?.email || '', collaborations)).forEach(s => {
      const date = s.versions?.length ? s.versions[0].timestamp : s.updatedAt;
      terms.add(getTerm(date));
    });
    return Array.from(terms).sort((a, b) => getTermSortKey(b) - getTermSortKey(a));
  }, [assignments, submissions]);

  // A detail page whose item isn't in the data: private, removed, or a mistyped link. While data is still
  // loading, or while a short id from the URL is about to resolve to its full id, show nothing yet.
  const renderMissing = (what: string, backView: ViewState, backLabel: string, ids: string[]) => {
    const hasData = isLoggedIn ? isInitialSyncDone : hasPublicData;
    const resolving = !selectedId || ids.some(id => id === selectedId || id.endsWith(selectedId));
    if (!hasData || resolving) return null;
    return (
      <NotFoundState
        what={what}
        backLabel={backLabel}
        onBack={() => navigateTo(backView)}
        onSignIn={!isLoggedIn ? googleService.signIn : undefined}
      />
    );
  };

  const renderView = () => {
    switch (activeView) {
      case 'dashboard':
        return (
          <Dashboard
            prompts={prompts.filter((p) => !p.deletedAt)}
            assignments={assignments.filter((a) => !a.deletedAt)}
            submissions={submissions.filter(s => isSubmissionVisible(s, userProfile?.email || '', collaborations))}
            events={events.filter((e) => !e.deletedAt)}
            campersCount={campers.length}
            isSyncing={isSyncing}
            onNavigate={navigateTo}
            onPlayTrack={handlePlayTrack}
            playingTrackId={playingTrackId}
            bocas={bocas}
            statusUpdates={statusUpdates}
            comments={comments.filter(c => {
              if (c.entityType === 'song') {
                const sub = submissions.find(s => s.id === c.entityId);
                if (!sub || sub.deletedAt || sub.status === 'private') return false;
              }
              if (c.entityType === 'playlist') {
                const pl = playlists.find(p => p.id === c.entityId);
                if (!pl || pl.deletedAt || !pl.status || pl.status === 'private') return false;
              }
              return true;
            })}
            dateFormat={dateFormat}
            collaborations={collaborations}
          />
        );
      case 'inbox':
        return (
          <InboxPage
            prompts={prompts.filter(p => !p.deletedAt)}
            assignments={assignments.filter(a => !a.deletedAt)}
            submissions={submissions.filter(s => !s.deletedAt && s.status !== 'private')}
            campers={campers}
            comments={comments.filter(c => {
              if (c.entityType === 'song') {
                const sub = submissions.find(s => s.id === c.entityId);
                if (!sub || sub.deletedAt || sub.status === 'private') return false;
              }
              if (c.entityType === 'playlist') {
                const pl = playlists.find(p => p.id === c.entityId);
                if (!pl || pl.deletedAt || !pl.status || pl.status === 'private') return false;
              }
              return true;
            })}
            onNavigate={navigateTo}
            onPlayTrack={handlePlayTrack}
            onAddToQueue={handleAddToQueue}
            playingTrackId={playingTrackId}
            queueingTrackId={queueingTrackId}
            favoritedSubmissionIds={favoritedSubmissionIds}
            onToggleFavorite={handleToggleFavorite}
            bocas={bocas}
            statusUpdates={statusUpdates}
            dateFormat={dateFormat}
            collaborations={collaborations}
          />
        );
      case 'prompts':
        return spreadsheetId ? (
          <PromptsPage
            prompts={prompts.filter((p) => !p.deletedAt)}
            assignments={assignments.filter((a) => !a.deletedAt)}
            onAdd={canWrite ? handleAddPrompt : undefined}
            onUpdate={canWrite ? handleUpdatePrompt : undefined}
            onUpvote={canWrite ? handlePromptUpvote : undefined}
            onViewDetail={(id) => navigateTo('prompt-detail', id)}
            userProfile={userProfile}
            upvotedPromptIds={upvotedPromptIds}
            upvotingPromptId={upvotingPromptId}
            spreadsheetId={spreadsheetId}
            searchTerm={promptsSearch}
            onSearchTermChange={setPromptsSearch}
            statusFilter={promptsStatusFilter}
            onStatusFilterChange={setPromptsStatusFilter}
            sortBy={promptsSortBy}
            onSortByChange={setPromptsSortBy}
            viewMode={promptsViewMode}
            onViewModeChange={setPromptsViewMode}
          />
        ) : null;
      case 'assignments':
        return (
          <AssignmentsPage
            assignments={assignments.filter((a) => !a.deletedAt)}
            prompts={prompts.filter((p) => !p.deletedAt)}
            campersCount={campers.length}
            onAdd={canWrite ? handleAddAssignment : undefined}
            onViewDetail={(id) => navigateTo('assignment-detail', id)}
            onAddPrompt={canWrite ? handleAddPrompt : undefined}
            userProfile={userProfile}
            spreadsheetId={spreadsheetId}
            availableTags={availableTags}
            viewMode={assignmentsViewMode}
            onViewModeChange={setAssignmentsViewMode}
            searchTerm={assignmentsSearch}
            onSearchTermChange={setAssignmentsSearch}
            statusFilter={assignmentsStatusFilter}
            onStatusFilterChange={setAssignmentsStatusFilter}
            promptFilter={assignmentsPromptFilter}
            onPromptFilterChange={setAssignmentsPromptFilter}
            sortBy={assignmentsSortBy}
            onSortByChange={setAssignmentsSortBy}
            semesterFilter={assignmentsSemesterFilter}
            onSemesterFilterChange={setAssignmentsSemesterFilter}
            dateFormat={dateFormat}
          />
        );
      case 'submissions':
        return (
          <SubmissionsPage
            submissions={submissions.filter(s => isSubmissionVisible(s, userProfile?.email || '', collaborations))}
            assignments={assignments.filter((a) => !a.deletedAt)}
            prompts={prompts.filter((p) => !p.deletedAt)}
            onAdd={canWrite ? handleAddSubmission : undefined}
            onViewDetail={(id) => navigateTo('song-detail', id)}
            onPlayTrack={handlePlayTrack}
            onAddToQueue={handleAddToQueue}
            playingTrackId={playingTrackId}
            queueingTrackId={queueingTrackId}
            onStartJukebox={handleStartJukebox}
            userProfile={userProfile}
            viewMode={submissionsViewMode}
            onViewModeChange={setSubmissionsViewMode}
            searchTerm={submissionsSearch}
            onSearchTermChange={setSubmissionsSearch}
            assignmentFilter={submissionsAssignmentFilter}
            onAssignmentFilterChange={setSubmissionsAssignmentFilter}
            promptFilter={submissionsPromptFilter}
            onPromptFilterChange={setSubmissionsPromptFilter}
            sortBy={submissionsSortBy}
            onSortByChange={setSubmissionsSortBy}
            semesterFilter={submissionsSemesterFilter}
            onSemesterFilterChange={setSubmissionsSemesterFilter}
            bocas={bocas}
            dateFormat={dateFormat}
            gridSize={submissionsGridSize}
            onGridSizeChange={setSubmissionsGridSize}
            favoritedSubmissionIds={favoritedSubmissionIds}
            onToggleFavorite={isLoggedIn ? handleToggleFavorite : undefined}
            collaborations={collaborations}
            campers={campers}
            onAddCollaborators={canWrite ? handleAddCollaborators : undefined}
            playlists={isLoggedIn ? userPlaylistsList : undefined}
            onAddToPlaylist={isLoggedIn ? handleAddToPlaylist : undefined}
            onCreatePlaylist={canWrite ? handleCreatePlaylist : undefined}
          />
        );
      case 'events':
        return (
          <EventsPage
            events={events.filter((e) => !e.deletedAt)}
            assignments={assignments.filter((a) => !a.deletedAt)}
            onNavigate={navigateTo}
            onUpdateEvent={handleUpdateEvent}
            spreadsheetId={spreadsheetId || undefined}
            currentUser={userProfile}
            viewMode={eventsViewMode}
            onViewModeChange={setEventsViewMode}
          />
        );
      case 'prompt-detail':
        const p = prompts.find(pr => pr.id === selectedId);
        return p && spreadsheetId ? (
          <PromptDetail
            prompt={p}
            assignments={assignments.filter(a => (a.promptIds?.includes(p.id) || a.promptId === p.id || a.extraCreditPromptIds?.includes(p.id)) && !a.deletedAt)}
            submissions={submissions.filter(s => {
              const assignment = assignments.find(asn => asn.id === s.assignmentId);
              if (!assignment || !isSubmissionVisible(s, userProfile?.email || '', collaborations)) return false;
              const isRequiredPrompt = assignment.promptIds?.includes(p.id) || assignment.promptId === p.id;
              const isEcPrompt = assignment.extraCreditPromptIds?.includes(p.id);
              // Regular prompt: show all submissions; EC-only prompt: show only EC submissions
              if (isRequiredPrompt) return true;
              if (isEcPrompt) return !!s.isExtraCredit;
              return false;
            })}
            onNavigate={navigateTo}
            onUpdate={handleUpdatePrompt}
            onPlayTrack={handlePlayTrack}
            onAddToQueue={handleAddToQueue}
            onShufflePlay={handleShufflePlay}
            playingTrackId={playingTrackId}
            queueingTrackId={queueingTrackId}
            onUpvote={canWrite ? handlePromptUpvote : undefined}
            upvotedPromptIds={upvotedPromptIds}
            upvotingPromptId={upvotingPromptId}
            currentUser={userProfile}
            spreadsheetId={spreadsheetId}
            bocas={bocas}
            campers={campers}
            dateFormat={dateFormat}
            favoritedSubmissionIds={favoritedSubmissionIds}
            onToggleFavorite={handleToggleFavorite}
            collaborations={collaborations}
          />
        ) : renderMissing('prompt', 'prompts', 'Back to prompts', prompts.map(x => x.id));
      case 'assignment-detail':
        const a = assignments.find(as => as.id === selectedId);
        return a ? (
          <AssignmentDetail
            assignment={a}
            prompt={prompts.find(pr => pr.id === a.promptId)}
            prompts={prompts.filter((p) => !p.deletedAt)}
            assignments={assignments.filter((asn) => !asn.deletedAt)}
            submissions={submissions.filter(s => s.assignmentId === a.id && isSubmissionVisible(s, userProfile?.email || '', collaborations))}
            events={events.filter((e) => !e.deletedAt)}
            campersCount={campers.length}
            onNavigate={navigateTo}
            onUpdate={canWrite ? handleUpdateAssignment : undefined}
            onPlayTrack={handlePlayTrack}
            onAddToQueue={handleAddToQueue}
            onShufflePlay={handleShufflePlay}
            playingTrackId={playingTrackId}
            queueingTrackId={queueingTrackId}
            onAddSubmission={canWrite ? handleAddSubmission : undefined}
            onCreateEvent={canWrite ? handleCreateEventForAssignment : undefined}
            currentUser={isLoggedIn ? userProfile : undefined}
            spreadsheetId={spreadsheetId || undefined}
            onAddPrompt={canWrite ? handleAddPrompt : undefined}
            availableTags={availableTags}
            bocas={bocas}
            campers={campers}
            dateFormat={dateFormat}
            favoritedSubmissionIds={isLoggedIn ? favoritedSubmissionIds : undefined}
            onToggleFavorite={isLoggedIn ? handleToggleFavorite : undefined}
            collaborations={collaborations}
            onAddCollaborators={canWrite ? handleAddCollaborators : undefined}
            playlists={isLoggedIn ? userPlaylistsList : undefined}
            onAddToPlaylist={isLoggedIn ? handleAddToPlaylist : undefined}
            onCreatePlaylist={canWrite ? handleCreatePlaylist : undefined}
            allPlaylists={playlists.filter(p => !p.deletedAt)}
          />
        ) : renderMissing('assignment', 'assignments', 'Back to assignments', assignments.map(x => x.id));
      case 'song-detail':
        const s = submissions.find(su => su.id === selectedId);
        return s ? (
          <SongDetail
            submission={s}
            assignment={assignments.find(as => as.id === s.assignmentId && !as.deletedAt)}
            prompt={prompts.find(pr => pr.id === assignments.find(as => as.id === s.assignmentId && !as.deletedAt)?.promptId)}
            onNavigate={navigateTo}
            onUpdate={canWrite ? handleUpdateSubmission : undefined}
            onPlayTrack={handlePlayTrack}
            onAddToQueue={handleAddToQueue}
            playingTrackId={playingTrackId}
            queueingTrackId={queueingTrackId}
            currentUser={userProfile ? { name: userProfile.name || 'Anonymous', email: userProfile.email || '' } : undefined}
            spreadsheetId={spreadsheetId || undefined}
            bocas={bocas}
            currentUserEmail={userProfile?.email || ''}
            onGiveBoca={canWrite ? handleGiveBoca : undefined}
            onUpdateBocaReason={canWrite ? handleUpdateBocaReason : undefined}
            campers={campers}
            dateFormat={dateFormat}
            isFavorited={favoritedSubmissionIds.includes(s.id)}
            onToggleFavorite={isLoggedIn ? handleToggleFavorite : undefined}
            togglingFavorite={togglingFavoriteId === s.id}
            collaborations={collaborations}
            onAddCollaborator={canWrite ? handleAddCollaborator : undefined}
            onRemoveCollaborator={canWrite ? handleRemoveCollaborator : undefined}
            playlists={isLoggedIn ? userPlaylistsList : undefined}
            onAddToPlaylist={isLoggedIn ? handleAddToPlaylist : undefined}
            onCreatePlaylist={canWrite ? handleCreatePlaylist : undefined}
            allPlaylists={playlists.filter(p => !p.deletedAt)}
          />
        ) : renderMissing('song', 'submissions', 'Back to songs', submissions.map(x => x.id));
      case 'bocas':
        return (
          <BOCAsPage
            bocas={bocas}
            submissions={submissions.filter(sub => isSubmissionVisible(sub, userProfile?.email || '', collaborations))}
            assignments={assignments.filter(a => !a.deletedAt)}
            currentUserEmail={userProfile?.email || ''}
            onNavigate={navigateTo}
            onPlayTrack={handlePlayTrack}
            onAddToQueue={handleAddToQueue}
            onShufflePlay={handleShufflePlay}
            playingTrackId={playingTrackId}
            onGiveBoca={canWrite ? handleGiveBoca : undefined}
            onUpdateBocaReason={canWrite ? handleUpdateBocaReason : undefined}
            viewMode={bocasViewMode}
            onViewModeChange={setBocasViewMode}
            searchTerm={bocasSearch}
            onSearchTermChange={setBocasSearch}
            sortBy={bocasSortBy}
            onSortByChange={setBocasSortBy}
            dateFormat={dateFormat}
            gridSize={submissionsGridSize}
            onGridSizeChange={setSubmissionsGridSize}
            collaborations={collaborations}
          />
        );
      case 'favorites':
        return (
          <FavoritesPage
            submissions={submissions.filter(s => isSubmissionVisible(s, userProfile?.email || '', collaborations) && favoritedSubmissionIds.includes(s.id))}
            assignments={assignments.filter(a => !a.deletedAt)}
            onViewDetail={(id) => navigateTo('song-detail', id)}
            onPlayTrack={handlePlayTrack}
            onAddToQueue={handleAddToQueue}
            onShufflePlay={handleShufflePlay}
            playingTrackId={playingTrackId}
            queueingTrackId={queueingTrackId}
            onStartJukebox={handleStartJukebox}
            favoritedSubmissionIds={favoritedSubmissionIds}
            onToggleFavorite={handleToggleFavorite}
            bocas={bocas}
            dateFormat={dateFormat}
            gridSize={submissionsGridSize}
            onGridSizeChange={setSubmissionsGridSize}
            collaborations={collaborations}
            playlists={isLoggedIn ? userPlaylistsList : undefined}
            onAddToPlaylist={isLoggedIn ? handleAddToPlaylist : undefined}
            onCreatePlaylist={canWrite ? handleCreatePlaylist : undefined}
          />
        );
      case 'playlists':
        return (
          <PlaylistsPage
            playlists={playlists.filter(p => isPlaylistVisible(p, userProfile?.email || '', submissions))}
            submissions={submissions.filter(s => isSubmissionVisible(s, userProfile?.email || '', collaborations))}
            collaborations={collaborations}
            onViewDetail={(id) => navigateTo('playlist-detail', id)}
            onCreatePlaylist={canWrite ? handleCreatePlaylist : undefined}
            onPlayTrack={handlePlayTrack}
            onAddToQueue={handleAddToQueue}
            onShufflePlay={handleShufflePlay}
            playingTrackId={playingTrackId}
            bocas={bocas}
            userProfile={userProfile}
          />
        );
      case 'playlist-detail': {
        const pl = playlists.find(p => p.id === selectedId || p.id.endsWith(selectedId || ''));
        return pl && !pl.deletedAt ? (
          <PlaylistDetail
            playlist={pl}
            submissions={submissions.filter(s => isSubmissionVisible(s, userProfile?.email || '', collaborations))}
            assignments={assignments.filter(a => !a.deletedAt)}
            collaborations={collaborations}
            onNavigate={navigateTo}
            onUpdate={canWrite && userProfile?.email === pl.creatorEmail ? handleUpdatePlaylist : undefined}
            onDelete={canWrite && userProfile?.email === pl.creatorEmail ? handleDeletePlaylist : undefined}
            onPlayTrack={handlePlayTrack}
            onAddToQueue={handleAddToQueue}
            onShufflePlay={handleShufflePlay}
            playingTrackId={playingTrackId}
            queueingTrackId={queueingTrackId}
            userProfile={userProfile}
            bocas={bocas}
            spreadsheetId={spreadsheetId || undefined}
            campers={campers}
          />
        ) : null;
      }
      case 'semesters':
        return (
          <SemestersPage
            semesters={allSemesters}
            assignments={assignments.filter(a => !a.deletedAt)}
            submissions={submissions.filter(s => isSubmissionVisible(s, userProfile?.email || '', collaborations))}
            prompts={prompts.filter(p => !p.deletedAt)}
            campers={campers}
            onViewDetail={(semester) => navigateTo('semester-detail', semester)}
            viewMode={semestersViewMode}
            onViewModeChange={setSemestersViewMode}
          />
        );
      case 'semester-detail': {
        const semesterName = selectedId;
        const semAssignments = assignments.filter(a => !a.deletedAt && getTerm(a.dueDate) === semesterName);
        const semSubmissions = submissions.filter(s => {
          if (!isSubmissionVisible(s, userProfile?.email || '', collaborations)) return false;
          const date = s.versions?.length ? s.versions[0].timestamp : s.updatedAt;
          return getTerm(date) === semesterName;
        });
        return semesterName ? (
          <SemesterDetail
            semester={semesterName}
            assignments={semAssignments}
            submissions={semSubmissions}
            prompts={prompts.filter(p => !p.deletedAt)}
            bocas={bocas}
            campers={campers}
            onNavigate={navigateTo}
            onPlayTrack={handlePlayTrack}
            onAddToQueue={handleAddToQueue}
            onShufflePlay={handleShufflePlay}
            playingTrackId={playingTrackId}
            queueingTrackId={queueingTrackId}
            onStartJukebox={handleStartJukebox}
            favoritedSubmissionIds={favoritedSubmissionIds}
            onToggleFavorite={handleToggleFavorite}
            dateFormat={dateFormat}
            gridSize={submissionsGridSize}
            onGridSizeChange={setSubmissionsGridSize}
            collaborations={collaborations}
            playlists={isLoggedIn ? userPlaylistsList : undefined}
            onAddToPlaylist={isLoggedIn ? handleAddToPlaylist : undefined}
            onCreatePlaylist={canWrite ? handleCreatePlaylist : undefined}
          />
        ) : null;
      }
      case 'settings':
        return (
          <SettingsPage
            themePreference={themePreference}
            onThemeChange={setThemePreference}
            userProfile={userProfile}
            onProfileUpdate={handleProfileUpdate}
            rememberMe={rememberMe}
            onRememberMeChange={setRememberMe}
            dateFormat={dateFormat}
            onDateFormatChange={setDateFormat}
            submissions={submissions}
            allSemesters={allSemesters}
            spreadsheetId={spreadsheetId || undefined}
            comments={comments}
            bocas={bocas}
            campers={campers}
            onAddCamper={handleAddCamper}
            onCancelInvite={handleCancelInvite}
          />
        );
      case 'changelog':
        return <ChangelogPage />;
      case 'about':
        return (
          <AboutPage
            onNavigate={navigateTo}
            onStartRadio={() => {
              const tracks = submissions
                .filter(s => isSubmissionVisible(s, userProfile?.email || '', collaborations) && getPrimaryVersion(s)?.id)
                .map(s => {
                  const primary = getPrimaryVersion(s)!;
                  return { versionId: primary.id, title: s.title, artist: getDisplayArtist(s, collaborations), camperId: s.camperId, submissionId: s.id, artworkFileId: s.artworkFileId, artworkUrl: s.artworkUrl } as PlayableTrack;
                });
              if (tracks.length > 0) handleStartJukebox(tracks);
            }}
          />
        );
      case 'feedback':
        return (
          <FeedbackPage
            userProfile={userProfile}
            upvotedIssueNumbers={upvotedIssueNumbers}
            upvoteCounts={feedbackUpvoteCounts}
            onUpvote={handleFeedbackUpvote}
            onSubmit={handleSubmitFeedback}
            onLoadUpvoteCounts={handleLoadFeedbackUpvoteCounts}
            onNavigate={navigateTo}
          />
        );
      case 'campers':
        return <CampersPage campers={campers} onNavigate={navigateTo} viewMode={campersViewMode} onViewModeChange={setCampersViewMode} dateFormat={dateFormat} />;
      case 'camper-detail':
        const camper = campers.find((item) => item.id === selectedId || item.email === selectedId);
        return camper ? (
          <CamperDetail
            camper={camper}
            prompts={prompts.filter((prompt) => !prompt.deletedAt && (prompt.createdBy === camper.email || prompt.createdBy === camper.name))}
            allPrompts={prompts.filter((p) => !p.deletedAt)}
            assignments={assignments.filter((a) => !a.deletedAt)}
            submissions={submissions.filter((submission) => isSubmissionVisible(submission, userProfile?.email || '', collaborations) && (submission.camperId === camper.email || submission.camperName === camper.name || collaborations.some(c => c.submissionId === submission.id && (c.camperId === camper.email || c.camperName === camper.name))))}
            onNavigate={navigateTo}
            onPlayTrack={handlePlayTrack}
            onAddToQueue={handleAddToQueue}
            onShufflePlay={handleShufflePlay}
            playingTrackId={playingTrackId}
            queueingTrackId={queueingTrackId}
            onStartJukebox={handleStartJukebox}
            songsView={camperDetailSongsView}
            onSongsViewChange={setCamperDetailSongsView}
            searchTerm={camperDetailSearch}
            onSearchTermChange={setCamperDetailSearch}
            selectedTags={camperDetailSelectedTags}
            onSelectedTagsChange={setCamperDetailSelectedTags}
            favoritedSubmissionIds={favoritedSubmissionIds}
            onToggleFavorite={handleToggleFavorite}
            bocas={bocas}
            dateFormat={dateFormat}
            gridSize={submissionsGridSize}
            onGridSizeChange={setSubmissionsGridSize}
            collaborations={collaborations}
            isAdmin={userProfile?.id === '107401200819936745460'}
            allSemesters={allSemesters}
            onUpdateCamperIntake={async (email, semester) => {
              if (!spreadsheetId) return;
              await googleService.updateUserProfileDetails(spreadsheetId, { email, intakeSemester: semester });
              setCampers(prev => prev.map(c => c.email === email ? { ...c, intakeSemester: semester } : c));
            }}
            playlists={isLoggedIn ? userPlaylistsList : undefined}
            onAddToPlaylist={isLoggedIn ? handleAddToPlaylist : undefined}
            onCreatePlaylist={canWrite ? handleCreatePlaylist : undefined}
            isOwnProfile={camper.email === userProfile?.email}
            onUpdateProfile={camper.email === userProfile?.email ? updateMyProfile : undefined}
          />
        ) : null;
      default:
        return (
          <Dashboard
            prompts={prompts.filter((p) => !p.deletedAt)}
            assignments={assignments.filter((a) => !a.deletedAt)}
            submissions={submissions.filter(s => isSubmissionVisible(s, userProfile?.email || '', collaborations))}
            events={events.filter((e) => !e.deletedAt)}
            campersCount={campers.length}
            isSyncing={isSyncing}
            onNavigate={navigateTo}
            onPlayTrack={handlePlayTrack}
            playingTrackId={playingTrackId}
            bocas={bocas}
            statusUpdates={statusUpdates}
            comments={comments}
            dateFormat={dateFormat}
            collaborations={collaborations}
          />
        );
    }
  };

  // Readable signed out (Google's consent screen links here), outside the app chrome
  if (activeView === 'privacy' || activeView === 'terms') {
    return <LegalPage page={activeView} onBack={() => navigateTo(isLoggedIn ? 'dashboard' : PUBLIC_DEFAULT_VIEW)} />;
  }

  if (notInvitedEmail !== null) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-center">
        <div className="bg-white p-12 rounded-[3rem] border border-slate-200 shadow-2xl shadow-slate-200/40 max-w-xl w-full">
          <i className="fa-solid fa-envelope-open-text text-6xl text-indigo-600 mb-8"></i>
          <h2 className="text-3xl font-black text-slate-900 mb-4 tracking-tight">Camp is invite-only</h2>
          <p className="text-slate-500 text-base mb-10 leading-relaxed">
            {notInvitedEmail ? <><strong className="text-slate-700">{notInvitedEmail}</strong> isn't</> : "This Google account isn't"} on the
            camper list yet. Ask a camp organizer to invite you, then sign in again with the same account.
          </p>
          <div className="flex flex-col gap-3">
            <button
              onClick={() => { setNotInvitedEmail(null); googleService.signIn(); }}
              className="w-full bg-slate-900 text-white px-8 py-4 rounded-2xl font-bold hover:bg-black transition-colors flex items-center justify-center gap-3"
            >
              <i className="fa-brands fa-google"></i>
              Use a different Google account
            </button>
            {hasPublicData && (
              <button
                onClick={() => setNotInvitedEmail(null)}
                className="w-full bg-slate-100 text-slate-700 px-8 py-4 rounded-2xl font-bold hover:bg-slate-200 transition-colors"
              >
                Browse songs instead
              </button>
            )}
          </div>
          <p className="mt-8 text-xs text-slate-400 flex justify-center gap-4">
            <a href="/privacy" className="hover:text-slate-600">Privacy</a>
            <a href="/terms" className="hover:text-slate-600">Terms</a>
          </p>
        </div>
      </div>
    );
  }

  if (!isLoggedIn && !hasPublicData) {
    if (isLoadingPublicData) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center">
          <i className="fa-solid fa-campground text-6xl text-indigo-600 animate-pulse"></i>
        </div>
      );
    }
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-center animate-in fade-in duration-1000">
        <div className="bg-white p-12 rounded-[3rem] border border-slate-200 shadow-2xl shadow-slate-200/40 max-w-2xl w-full">
          <div className="mb-10 mx-auto text-center">
            <i className="fa-solid fa-campground text-[6rem] text-indigo-600 rotate-2 hover:rotate-0 transition-transform duration-500"></i>
          </div>
          <h2 className="text-5xl font-black text-slate-900 mb-6 tracking-tight">Camp</h2>
          <p className="text-slate-500 text-lg mb-12 leading-relaxed font-medium italic">
            "{heroQuote}"
          </p>

          <button
            onClick={googleService.signIn}
            className="group relative w-full bg-slate-900 text-white px-10 py-6 rounded-[1.5rem] font-bold text-xl hover:bg-black transition-all flex items-center justify-center gap-5 overflow-hidden active:scale-[0.98]"
          >
            <div className="absolute inset-0 bg-gradient-to-r from-indigo-500 to-purple-500 opacity-0 group-hover:opacity-10 transition-opacity"></div>
            <i className="fa-brands fa-google text-2xl"></i>
            Connect with Google
          </button>
          <p className="mt-8 text-xs text-slate-400 flex justify-center gap-4">
            <a href="/privacy" className="hover:text-slate-600">Privacy</a>
            <a href="/terms" className="hover:text-slate-600">Terms</a>
          </p>
        </div>
      </div>
    );
  }

  return (
    <Layout
      onToggleFeedback={() => setFeedbackOpen(o => !o)}
      onOpenSearch={() => setSearchOpen(true)}
      onOpenHelp={() => setHelpOpen(true)}
      onOpenStatus={canSetStatus ? () => setStatusOpen(true) : undefined}
      currentStatus={myStatus}
      feedbackOpen={feedbackOpen}
      feedbackPanel={isLoggedIn && !isPublicMode ? (
        <FeedbackPanel
        open={feedbackOpen}
        onClose={() => setFeedbackOpen(false)}
        view={activeView}
        selectedId={selectedId}
        userName={userProfile?.name}
        upvotedIssueNumbers={upvotedIssueNumbers}
        upvoteCounts={feedbackUpvoteCounts}
        onUpvote={handleFeedbackUpvote}
        onSubmit={handleSubmitFeedback}
        onLoadUpvoteCounts={handleLoadFeedbackUpvoteCounts}
        onOpenFullPage={() => { setFeedbackOpen(false); navigateTo('feedback'); }}
      />
      ) : undefined}
      activeView={activeView}
      onViewChange={(v) => navigateTo(v)}
      isSyncing={isSyncing}
      isLoggedIn={isLoggedIn}
      isPublicMode={isPublicMode}
      onSignIn={isPublicMode ? googleService.signIn : undefined}
      hasInitialData={isLoggedIn ? isInitialSyncDone : hasPublicData}
      userProfile={userProfile}
      player={player}
      isPlayerLoading={isPlayerLoading}
      queue={queue}
      onPlayNext={handlePlayNext}
      onPlayPrevious={handlePlayPrevious}
      playHistory={playHistory}
      onRemoveFromQueue={handleRemoveFromQueue}
      onReorderQueue={handleReorderQueue}
      onClearQueue={handleClearQueue}
      onNavigateToSong={(id) => navigateTo('song-detail', id)}
      onNavigateToCamper={(id) => navigateTo('camper-detail', id)}
      onNavigateToAssignment={(id) => navigateTo('assignment-detail', id)}
      isJukeboxMode={isJukeboxMode}
      onStopJukebox={handleStopJukebox}
      onStartJukebox={startRadio}
      currentTrackLyricsDocUrl={player?.submissionId ? submissions.find(s => s.id === player.submissionId)?.lyricsDocUrl : undefined}
      currentTrackBocaCount={player ? bocas.filter(b => b.submissionId === player.submissionId).length : 0}
      isCurrentTrackFavorited={player?.submissionId ? favoritedSubmissionIds.includes(player.submissionId) : false}
      onToggleFavorite={handleToggleFavorite}
      playlists={userPlaylistsList}
      onAddToPlaylist={handleAddToPlaylist}
      onCreatePlaylist={canWrite ? handleCreatePlaylist : undefined}
      onLogout={() => {
        window.localStorage.removeItem('camp-auth');
        if (!rememberMe) {
          window.localStorage.removeItem('camp-last-email');
        }
        googleService.logout();
      }}
      themePreference={themePreference}
      onThemeChange={setThemePreference}
      notifications={visibleNotifications}
      unreadNotificationCount={unreadNotificationCount}
      onMarkNotificationRead={handleMarkNotificationRead}
      onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
      onNotificationNavigate={(view: ViewState, id: string) => navigateTo(view, id)}
    >
      {renderView()}
      <SearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} docs={searchDocs} progress={docText.progress} onOpenHit={openSearchHit} />
      <ShortcutsSheet open={helpOpen} onClose={() => setHelpOpen(false)} />
      <StatusDialog open={statusOpen} onClose={() => setStatusOpen(false)} current={myStatus} recent={myRecentStatuses} onSave={s => updateMyProfile({ status: s })} />
      {goPending && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[80] px-3 py-1.5 rounded-full bg-slate-800 text-white text-xs shadow-lg pointer-events-none">
          Go to… <span className="opacity-70">H home · S songs · A assignments · P prompts · C campers · E events</span>
        </div>
      )}
    </Layout>
  );
};

export default App;
