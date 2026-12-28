
import React, { useState, useCallback, useRef, useEffect } from 'react';
import IconTile from '../components/IconTile';
import { Submission, Assignment, Prompt, ViewState, Boca, CamperProfile, Collaboration, CollaboratorRole, DocTextSegment, SongVersion, Playlist, Comment as SongComment } from '../types';
import { shrinkImageForUpload, DateFormat, formatDate, getDisplayArtist, getArtistSegments, ArtistSegment, getPrimaryVersion, parsePlaylistEntry, isLateSubmission } from '../utils';
import { useNowPlaying } from '../components/NowPlayingContext';
import { buildPath } from '../router';
import * as googleService from '../services/googleService';
import ArtworkImage, { primeArtworkCache } from '../components/ArtworkImage';
import { toast } from '../components/Toast';
import CommentsSection from '../components/CommentsSection';
import LyricsWithComments from '../components/LyricsWithComments';
import MarkdownEditor from '../components/MarkdownEditor';
import MarkdownPreview from '../components/MarkdownPreview';
import ConfirmModal from '../components/ConfirmModal';
import PlaylistPickerButton from '../components/PlaylistPickerButton';
import CollapsibleSection from '../components/CollapsibleSection';

interface SongDetailProps {
  submission: Submission;
  assignment?: Assignment;
  prompt?: Prompt;
  onNavigate: (view: ViewState, id?: string) => void;
  onUpdate?: (submission: Submission) => void;
  onPlayTrack: (track: { versionId: string; title: string; artist: string; submissionId?: string; artworkFileId?: string; artworkUrl?: string }) => Promise<void>;
  onAddToQueue?: (track: { versionId: string; title: string; artist: string; submissionId?: string; artworkFileId?: string; artworkUrl?: string }) => Promise<void>;
  playingTrackId?: string | null;
  queueingTrackId?: string | null;
  currentUser?: { name: string; email: string };
  spreadsheetId?: string;
  bocas?: Boca[];
  currentUserEmail?: string;
  onGiveBoca?: (submissionId: string, reason?: string) => Promise<void>;
  onUpdateBocaReason?: (bocaId: string, reason: string) => Promise<void>;
  campers?: CamperProfile[];
  dateFormat: DateFormat;
  isFavorited?: boolean;
  onToggleFavorite?: (submissionId: string) => void;
  togglingFavorite?: boolean;
  collaborations?: Collaboration[];
  onAddCollaborator?: (submissionId: string, camperId: string, camperName: string, role: string) => Promise<void>;
  onRemoveCollaborator?: (collaboratorId: string) => Promise<void>;
  playlists?: { id: string; title: string }[];
  onAddToPlaylist?: (submissionId: string, playlistId: string, versionId?: string) => void;
  onCreatePlaylist?: (title: string) => void;
  allPlaylists?: Playlist[];
}

const ROLE_OPTIONS: { value: CollaboratorRole; label: string }[] = [
  { value: 'collaborator', label: 'Collaborator' },
  { value: 'featured', label: 'Featured' },
  { value: 'producer', label: 'Producer' },
];

const CollaboratorEditor: React.FC<{
  submissionId: string;
  collaborations: Collaboration[];
  campers: CamperProfile[];
  primaryCamperId: string;
  onAdd: (submissionId: string, camperId: string, camperName: string, role: string) => Promise<void>;
  onRemove: (collaboratorId: string) => Promise<void>;
}> = ({ submissionId, collaborations, campers, primaryCamperId, onAdd, onRemove }) => {
  const [selectedCamperId, setSelectedCamperId] = useState('');
  const [selectedRole, setSelectedRole] = useState<CollaboratorRole>('collaborator');
  const [isAdding, setIsAdding] = useState(false);

  const existingIds = new Set([primaryCamperId, ...collaborations.map(c => c.camperId)]);
  const availableCampers = campers.filter(c => !existingIds.has(c.email) && !existingIds.has(c.id));

  const handleAdd = async () => {
    const camper = campers.find(c => c.email === selectedCamperId || c.id === selectedCamperId);
    if (!camper) return;
    setIsAdding(true);
    try {
      await onAdd(submissionId, camper.email || camper.id, camper.name, selectedRole);
      setSelectedCamperId('');
      setSelectedRole('collaborator');
    } finally {
      setIsAdding(false);
    }
  };

  return (
    <div>
      <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Collaborators</label>
      {collaborations.length > 0 && (
        <div className="space-y-2 mb-3">
          {collaborations.map(c => (
            <div key={c.id} className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-slate-700">{c.camperName}</span>
                <span className="text-[10px] bg-indigo-50 text-indigo-600 px-2 py-0.5 rounded-full font-bold uppercase">
                  {c.role || 'collaborator'}
                </span>
              </div>
              <button title="Remove collaborator"
                type="button"
                onClick={() => onRemove(c.id)}
                className="text-slate-400 hover:text-red-500 transition-colors"
              >
                <i className="fa-solid fa-xmark text-sm"></i>
              </button>
            </div>
          ))}
        </div>
      )}
      {availableCampers.length > 0 && (
        <div className="flex items-end gap-2">
          <div className="flex-1 min-w-0">
            <select
              value={selectedCamperId}
              onChange={(e) => setSelectedCamperId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-indigo-500"
            >
              <option value="">Select camper...</option>
              {availableCampers.map(c => (
                <option key={c.id} value={c.email || c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <select
            value={selectedRole}
            onChange={(e) => setSelectedRole(e.target.value as CollaboratorRole)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-indigo-500"
          >
            {ROLE_OPTIONS.map(r => (
              <option key={r.value} value={r.value}>{r.label}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleAdd}
            disabled={!selectedCamperId || isAdding}
            className="px-4 py-2 bg-indigo-600 text-white rounded-xl text-sm font-bold hover:bg-indigo-700 transition-colors disabled:opacity-50 flex-shrink-0"
          >
            {isAdding ? <i className="fa-solid fa-spinner fa-spin"></i> : 'Add'}
          </button>
        </div>
      )}
      {availableCampers.length === 0 && collaborations.length === 0 && (
        <p className="text-xs text-slate-400 italic">No other campers available to add.</p>
      )}
    </div>
  );
};

const SongDetail: React.FC<SongDetailProps> = ({ submission, assignment, prompt, onNavigate, onUpdate, onPlayTrack, onAddToQueue, playingTrackId, queueingTrackId, currentUser, spreadsheetId, bocas = [], currentUserEmail = '', onGiveBoca, onUpdateBocaReason, campers = [], dateFormat, isFavorited = false, onToggleFavorite, togglingFavorite = false, collaborations = [], onAddCollaborator, onRemoveCollaborator, playlists, onAddToPlaylist, onCreatePlaylist, allPlaylists = [] }) => {
  const np = useNowPlaying();
  const [editingField, setEditingField] = useState<'title' | 'details' | null>(null);
  const [editValue, setEditValue] = useState('');
  const [aboutDocContent, setAboutDocContent] = useState<DocTextSegment[] | null>(null);
  const [aboutDocLoading, setAboutDocLoading] = useState(false);
  const [isCreatingAboutDoc, setIsCreatingAboutDoc] = useState(false);
  const [isRefreshingAbout, setIsRefreshingAbout] = useState(false);
  const [isUploadingArtwork, setIsUploadingArtwork] = useState(false);
  const [artworkPreview, setArtworkPreview] = useState<string | null>(null);
  const [artworkProgress, setArtworkProgress] = useState<number | null>(null);
  // Every comment on this song: marks lyrics and drives the as-it-plays comments
  const [songComments, setSongComments] = useState<SongComment[]>([]);
  const artworkInputRef = React.useRef<HTMLInputElement>(null);
  const [isGivingBoca, setIsGivingBoca] = useState(false);
  const [showBocaModal, setShowBocaModal] = useState(false);
  const [bocaReason, setBocaReason] = useState('');
  const [editingBocaId, setEditingBocaId] = useState<string | null>(null);
  const [docLyrics, setDocLyrics] = useState<DocTextSegment[] | null>(null);
  const [docLoading, setDocLoading] = useState(false);
  const [isCreatingDoc, setIsCreatingDoc] = useState(false);
  const [statusDropdownOpen, setStatusDropdownOpen] = useState(false);
  const statusDropdownRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!statusDropdownOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (statusDropdownRef.current && !statusDropdownRef.current.contains(e.target as Node)) {
        setStatusDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [statusDropdownOpen]);
  const [isRefreshingLyrics, setIsRefreshingLyrics] = useState(false);
  const [isUploadingVersion, setIsUploadingVersion] = useState(false);
  const [newVersionFile, setNewVersionFile] = useState<File | null>(null);
  const [newVersionNotes, setNewVersionNotes] = useState('');
  const [showUploadForm, setShowUploadForm] = useState(false);
  const [editingNotesId, setEditingNotesId] = useState<string | null>(null);
  const [editingNotesText, setEditingNotesText] = useState('');
  const [showCopied, setShowCopied] = useState(false);
  const [confirmDeleteVersion, setConfirmDeleteVersion] = useState<string | null>(null);
  const [confirmDeleteSong, setConfirmDeleteSong] = useState(false);
  const [panelTab, setPanelTab] = useState<'lyrics' | 'about' | 'versions' | 'comments'>(() => {
    try {
      const saved = localStorage.getItem('camp-song-tab');
      if (saved === 'lyrics' || saved === 'about' || saved === 'versions' || saved === 'comments') return saved;
    } catch {}
    return 'lyrics';
  });
  useEffect(() => { try { localStorage.setItem('camp-song-tab', panelTab); } catch {} }, [panelTab]);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => { if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false); };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [menuOpen]);

  const handleShare = useCallback(() => {
    const path = buildPath('song-detail', submission.id, submission.title);
    const url = `${window.location.origin}${path}`;
    navigator.clipboard.writeText(url).then(() => {
      setShowCopied(true);
      setTimeout(() => setShowCopied(false), 2000);
    });
  }, [submission.id, submission.title]);

  const bocaCount = bocas.filter(b => b.submissionId === submission.id).length;
  const isOwnSong = currentUserEmail === submission.camperId;
  const isCollaborator = collaborations.some(c => c.submissionId === submission.id && c.camperId === currentUserEmail);
  const canManageVersions = isOwnSong || isCollaborator;
  const primaryVersion = getPrimaryVersion(submission);
  const userBoca = bocas.find(b => b.submissionId === submission.id && b.fromEmail === currentUserEmail);
  const alreadyBocad = !!userBoca;
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const monthlyUsed = bocas.filter(b => b.fromEmail === currentUserEmail && new Date(b.awardedAt) >= monthStart && new Date(b.awardedAt) < monthEnd).length;
  const poolExhausted = monthlyUsed >= 3;

  // Lyrics docs made before they were shared on creation are private to their author. When the author opens
  // their song, share the doc (once per browser) so everyone else can read it too.
  React.useEffect(() => {
    if (!isOwnSong || !submission.lyricsDocUrl) return;
    const docId = googleService.extractDocIdFromUrl(submission.lyricsDocUrl);
    if (!docId) return;
    const key = 'camp-shared-docs';
    let done: string[] = [];
    try { done = JSON.parse(localStorage.getItem(key) || '[]'); } catch { /* start fresh */ }
    if (done.includes(docId)) return;
    googleService.shareFilePublicly(docId)
      .then(() => { try { localStorage.setItem(key, JSON.stringify([...done, docId].slice(-200))); } catch { /* ignore */ } })
      .catch((error) => console.warn('Could not share the lyrics doc', error));
  }, [isOwnSong, submission.lyricsDocUrl]);

  React.useEffect(() => {
    if (!submission.lyricsDocUrl) return;
    const docId = googleService.extractDocIdFromUrl(submission.lyricsDocUrl);
    if (!docId) {
      console.warn('Could not extract doc ID from lyricsDocUrl:', submission.lyricsDocUrl);
      return;
    }
    setDocLoading(true);
    googleService.fetchDocContent(docId)
      .then(setDocLyrics)
      .catch((err) => { console.error('Failed to fetch lyrics doc:', err, 'URL:', submission.lyricsDocUrl, 'docId:', docId); setDocLyrics(null); })
      .finally(() => setDocLoading(false));
  }, [submission.lyricsDocUrl]);

  React.useEffect(() => {
    if (!submission.aboutDocUrl) { setAboutDocContent(null); return; }
    const docId = googleService.extractDocIdFromUrl(submission.aboutDocUrl);
    if (!docId) return;
    setAboutDocLoading(true);
    googleService.fetchDocContent(docId)
      .then(setAboutDocContent)
      .catch(() => setAboutDocContent(null))
      .finally(() => setAboutDocLoading(false));
  }, [submission.aboutDocUrl]);

  // Is this song what the shared player has loaded, and is it playing? The same state the bar, panel and
  // full-screen player show, so these buttons can never disagree with them.
  const songLoaded = !!np.submissionId && np.submissionId === submission.id;
  const songPlaying = songLoaded && np.isPlaying;
  const songBusy = (!!primaryVersion && playingTrackId === primaryVersion.id) || (songLoaded && np.isLoading);

  const loadAudio = async (versionId: string) => {
    try {
      await onPlayTrack({
        versionId,
        title: submission.title,
        artist: getDisplayArtist(submission, collaborations),
        camperId: submission.camperId,
        submissionId: submission.id,
        artworkFileId: submission.artworkFileId,
        artworkUrl: submission.artworkUrl
      });
    } catch (error) {
      console.error('Failed to load audio', error);
    }
  };

  /** Play the song, or pause / resume it when it is already the loaded one */
  const toggleSong = () => {
    if (songLoaded && np.versionId) np.toggle();
    else if (primaryVersion) loadAudio(primaryVersion.id);
  };

  // Play the song from the moment a comment was written
  const seekToComment = (c: SongComment) => {
    if (c.songTime === undefined) return;
    const wanted = c.versionId && (submission.versions || []).some(v => v.id === c.versionId) ? c.versionId : primaryVersion?.id;
    if (!wanted) return;
    if (!songLoaded || np.versionId !== wanted) loadAudio(wanted);
    np.seekTo(c.songTime);
  };
  // For pinning a new comment to where the song is right now (only when this song is the one loaded)
  const getTimeAnchor = () => (songLoaded && np.versionId ? { songTime: np.getTime(), versionId: np.versionId } : null);

  React.useEffect(() => {
    setSongComments([]);
    if (!spreadsheetId || !currentUser) return;
    let cancelled = false;
    const load = () => {
      if (document.hidden) return;
      googleService.fetchComments(spreadsheetId, 'song', submission.id)
        .then(list => { if (!cancelled) setSongComments(list); })
        .catch(err => console.error('Failed to load song comments', err));
    };
    load();
    const timer = window.setInterval(load, 15000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [spreadsheetId, submission.id, !!currentUser]);

  const handleCreateLyricsDoc = async () => {
    setIsCreatingDoc(true);
    try {
      const userLabel = submission.camperName || 'Anonymous';
      const created = await googleService.createLyricsDoc(submission.title, userLabel, submission.lyrics, assignment?.driveFolderId);
      const updated: Submission = { ...submission, lyricsDocUrl: created.webViewLink, lyrics: '' };
      onUpdate?.(updated);
      const docId = googleService.extractDocIdFromUrl(created.webViewLink);
      if (docId) {
        googleService.fetchDocContent(docId).then(setDocLyrics).catch(() => {});
      }
    } catch (error) {
      console.error('Failed to create lyrics doc', error);
      alert('Failed to create lyrics doc. Please try again.');
    } finally {
      setIsCreatingDoc(false);
    }
  };

  const handleUploadVersion = async () => {
    if (!newVersionFile) return;
    setIsUploadingVersion(true);
    try {
      // uploadAudioToDriveInFolder already shares the file (non-blocking)
      const uploaded = await googleService.uploadAudioToDriveInFolder(newVersionFile, assignment?.driveFolderId);
      const newVersion: SongVersion = {
        id: uploaded.id,
        timestamp: new Date().toISOString(),
        audioUrl: uploaded.webViewLink,
        fileName: newVersionFile.name,
        notes: newVersionNotes.trim() || 'New version'
      };
      const updatedSubmission: Submission = {
        ...submission,
        versions: [newVersion, ...submission.versions],
        updatedAt: new Date().toISOString()
      };
      onUpdate?.(updatedSubmission);
      setNewVersionFile(null);
      setNewVersionNotes('');
      setShowUploadForm(false);
    } catch (error) {
      console.error('Failed to upload new version', error);
      alert(`Failed to upload new version: ${error instanceof Error ? error.message : 'please try again.'}`);
    } finally {
      setIsUploadingVersion(false);
    }
  };

  const handleSetPrimary = (versionId: string) => {
    onUpdate?.({ ...submission, primaryVersionId: versionId, updatedAt: new Date().toISOString() });
  };

  const handleSaveNotes = (versionId: string) => {
    const updatedVersions = submission.versions.map(v =>
      v.id === versionId ? { ...v, notes: editingNotesText.trim() } : v
    );
    onUpdate?.({ ...submission, versions: updatedVersions, updatedAt: new Date().toISOString() });
    setEditingNotesId(null);
    setEditingNotesText('');
  };

  const handleInlineSave = (field: 'title' | 'details', value: string) => {
    const trimmed = value.trim();
    if (field === 'title' && !trimmed) return;
    onUpdate?.({
      ...submission,
      [field]: trimmed,
      updatedAt: new Date().toISOString()
    });
    setEditingField(null);
  };

  const handleInlineArtworkUpload = async (file: File) => {
    if (file.size > 5 * 1024 * 1024) {
      toast('Artwork must be 5MB or smaller.', 'error');
      return;
    }
    setIsUploadingArtwork(true);
    setArtworkProgress(null);
    // Show the picked image right away, under a spinner, while it uploads
    const preview = URL.createObjectURL(file);
    setArtworkPreview(preview);
    try {
      const small = await shrinkImageForUpload(file);
      const uploaded = await googleService.uploadArtworkToDriveInFolder(small, assignment?.driveFolderId, setArtworkProgress);
      primeArtworkCache(uploaded.id, small);
      onUpdate?.({
        ...submission,
        artworkFileId: uploaded.id,
        artworkUrl: uploaded.webViewLink,
        updatedAt: new Date().toISOString()
      });
      toast('Artwork updated');
    } catch (error) {
      console.error('Failed to upload artwork', error);
      const msg = error instanceof Error ? error.message : '';
      toast(/^(Session expired|The upload timed out|Network error)/.test(msg) ? msg : 'Couldn\'t upload the artwork. Please try again.', 'error');
    } finally {
      setIsUploadingArtwork(false);
      setArtworkProgress(null);
      setArtworkPreview(null);
      URL.revokeObjectURL(preview);
    }
  };

  const handleCreateAboutDoc = async () => {
    setIsCreatingAboutDoc(true);
    try {
      const userLabel = submission.camperName || 'Anonymous';
      const created = await googleService.createAboutDoc(submission.title, userLabel, assignment?.driveFolderId);
      const updated: Submission = { ...submission, aboutDocUrl: created.webViewLink, updatedAt: new Date().toISOString() };
      onUpdate?.(updated);
      // Fetch content immediately (mirrors lyrics pattern)
      const docId = googleService.extractDocIdFromUrl(created.webViewLink);
      if (docId) {
        googleService.fetchDocContent(docId).then(setAboutDocContent).catch(() => {});
      }
      window.open(created.webViewLink, '_blank');
    } catch (error) {
      console.error('Failed to create about doc', error);
      alert('Failed to create About doc. Please try again.');
    } finally {
      setIsCreatingAboutDoc(false);
    }
  };

  const handleDeleteVersion = (versionId: string) => {
    if (submission.versions.length <= 1) return;
    setConfirmDeleteVersion(versionId);
  };

  const executeDeleteVersion = () => {
    if (!confirmDeleteVersion) return;
    const updatedVersions = submission.versions.filter(v => v.id !== confirmDeleteVersion);
    const newPrimaryId = submission.primaryVersionId === confirmDeleteVersion ? '' : (submission.primaryVersionId || '');
    onUpdate?.({ ...submission, versions: updatedVersions, primaryVersionId: newPrimaryId, updatedAt: new Date().toISOString() });
    setConfirmDeleteVersion(null);
  };

  return (
    <>
      <div className="space-y-6 animate-in fade-in duration-300 md:pl-6 lg:pl-10">
      {/* Header bar */}
      <div className="flex items-center justify-between max-w-4xl w-full">
        <div className="flex items-center gap-3 min-w-0">
          <button title="Back to songs"
            onClick={() => onNavigate('submissions')}
            className="w-9 h-9 rounded-full border border-slate-200 flex items-center justify-center text-slate-500 hover:bg-slate-100 transition-colors flex-shrink-0"
          >
            <i className="fa-solid fa-arrow-left"></i>
          </button>
          <nav className="flex items-center gap-1.5 text-sm text-slate-400 min-w-0" aria-label="Breadcrumb">
            <button onClick={() => onNavigate('submissions')} className="hover:text-slate-700 transition-colors">Songs</button>
            {assignment && (
              <>
                <i className="fa-solid fa-chevron-right text-[9px]"></i>
                <button onClick={() => onNavigate('assignment-detail', assignment.id)} className="hover:text-slate-700 transition-colors truncate">{assignment.title}</button>
              </>
            )}
          </nav>
        </div>
        <div className="flex items-center gap-2">
          {(() => {
            const st = submission.status || 'shared';
            const statusConfig = {
              private: { icon: 'fa-lock', label: 'Private', bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200', hover: 'hover:bg-amber-100', readonlyText: 'text-amber-600' },
              shared: { icon: 'fa-campground', label: 'Shared', bg: 'bg-indigo-50', text: 'text-indigo-700', border: 'border-indigo-200', hover: 'hover:bg-indigo-100', readonlyText: 'text-indigo-600' },
              public: { icon: 'fa-globe', label: 'Public', bg: 'bg-green-50', text: 'text-green-700', border: 'border-green-200', hover: 'hover:bg-green-100', readonlyText: 'text-green-600' },
            };
            const cfg = statusConfig[st];
            return canManageVersions ? (
              <div className="relative" ref={statusDropdownRef}>
                <button
                  onClick={() => setStatusDropdownOpen(prev => !prev)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-[10px] font-bold uppercase tracking-widest border transition-colors ${cfg.bg} ${cfg.text} ${cfg.border} ${cfg.hover}`}
                >
                  <i className={`fa-solid ${cfg.icon}`}></i>
                  {cfg.label}
                  <i className={`fa-solid fa-chevron-down text-[8px] opacity-40 transition-transform ${statusDropdownOpen ? 'rotate-180' : ''}`}></i>
                </button>
                {statusDropdownOpen && (
                  <div className="absolute right-0 top-full mt-2 bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden z-50 w-56 animate-in fade-in zoom-in-95 duration-150">
                    {([
                      { value: 'private' as const, icon: 'fa-lock', label: 'Private', desc: 'Only you & collaborators' },
                      { value: 'shared' as const, icon: 'fa-campground', label: 'Shared', desc: 'All campers can see' },
                      { value: 'public' as const, icon: 'fa-globe', label: 'Public', desc: 'Anyone with the link' },
                    ]).map(opt => (
                      <button
                        key={opt.value}
                        onClick={() => {
                          if (opt.value === st) { setStatusDropdownOpen(false); return; }
                          if (opt.value === 'public') {
                            if (!window.confirm('Make public? Anyone with the link can view this song.')) return;
                          }
                          onUpdate?.({ ...submission, status: opt.value, updatedAt: new Date().toISOString() });
                          setStatusDropdownOpen(false);
                        }}
                        className={`w-full flex items-center gap-3 px-4 py-3 text-left transition-colors ${
                          opt.value === st ? 'bg-slate-50' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className={`w-8 h-8 rounded-lg ${statusConfig[opt.value].bg} ${statusConfig[opt.value].text} flex items-center justify-center flex-shrink-0`}>
                          <i className={`fa-solid ${opt.icon} text-xs`}></i>
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className={`text-sm font-semibold ${opt.value === st ? 'text-slate-900' : 'text-slate-700'}`}>{opt.label}</p>
                          <p className="text-[10px] text-slate-400">{opt.desc}</p>
                        </div>
                        {opt.value === st && <i className="fa-solid fa-check text-indigo-500 text-xs"></i>}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : currentUserEmail ? (
              <span className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-[10px] font-bold uppercase tracking-widest border ${cfg.bg} ${cfg.readonlyText} ${cfg.border}`}>
                <i className={`fa-solid ${cfg.icon}`}></i>
                {cfg.label}
              </span>
            ) : null;
          })()}
          {alreadyBocad && (
            <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-[10px] font-bold uppercase tracking-widest border bg-amber-50 text-amber-600 border-amber-200">
              <i className="fa-solid fa-star text-[9px]"></i>
              BOCA'd
              {onUpdateBocaReason && userBoca && (
                <button
                  onClick={() => {
                    setEditingBocaId(userBoca.id);
                    setBocaReason(userBoca.reason || '');
                    setShowBocaModal(true);
                  }}
                  className="ml-0.5 text-amber-400 hover:text-amber-600 transition-colors"
                  title="Edit reason"
                >
                  <i className="fa-solid fa-pen text-[8px]"></i>
                </button>
              )}
            </span>
          )}
          {canManageVersions && (
            <div className="relative" ref={menuRef}>
              <button
                onClick={() => setMenuOpen(o => !o)}
                className="w-9 h-9 rounded-full border border-slate-200 flex items-center justify-center text-slate-500 hover:bg-slate-100 transition-colors"
                title="More actions"
                aria-label="More actions"
                aria-expanded={menuOpen}
              >
                <i className="fa-solid fa-ellipsis"></i>
              </button>
              {menuOpen && (
                <div className="absolute right-0 top-full mt-2 w-56 bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden z-50 py-1 animate-in fade-in zoom-in-95 duration-150">
                  <button
                    onClick={() => { setMenuOpen(false); artworkInputRef.current?.click(); }}
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 text-left"
                  >
                    <i className="fa-solid fa-camera w-4 text-slate-400"></i>
                    {isUploadingArtwork ? 'Uploading artwork…' : 'Change artwork'}
                  </button>
                  <button
                    onClick={() => { setMenuOpen(false); setEditingField('title'); setEditValue(submission.title); }}
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 text-left"
                  >
                    <i className="fa-solid fa-pencil w-4 text-slate-400"></i>
                    Rename
                  </button>
                  <button
                    onClick={() => { setMenuOpen(false); setPanelTab('versions'); setShowUploadForm(true); }}
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 text-left"
                  >
                    <i className="fa-solid fa-cloud-arrow-up w-4 text-slate-400"></i>
                    Upload a new version
                  </button>
                  <div className="my-1 border-t border-slate-100"></div>
                  <button
                    onClick={() => { setMenuOpen(false); setConfirmDeleteSong(true); }}
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-rose-600 hover:bg-rose-50 text-left"
                  >
                    <i className="fa-solid fa-trash w-4"></i>
                    Delete song
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="@container max-w-4xl w-full">
      <div className="space-y-6">
      <div className="@container min-w-0">
      {/* Hero: the cover, large, over a soft wash of its own colors */}
      <div className="relative rounded-3xl border border-slate-200 bg-white overflow-hidden">
      <div className="absolute inset-0 pointer-events-none" aria-hidden="true" style={{ background: 'radial-gradient(circle at 12% 0%, color-mix(in srgb, var(--pop) 38%, transparent), transparent 55%), radial-gradient(circle at 95% 100%, color-mix(in srgb, var(--accent) 14%, transparent), transparent 50%)' }}></div>
      <div className="relative flex flex-col @xl:flex-row gap-6 @xl:gap-8 items-center @xl:items-start p-5 @xl:p-7">
        {/* Artwork */}
        <div className="camp-polaroid relative w-full max-w-[280px] @xl:w-[250px] @xl:max-w-none flex-shrink-0">
          <div className="relative aspect-square overflow-hidden bg-indigo-100 text-indigo-600 flex items-center justify-center group">
            <ArtworkImage thumb={800}
              fileId={submission.artworkFileId}
              fallbackUrl={submission.artworkUrl}
              alt={`${submission.title} artwork`}
              className="w-full h-full object-contain bg-indigo-100"
              fallback={<i className="fa-solid fa-compact-disc text-4xl"></i>}
            />
            {artworkPreview && (
              <div className="absolute inset-0 z-20">
                <img src={artworkPreview} alt="" className="w-full h-full object-contain bg-indigo-100" />
                <div className="absolute inset-0 bg-black/35 flex flex-col items-center justify-center gap-2 text-white">
                  <i className="fa-solid fa-spinner fa-spin text-2xl"></i>
                  <span className="text-xs font-bold">{artworkProgress == null ? 'Preparing…' : artworkProgress >= 1 ? 'Saving…' : `Uploading… ${Math.round(artworkProgress * 100)}%`}</span>
                </div>
              </div>
            )}
            {bocaCount > 0 && (
              <div className="camp-sticker absolute top-3 right-3 px-2.5 py-1 font-bold text-xs flex items-center gap-1.5 z-10">
                <i className="fa-solid fa-star"></i>
                {bocaCount} {bocaCount === 1 ? 'BOCA' : 'BOCAs'}
              </div>
            )}
            {primaryVersion && (
              <button
                onClick={toggleSong}
                disabled={songBusy}
                className={`absolute inset-0 w-full h-full flex items-center justify-center transition-colors ${songBusy || songPlaying ? 'bg-black/20 opacity-100' : 'bg-black/0 hover:bg-black/20 opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100'}`}
                aria-label={songPlaying ? 'Pause song' : 'Play song'}
                aria-pressed={songPlaying}
              >
                <div className="w-14 h-14 rounded-full bg-slate-900/90 text-white flex items-center justify-center shadow-xl hover:scale-105 transition-transform">
                  <i className={`fa-solid ${songBusy ? 'fa-spinner fa-spin text-lg' : songPlaying ? 'fa-pause text-lg' : 'fa-play text-lg ml-0.5'}`}></i>
                </div>
              </button>
            )}
            {canManageVersions && (
              <>
                <input
                  ref={artworkInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.[0]) handleInlineArtworkUpload(e.target.files[0]);
                  }}
                />
              </>
            )}
          </div>
        </div>

        {/* Metadata */}
        <div className="flex-1 min-w-0 w-full space-y-4 overflow-hidden">
          <div>
            <div className="flex items-center gap-3 flex-wrap">
              {editingField === 'title' ? (
                <input
                  type="text"
                  value={editValue}
                  onChange={(e) => setEditValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleInlineSave('title', editValue);
                    if (e.key === 'Escape') setEditingField(null);
                  }}
                  onBlur={() => handleInlineSave('title', editValue)}
                  className="text-3xl @xl:text-4xl font-bold text-slate-800 bg-transparent border-b-2 border-indigo-400 outline-none w-full"
                  autoFocus
                />
              ) : (
                <h2
                  className={`text-3xl @xl:text-4xl leading-tight font-bold text-slate-800 ${canManageVersions ? 'cursor-pointer hover:bg-slate-50 rounded-lg px-1 -mx-1 transition-colors group/title' : ''}`}
                  onClick={() => {
                    if (!canManageVersions) return;
                    setEditingField('title');
                    setEditValue(submission.title);
                  }}
                >
                  {submission.title}
                  {canManageVersions && (
                    <i className="fa-solid fa-pencil text-slate-300 text-sm ml-2 opacity-0 group-hover/title:opacity-100 transition-opacity"></i>
                  )}
                </h2>
              )}
              {submission.isExtraCredit && (
                <span className="bg-amber-100 text-amber-700 px-2.5 py-1 rounded-full text-xs font-bold flex items-center gap-1 flex-shrink-0">
                  <i className="fa-solid fa-star text-[9px]"></i>
                  Extra Credit
                </span>
              )}
              {isLateSubmission(submission, assignment) && (
                <span className="bg-rose-50 text-rose-600 px-2.5 py-1 rounded-full text-xs font-bold flex items-center gap-1 flex-shrink-0" title="Submitted more than a week after the due date">
                  <i className="fa-solid fa-clock text-[9px]"></i>
                  Fashionably Late
                </span>
              )}
              {onToggleFavorite && (
                <button
                  onClick={() => onToggleFavorite(submission.id)}
                  disabled={togglingFavorite}
                  className={`w-10 h-10 rounded-full flex items-center justify-center transition-all flex-shrink-0 disabled:opacity-50 ${
                    isFavorited
                      ? 'bg-red-50 text-red-500 hover:bg-red-100'
                      : 'bg-slate-100 text-slate-300 hover:text-red-400 hover:bg-red-50'
                  }`}
                  title={isFavorited ? 'Remove from favorites' : 'Add to favorites'}
                >
                  <i className={`${isFavorited ? 'fa-solid' : 'fa-regular'} fa-heart text-lg`}></i>
                </button>
              )}
              <button
                onClick={handleShare}
                className={`w-10 h-10 rounded-full flex items-center justify-center transition-all flex-shrink-0 ${
                  showCopied
                    ? 'bg-green-50 text-green-500'
                    : 'bg-slate-100 text-slate-400 hover:text-indigo-500 hover:bg-indigo-50'
                }`}
                title={showCopied ? 'Link copied!' : 'Copy link to share'}
              >
                <i className={`fa-solid ${showCopied ? 'fa-check' : 'fa-share-from-square'} text-base`}></i>
              </button>
            </div>
            <p className="text-base mt-2">
              {(() => {
                const segments = getArtistSegments(submission, collaborations);
                const primaries = segments.filter(s => !s.role || s.role === 'collaborator');
                const featured = segments.filter(s => s.role === 'featured');
                const producers = segments.filter(s => s.role === 'producer');

                const renderName = (seg: ArtistSegment, i: number) => (
                  <button
                    key={`${seg.camperId}-${i}`}
                    onClick={() => onNavigate('camper-detail', seg.camperId)}
                    className="text-indigo-600 font-bold hover:underline"
                  >
                    {seg.name.includes('@') ? seg.name.split('@')[0] : seg.name}
                  </button>
                );

                const joinNames = (items: ArtistSegment[]) =>
                  items.map((seg, i) => (
                    <React.Fragment key={`${seg.camperId}-${i}`}>
                      {i > 0 && <span> & </span>}
                      {renderName(seg, i)}
                    </React.Fragment>
                  ));

                return (
                  <>
                    By {joinNames(primaries)}
                    {featured.length > 0 && <> ft. {joinNames(featured)}</>}
                    {producers.length > 0 && <> (prod. {joinNames(producers)})</>}
                  </>
                );
              })()}
            </p>
          </div>

          {/* Where it came from: one quiet line, not two cards */}
          {(assignment || prompt) && (
            <p className="text-sm text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-1 -mt-1">
              {assignment && (
                <button onClick={() => onNavigate('assignment-detail', assignment.id)} title="Open the assignment" className="inline-flex items-center gap-2 min-w-0 max-w-full hover:text-indigo-600 transition-colors">
                  <IconTile icon="fa-tasks" tone="blue" size="sm" />
                  <span className="truncate font-semibold">{assignment.title}</span>
                </button>
              )}
              {assignment && prompt && <span className="text-slate-300">·</span>}
              {prompt && (
                <button onClick={() => onNavigate('prompt-detail', prompt.id)} title="Open the prompt" className="inline-flex items-center gap-2 min-w-0 max-w-full hover:text-indigo-600 transition-colors">
                  <IconTile icon="fa-lightbulb" tone="amber" size="sm" />
                  <span className="truncate">{prompt.title}</span>
                </button>
              )}
            </p>
          )}

          {/* Play, queue, playlist */}
          {(primaryVersion || (currentUserEmail && onGiveBoca && !alreadyBocad)) && (
            <div className="flex items-center gap-2 flex-wrap">
              {primaryVersion && (<>
              <button
                onClick={toggleSong}
                disabled={songBusy}
                className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white h-11 pl-5 pr-6 rounded-full font-bold text-sm shadow-md hover:shadow-lg active:scale-95 transition disabled:opacity-70"
              >
                <i className={`fa-solid ${songBusy ? 'fa-spinner fa-spin' : songPlaying ? 'fa-pause' : 'fa-play'} text-xs`}></i>
                {songPlaying ? 'Pause' : 'Play'}
              </button>
              {onAddToQueue && (
                <button
                  onClick={() => onAddToQueue({ versionId: primaryVersion.id, title: submission.title, artist: getDisplayArtist(submission, collaborations), submissionId: submission.id, artworkFileId: submission.artworkFileId, artworkUrl: submission.artworkUrl })}
                  disabled={queueingTrackId === primaryVersion.id}
                  title="Add to queue" aria-label="Add to queue" className="inline-flex items-center justify-center h-11 w-11 rounded-full border border-slate-300 bg-white/80 text-slate-700 hover:bg-white text-sm transition disabled:opacity-60"
                >
                  <i className={`fa-solid ${queueingTrackId === primaryVersion.id ? 'fa-spinner fa-spin' : 'fa-list'} text-xs`}></i>
                </button>
              )}
              {onAddToPlaylist && playlists && (
                <PlaylistPickerButton submissionId={submission.id} versionId={primaryVersion.id} playlists={playlists} onAddToPlaylist={onAddToPlaylist} onCreatePlaylist={onCreatePlaylist} size="md" className="!w-11 !h-11 !rounded-full border border-slate-300 bg-white/80" />
              )}
              </>)}
              {currentUserEmail && onGiveBoca && !alreadyBocad && (
                isOwnSong ? (
                  <span className="inline-flex items-center gap-2 h-11 px-4 rounded-full border border-dashed border-slate-300 text-slate-400 text-sm font-semibold cursor-default" title="You can't BOCA your own song"><i className="fa-solid fa-star text-xs"></i>You can't BOCA your own song</span>
                ) : poolExhausted ? (
                  <span className="inline-flex items-center gap-2 h-11 px-4 rounded-full border border-dashed border-slate-300 text-slate-400 text-sm font-semibold cursor-default" title="You have used all 3 of this month's BOCAs"><i className="fa-solid fa-star text-xs"></i>No BOCAs left this month</span>
                ) : (
                  <button
                    onClick={() => { setEditingBocaId(null); setBocaReason(''); setShowBocaModal(true); }}
                    title={`Give this song a BOCA (${3 - monthlyUsed} of 3 left this month)`}
                    className="inline-flex items-center gap-2 h-11 px-4 rounded-full bg-amber-400 hover:bg-amber-500 text-amber-900 font-bold text-sm transition-colors shadow-sm"
                  >
                    <i className="fa-solid fa-star text-xs"></i>
                    Give a BOCA
                    <span className="text-[10px] font-bold opacity-70 border-l border-amber-900/25 pl-2">{3 - monthlyUsed} left</span>
                  </button>
                )
              )}
            </div>
          )}

          {/* BOCAs: everyone who gave one, with their reason if they wrote one */}
          {(() => {
            const songBocas = bocas
              .filter(b => b.submissionId === submission.id)
              .sort((a, b) => new Date(b.awardedAt).getTime() - new Date(a.awardedAt).getTime());
            if (songBocas.length === 0) return null;
            return (
              <div className="max-w-lg">
                <p className="text-[10px] font-bold uppercase tracking-widest text-amber-600 flex items-center gap-1.5 mb-2">
                  <i className="fa-solid fa-star"></i>{songBocas.length} {songBocas.length === 1 ? 'BOCA' : 'BOCAs'}
                </p>
                <div className="space-y-2">
                  {songBocas.map(b => {
                    const giver = campers.find(c => c.email === b.fromEmail);
                    const mine = b.fromEmail === currentUserEmail;
                    const when = new Date(b.awardedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
                    return (
                      <div key={b.id} className="border-l-2 border-amber-300 pl-3 py-0.5 flex gap-3 items-start">
                        <div className="min-w-0 flex-1">
                          {b.reason ? <p className="text-sm text-slate-700">{b.reason}</p> : <p className="text-sm text-slate-400 italic">No reason given</p>}
                          <p className="text-[11px] text-slate-400 mt-0.5">— {mine ? 'You' : giver?.name || b.fromEmail} · {when}</p>
                        </div>
                        {mine && onUpdateBocaReason && (
                          <button
                            onClick={() => { setEditingBocaId(b.id); setBocaReason(b.reason || ''); setShowBocaModal(true); }}
                            className="text-amber-400 hover:text-amber-600 transition-colors mt-0.5 flex-shrink-0"
                            title="Edit reason"
                            aria-label="Edit your BOCA reason"
                          >
                            <i className="fa-solid fa-pen text-[10px]"></i>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

        </div>
      </div>
      </div>


      </div>

      {/* The sidebar: everything else about the song, one tab at a time */}
      {(() => {
        const hasAbout = !!(submission.aboutDocUrl || submission.details || canManageVersions);
        const tabs: { id: 'lyrics' | 'about' | 'versions' | 'comments'; label: string; icon: string; count?: number }[] = [
          { id: 'lyrics', label: 'Lyrics', icon: 'fa-align-left' },
          ...(hasAbout ? [{ id: 'about' as const, label: 'About', icon: 'fa-circle-info' }] : []),
          ...(currentUserEmail ? [{ id: 'versions' as const, label: 'Versions', icon: 'fa-clock-rotate-left', count: submission.versions.length }] : []),
          ...(currentUser ? [{ id: 'comments' as const, label: 'Comments', icon: 'fa-comments' }] : []),
        ];
        const active = tabs.some(t => t.id === panelTab) ? panelTab : 'lyrics';
        const lyricsActions = (currentUserEmail && submission.lyricsDocUrl ? (
              <div className="flex items-center gap-1.5">
                <a
                  href={submission.lyricsDocUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-sans font-medium text-slate-500 hover:text-slate-700 bg-slate-50 hover:bg-slate-100 rounded-lg transition-colors border border-slate-200"
                >
                  <i className="fa-solid fa-arrow-up-right-from-square text-[10px]"></i>
                  Open in Docs
                </a>
                <button
                  onClick={() => {
                    const docId = googleService.extractDocIdFromUrl(submission.lyricsDocUrl!);
                    if (!docId) return;
                    setIsRefreshingLyrics(true);
                    googleService.fetchDocContent(docId)
                      .then(setDocLyrics)
                      .catch(() => {})
                      .finally(() => setIsRefreshingLyrics(false));
                  }}
                  disabled={isRefreshingLyrics}
                  className="inline-flex items-center justify-center w-8 h-8 text-slate-400 hover:text-slate-600 bg-slate-50 hover:bg-slate-100 rounded-lg transition-colors border border-slate-200"
                  title="Refresh lyrics from Google Docs"
                >
                  <i className={`fa-solid fa-arrows-rotate text-[10px] ${isRefreshingLyrics ? 'fa-spin' : ''}`}></i>
                </button>
              </div>
            ) : isOwnSong ? (
              <button
                onClick={handleCreateLyricsDoc}
                disabled={isCreatingDoc}
                className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-sans font-medium text-indigo-600 hover:text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors border border-indigo-200 disabled:opacity-50"
              >
                <i className="fa-solid fa-file-circle-plus text-[10px]"></i>
                {isCreatingDoc ? 'Creating...' : 'Create Lyrics Doc'}
              </button>
            ) : undefined);
        const aboutActions = (currentUserEmail && submission.aboutDocUrl ? (
                <div className="flex items-center gap-1.5">
                  <a
                    href={submission.aboutDocUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-sans font-medium text-slate-500 hover:text-slate-700 bg-slate-50 hover:bg-slate-100 rounded-lg transition-colors border border-slate-200"
                  >
                    <i className="fa-solid fa-arrow-up-right-from-square text-[10px]"></i>
                    Edit in Docs
                  </a>
                  <button
                    onClick={() => {
                      const docId = googleService.extractDocIdFromUrl(submission.aboutDocUrl!);
                      if (!docId) return;
                      setIsRefreshingAbout(true);
                      googleService.fetchDocContent(docId)
                        .then(setAboutDocContent)
                        .catch(() => {})
                        .finally(() => setIsRefreshingAbout(false));
                    }}
                    disabled={isRefreshingAbout}
                    className="inline-flex items-center justify-center w-8 h-8 text-slate-400 hover:text-slate-600 bg-slate-50 hover:bg-slate-100 rounded-lg transition-colors border border-slate-200"
                    title="Refresh content from Google Docs"
                  >
                    <i className={`fa-solid fa-arrows-rotate text-[10px] ${isRefreshingAbout ? 'fa-spin' : ''}`}></i>
                  </button>
                </div>
              ) : canManageVersions ? (
                <button
                  onClick={handleCreateAboutDoc}
                  disabled={isCreatingAboutDoc}
                  className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-sans font-medium text-indigo-600 hover:text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors border border-indigo-200 disabled:opacity-50"
                >
                  <i className="fa-solid fa-file-circle-plus text-[10px]"></i>
                  {isCreatingAboutDoc ? 'Creating...' : 'Add About This Song'}
                </button>
              ) : undefined);
        const prodActions = (canManageVersions && !editingField ? (
                <button
                  onClick={() => { setEditingField('details'); setEditValue(submission.details); }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-sans font-medium text-slate-500 hover:text-slate-700 bg-slate-50 hover:bg-slate-100 rounded-lg transition-colors border border-slate-200"
                >
                  <i className="fa-solid fa-pencil text-[10px]"></i>
                  Edit
                </button>
              ) : undefined);
        const sectionHead = 'text-[10px] font-bold uppercase tracking-widest text-slate-400';
        return (
      <div>
        <div role="tablist" className="flex gap-2 border-b border-slate-200 overflow-x-auto">
          {tabs.map(t => (
            <button
              key={t.id}
              role="tab"
              aria-selected={active === t.id}
              onClick={() => setPanelTab(t.id)}
              className={`relative flex items-center gap-2 px-3 py-3 text-sm font-bold whitespace-nowrap transition-colors ${active === t.id ? 'text-indigo-600' : 'text-slate-400 hover:text-slate-700'}`}
            >
              <i className={`fa-solid ${t.icon} text-[11px]`}></i>
              {t.label}
              {t.count !== undefined && <span className="text-[10px] text-slate-400 font-bold">{t.count}</span>}
              {active === t.id && <span className="absolute left-0 right-0 -bottom-px h-0.5 bg-indigo-600 rounded-full"></span>}
            </button>
          ))}
        </div>

        <div role="tabpanel" className="pt-6">
          {active === 'lyrics' && (
            <div>
              {lyricsActions && <div className="flex justify-end mb-3">{lyricsActions}</div>}
            <div className="font-serif">
              {docLoading ? (
                <p className="text-slate-400 italic">Loading lyrics...</p>
              ) : (docLyrics || submission.lyrics) ? (
                <LyricsWithComments
                  segments={docLyrics || [{ text: submission.lyrics }]}
                  comments={songComments}
                  versionIds={(submission.versions || []).map(v => v.id)}
                  ctx={{ spreadsheetId: spreadsheetId || '', entityType: 'song', entityId: submission.id, currentUser: currentUser || { name: '', email: '' }, entityOwnerEmail: submission.camperId, entityTitle: submission.title }}
                  campers={campers}
                  canComment={!!currentUser && !!spreadsheetId}
                  onPosted={c => setSongComments(prev => [...prev, c])}
                  onOpenComments={() => setPanelTab('comments')}
                  onSeekToComment={seekToComment}
                />
              ) : (
                <p className="text-slate-400 font-sans text-sm italic">No lyrics provided yet.</p>
              )}
            </div>
            </div>
          )}

          {active === 'about' && hasAbout && (
            <div className="space-y-8">
              {(submission.aboutDocUrl || canManageVersions) && (
                <section>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <h4 className={sectionHead}>About this song</h4>
                    {aboutActions}
                  </div>
              {aboutDocLoading ? (
                <p className="text-slate-400 italic font-sans text-sm">Loading...</p>
              ) : aboutDocContent && aboutDocContent.length > 0 ? (
                <div className="text-base text-slate-700 leading-relaxed">
                  {aboutDocContent.map((seg, i) =>
                    seg.text === '\n' ? <br key={i} /> :
                    seg.bold && seg.italic ? <strong key={i}><em>{seg.text}</em></strong> :
                    seg.bold ? <strong key={i}>{seg.text}</strong> :
                    seg.italic ? <em key={i}>{seg.text}</em> :
                    <span key={i}>{seg.text}</span>
                  )}
                </div>
              ) : (
                <p className="text-slate-400 font-sans text-sm italic">
                  {canManageVersions ? 'No about section yet. Click the button above to create one.' : ''}
                </p>
              )}
                </section>
              )}
              {(submission.details || canManageVersions) && (
                <section>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <h4 className={sectionHead}>Production notes</h4>
                    {prodActions}
                  </div>
              {editingField === 'details' ? (
                <div>
                  <MarkdownEditor
                    value={editValue}
                    onChange={setEditValue}
                    placeholder="Add production notes (supports markdown)..."
                    minHeight="h-32"
                  />
                  <div className="flex gap-2 mt-3">
                    <button onClick={() => handleInlineSave('details', editValue)} className="text-xs font-bold text-white px-4 py-1.5 bg-indigo-600 rounded-lg hover:bg-indigo-700">Save</button>
                    <button onClick={() => setEditingField(null)} className="text-xs font-bold text-slate-400 px-3 py-1.5 hover:text-slate-600">Cancel</button>
                  </div>
                </div>
              ) : submission.details ? (
                <MarkdownPreview content={submission.details} className="text-sm" />
              ) : (
                <p
                  className={`text-sm text-slate-400 italic ${canManageVersions ? 'cursor-pointer hover:text-slate-500' : ''}`}
                  onClick={() => { if (canManageVersions) { setEditingField('details'); setEditValue(''); } }}
                >
                  {canManageVersions ? 'Click to add production notes...' : ''}
                </p>
              )}
                </section>
              )}
              {canManageVersions && onAddCollaborator && onRemoveCollaborator && (
                <section>
                  <h4 className={sectionHead + ' mb-3'}>Credits</h4>
                  <CollaboratorEditor
                    submissionId={submission.id}
                    collaborations={collaborations.filter(c => c.submissionId === submission.id)}
                    campers={campers}
                    primaryCamperId={submission.camperId}
                    onAdd={onAddCollaborator}
                    onRemove={onRemoveCollaborator}
                  />
                </section>
              )}
            </div>
          )}

          {active === 'versions' && currentUserEmail && (
            <div className="space-y-4">
              {canManageVersions && !showUploadForm && (
                <button
                  onClick={() => setShowUploadForm(true)}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-bold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 rounded-xl border border-indigo-200 transition-colors"
                >
                  <i className="fa-solid fa-cloud-arrow-up"></i>
                  Upload a new version
                </button>
              )}
          {showUploadForm && (
            <div className="p-4 rounded-2xl border border-indigo-200 bg-indigo-50/30 space-y-3">
              <input
                type="file"
                accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.flac"
                onChange={(e) => { if (e.target.files?.[0]) setNewVersionFile(e.target.files[0]); }}
                className="w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-slate-200 file:text-xs file:font-bold file:bg-white file:text-slate-700 hover:file:bg-slate-50"
              />
              <input
                type="text"
                placeholder="Version notes (e.g., 'Added guitar solo')"
                value={newVersionNotes}
                onChange={(e) => setNewVersionNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs placeholder:text-slate-400"
              />
              <div className="flex gap-2">
                <button
                  onClick={handleUploadVersion}
                  disabled={!newVersionFile || isUploadingVersion}
                  className="flex-1 py-2 bg-indigo-600 text-white rounded-xl text-xs font-bold hover:bg-indigo-700 transition-colors disabled:opacity-50"
                >
                  {isUploadingVersion ? 'Uploading...' : 'Upload'}
                </button>
                <button
                  onClick={() => { setShowUploadForm(false); setNewVersionFile(null); setNewVersionNotes(''); }}
                  className="px-4 py-2 bg-white text-slate-600 rounded-xl text-xs font-bold border border-slate-200 hover:bg-slate-50 transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          <ul className="space-y-2">
            {submission.versions.length > 0 ? (
              submission.versions.map((v, idx) => {
                const isPrimary = v.id === primaryVersion?.id;
                return (
                  <li key={v.id} className={`rounded-xl border p-3 ${isPrimary ? 'border-green-200 bg-green-50/40' : 'border-slate-100 bg-slate-50'}`}>
                    <div className="flex items-start gap-3">
                      <button
                        onClick={() => (np.versionId === v.id ? np.toggle() : loadAudio(v.id))}
                        disabled={playingTrackId === v.id || (np.versionId === v.id && np.isLoading)}
                        className="w-9 h-9 rounded-full bg-indigo-600 text-white flex items-center justify-center flex-shrink-0 hover:bg-indigo-700 transition disabled:opacity-70"
                        title={`${np.versionId === v.id && np.isPlaying ? 'Pause' : 'Play'} version ${idx + 1}`}
                        aria-label={`${np.versionId === v.id && np.isPlaying ? 'Pause' : 'Play'} version ${idx + 1}`}
                      >
                        <i className={`fa-solid ${playingTrackId === v.id || (np.versionId === v.id && np.isLoading) ? 'fa-spinner fa-spin' : np.versionId === v.id && np.isPlaying ? 'fa-pause' : 'fa-play'} text-xs`}></i>
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-semibold text-slate-800">Version {idx + 1}</p>
                          {isPrimary && <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full uppercase text-green-700 bg-white border border-green-200">Primary</span>}
                          {np.versionId === v.id && <span className="text-[9px] font-bold text-indigo-500 uppercase">{np.isPlaying ? 'Playing' : 'Paused'}</span>}
                        </div>
                        <p className="text-[11px] text-slate-400 truncate">{formatDate(v.timestamp, dateFormat)} · {v.fileName}</p>
                        {editingNotesId === v.id ? (
                          <div className="flex gap-1.5 mt-1.5">
                            <input
                              type="text"
                              value={editingNotesText}
                              onChange={(e) => setEditingNotesText(e.target.value)}
                              className="flex-1 min-w-0 px-2 py-1 rounded-lg border border-slate-200 text-xs"
                              autoFocus
                              onKeyDown={(e) => { if (e.key === 'Enter') handleSaveNotes(v.id); if (e.key === 'Escape') setEditingNotesId(null); }}
                            />
                            <button onClick={() => handleSaveNotes(v.id)} className="text-xs text-indigo-600 font-bold px-1.5">Save</button>
                            <button onClick={() => setEditingNotesId(null)} className="text-xs text-slate-400 font-bold px-1.5">Cancel</button>
                          </div>
                        ) : (v.notes || canManageVersions) && (
                          <p className="text-xs text-slate-500 italic mt-1 group/notes">
                            {v.notes ? `“${v.notes}”` : <span className="text-slate-300 not-italic">No notes</span>}
                            {canManageVersions && (
                              <button
                                onClick={() => { setEditingNotesId(v.id); setEditingNotesText(v.notes); }}
                                className="ml-1.5 text-slate-300 hover:text-slate-500 sm:opacity-0 sm:group-hover/notes:opacity-100 transition-opacity"
                                title="Edit notes"
                              >
                                <i className="fa-solid fa-pencil text-[9px]"></i>
                              </button>
                            )}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1 flex-shrink-0">
                        {onAddToQueue && (
                          <button
                            onClick={() => onAddToQueue({ versionId: v.id, title: submission.title, artist: getDisplayArtist(submission, collaborations), submissionId: submission.id, artworkFileId: submission.artworkFileId, artworkUrl: submission.artworkUrl })}
                            disabled={queueingTrackId === v.id}
                            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:bg-white hover:text-slate-700 transition disabled:opacity-50"
                            title="Add to queue"
                          >
                            <i className={`fa-solid ${queueingTrackId === v.id ? 'fa-spinner fa-spin' : 'fa-list'} text-xs`}></i>
                          </button>
                        )}
                        {onAddToPlaylist && playlists && (
                          <PlaylistPickerButton submissionId={submission.id} versionId={v.id} playlists={playlists} onAddToPlaylist={onAddToPlaylist} onCreatePlaylist={onCreatePlaylist} />
                        )}
                      </div>
                    </div>
                    {canManageVersions && (!isPrimary || submission.versions.length > 1) && (
                      <div className="flex items-center gap-3 mt-2 pt-2 border-t border-slate-200/70 text-[11px] font-bold">
                        {!isPrimary && (
                          <button onClick={() => handleSetPrimary(v.id)} className="text-indigo-600 hover:text-indigo-800">
                            <i className="fa-solid fa-star mr-1"></i>Make primary
                          </button>
                        )}
                        {submission.versions.length > 1 && (
                          <button onClick={() => handleDeleteVersion(v.id)} className="text-rose-500 hover:text-rose-700 ml-auto">
                            <i className="fa-solid fa-trash mr-1"></i>Delete
                          </button>
                        )}
                      </div>
                    )}
                  </li>
                );
              })
            ) : (
              <li className="text-slate-400 text-sm italic text-center py-6">No audio versions yet.</li>
            )}
          </ul>
            </div>
          )}

          {active === 'comments' && currentUser && (
            <CommentsSection
              bare
              entityType="song"
              entityId={submission.id}
              spreadsheetId={spreadsheetId}
              currentUser={currentUser}
              campers={campers}
              entityOwnerEmail={submission.camperId}
              entityTitle={submission.title}
              getTimeAnchor={getTimeAnchor}
              onSeekToComment={seekToComment}
              onCommentsChange={setSongComments}
            />
          )}
        </div>
      </div>
        );
      })()}

      {/* Featured on playlists */}
      {(() => {
        const featuredPlaylists = allPlaylists.filter(p =>
          !p.deletedAt && p.submissionIds.some(entry => parsePlaylistEntry(entry).submissionId === submission.id)
        );
        if (featuredPlaylists.length === 0) return null;
        return (
          <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6">
            <h3 className="text-lg font-bold text-slate-800 mb-4">
              <i className="fa-solid fa-rectangle-list text-indigo-400 mr-2"></i>
              Featured on
            </h3>
            <div className="space-y-2">
              {featuredPlaylists.map(p => (
                <button
                  key={p.id}
                  onClick={() => onNavigate('playlist-detail', p.id)}
                  className="w-full flex items-center gap-3 px-4 py-3 rounded-xl hover:bg-slate-50 transition-colors text-left group"
                >
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-400 to-purple-500 flex items-center justify-center flex-shrink-0">
                    <i className="fa-solid fa-rectangle-list text-white text-sm"></i>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-800 truncate group-hover:text-indigo-600 transition-colors">{p.title}</p>
                    <p className="text-xs text-slate-400 truncate">
                      by {p.creatorName} · {p.submissionIds.length} track{p.submissionIds.length !== 1 ? 's' : ''}
                    </p>
                  </div>
                  <i className="fa-solid fa-chevron-right text-slate-300 text-xs"></i>
                </button>
              ))}
            </div>
          </section>
        );
      })()}
      </div>
      </div>
      </div>

      {/* BOCA Reason Modal (create or edit) */}
      {showBocaModal && (editingBocaId ? onUpdateBocaReason : onGiveBoca) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={() => { setShowBocaModal(false); setEditingBocaId(null); }}>
          <div className="absolute inset-0 bg-black/40" />
          <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-sm p-5 space-y-4" onClick={e => e.stopPropagation()}>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center flex-shrink-0">
                <i className={`fa-solid ${editingBocaId ? 'fa-pen' : 'fa-star'}`}></i>
              </div>
              <div className="min-w-0">
                <h3 className="font-bold text-slate-800">{editingBocaId ? 'Edit BOCA Reason' : 'Give a BOCA'}</h3>
                <p className="text-xs text-slate-500 truncate">{submission.title} by {getDisplayArtist(submission, collaborations)}</p>
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1.5">Why is this song BOCA-worthy?</label>
              <textarea
                value={bocaReason}
                onChange={e => setBocaReason(e.target.value)}
                placeholder="What makes this song stand out..."
                maxLength={280}
                rows={3}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400 resize-none"
                autoFocus
              />
              <p className="text-[10px] text-slate-400 mt-1 text-right">{bocaReason.length}/280</p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => { setShowBocaModal(false); setEditingBocaId(null); }}
                className="flex-1 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600 hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  setShowBocaModal(false);
                  if (editingBocaId && onUpdateBocaReason) {
                    setIsGivingBoca(true);
                    try { await onUpdateBocaReason(editingBocaId, bocaReason.trim()); } finally { setIsGivingBoca(false); setEditingBocaId(null); }
                  } else if (onGiveBoca) {
                    setIsGivingBoca(true);
                    try { await onGiveBoca(submission.id, bocaReason.trim() || undefined); } finally { setIsGivingBoca(false); }
                  }
                }}
                disabled={isGivingBoca}
                className="flex-1 py-2 rounded-xl bg-amber-400 hover:bg-amber-500 text-amber-900 text-sm font-bold flex items-center justify-center gap-1.5 transition-colors"
              >
                <i className={`fa-solid ${isGivingBoca ? 'fa-spinner fa-spin' : editingBocaId ? 'fa-check' : 'fa-star'} text-xs`}></i>
                {editingBocaId ? 'Save' : 'Give BOCA'}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={confirmDeleteVersion !== null}
        onConfirm={executeDeleteVersion}
        onCancel={() => setConfirmDeleteVersion(null)}
        title="Delete version"
        message="Delete this version? The audio file will remain in Google Drive."
        confirmLabel="Delete"
        confirmColor="red"
      />

      <ConfirmModal
        isOpen={confirmDeleteSong}
        onConfirm={() => {
          onUpdate?.({
            ...submission,
            deletedAt: new Date().toISOString(),
            deletedBy: currentUser?.email || currentUser?.name || 'Unknown'
          });
          onNavigate('submissions');
        }}
        onCancel={() => setConfirmDeleteSong(false)}
        title="Delete song"
        message="Delete this song? It will be hidden but can be restored later."
        confirmLabel="Delete"
        confirmColor="red"
      />
    </>
  );
};

export default SongDetail;
