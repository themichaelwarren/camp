import React, { useState, useMemo } from 'react';
import { CamperProfile, Prompt, Assignment, Submission, PlayableTrack, ViewState, Boca, Collaboration } from '../types';
import { getTerm, getTermSortKey, isCurrentOrFutureTerm, getSeasonStyle, DateFormat, formatDate, getDisplayArtist, trackFromSubmission, getGridStyle, visibleEmail } from '../utils';
import ArtworkImage from '../components/ArtworkImage';
import PlaylistPickerButton from '../components/PlaylistPickerButton';

interface CamperDetailProps {
  camper: CamperProfile;
  prompts: Prompt[];
  allPrompts: Prompt[];
  assignments: Assignment[];
  submissions: Submission[];
  onNavigate: (view: ViewState, id?: string) => void;
  onPlayTrack: (track: PlayableTrack) => Promise<void>;
  onAddToQueue: (track: PlayableTrack) => Promise<void>;
  onShufflePlay: (tracks: PlayableTrack[]) => Promise<void>;
  playingTrackId?: string | null;
  queueingTrackId?: string | null;
  onStartJukebox: (tracks: PlayableTrack[]) => void;
  songsView: 'cards' | 'list';
  onSongsViewChange: (value: 'cards' | 'list') => void;
  searchTerm: string;
  onSearchTermChange: (value: string) => void;
  selectedTags: string[];
  onSelectedTagsChange: (value: string[] | ((prev: string[]) => string[])) => void;
  favoritedSubmissionIds: string[];
  onToggleFavorite: (submissionId: string) => void;
  bocas?: Boca[];
  dateFormat: DateFormat;
  gridSize: 3 | 4 | 5;
  onGridSizeChange: (value: 3 | 4 | 5) => void;
  collaborations: Collaboration[];
  isAdmin?: boolean;
  allSemesters?: string[];
  onUpdateCamperIntake?: (camperEmail: string, intakeSemester: string) => void;
  isOwnProfile?: boolean;
  onUpdateProfile?: (data: { location?: string; status?: string }) => void;
  playlists?: { id: string; title: string }[];
  onAddToPlaylist?: (submissionId: string, playlistId: string, versionId?: string) => void;
  onCreatePlaylist?: (title: string) => void;
}

const getTagsForSubmission = (sub: Submission, assignments: Assignment[], allPrompts: Prompt[]): string[] => {
  const assignment = assignments.find(a => a.id === sub.assignmentId);
  if (!assignment) return [];
  const promptIds = assignment.promptIds?.length ? assignment.promptIds : [assignment.promptId].filter(Boolean);
  const tags = new Set<string>();
  for (const pid of promptIds) {
    const prompt = allPrompts.find(p => p.id === pid);
    if (prompt) prompt.tags.forEach(t => tags.add(t));
  }
  return Array.from(tags);
};

type SortOption = 'date-desc' | 'date-asc' | 'title-asc' | 'title-desc';

const getFirstVersionDate = (sub: Submission): number => {
  if (sub.versions?.length) {
    const t = new Date(sub.versions[sub.versions.length - 1].timestamp).getTime();
    if (!isNaN(t)) return t;
  }
  return new Date(sub.updatedAt).getTime() || 0;
};


const CamperDetail: React.FC<CamperDetailProps> = ({ camper, prompts, allPrompts, assignments, submissions, onNavigate, onPlayTrack, onAddToQueue, onShufflePlay, playingTrackId, queueingTrackId, onStartJukebox, songsView, onSongsViewChange, searchTerm, onSearchTermChange, selectedTags, onSelectedTagsChange, favoritedSubmissionIds, onToggleFavorite, bocas = [], dateFormat, gridSize, onGridSizeChange, collaborations, isAdmin, allSemesters = [], onUpdateCamperIntake, isOwnProfile, onUpdateProfile, playlists, onAddToPlaylist, onCreatePlaylist }) => {
  const [sortBy, setSortBy] = useState<SortOption>('date-desc');
  const [showFilters, setShowFilters] = useState(false);
  const [editingField, setEditingField] = useState<'location' | 'status' | null>(null);
  const [editValue, setEditValue] = useState('');

  const handleProfileSave = (field: 'location' | 'status', value: string) => {
    const trimmed = value.trim();
    onUpdateProfile?.({ [field]: trimmed });
    setEditingField(null);
  };

  const earnedSemesters = useMemo(() => {
    const terms = new Set<string>();
    submissions.forEach(sub => {
      const a = assignments.find(a => a.id === sub.assignmentId);
      if (a) terms.add(getTerm(a.dueDate));
    });
    return Array.from(terms).sort((a, b) => getTermSortKey(a) - getTermSortKey(b));
  }, [submissions, assignments]);

  const allSubmissionTags = useMemo(() => {
    const tags = new Set<string>();
    submissions.forEach(sub => {
      getTagsForSubmission(sub, assignments, allPrompts).forEach(t => tags.add(t));
    });
    return Array.from(tags).sort();
  }, [submissions, assignments, allPrompts]);

  const filteredSubmissions = useMemo(() => {
    const filtered = submissions.filter(sub => {
      if (searchTerm.trim()) {
        if (!sub.title.toLowerCase().includes(searchTerm.trim().toLowerCase())) return false;
      }
      if (selectedTags.length > 0) {
        const subTags = getTagsForSubmission(sub, assignments, allPrompts);
        if (!selectedTags.every(t => subTags.includes(t))) return false;
      }
      return true;
    });

    return filtered.sort((a, b) => {
      switch (sortBy) {
        case 'date-desc': return getFirstVersionDate(b) - getFirstVersionDate(a);
        case 'date-asc': return getFirstVersionDate(a) - getFirstVersionDate(b);
        case 'title-asc': return a.title.localeCompare(b.title);
        case 'title-desc': return b.title.localeCompare(a.title);
        default: return 0;
      }
    });
  }, [submissions, assignments, allPrompts, searchTerm, selectedTags, sortBy]);

  const allTracks = useMemo(() => {
    return filteredSubmissions
      .map(s => trackFromSubmission(s, collaborations))
      .filter((t): t is PlayableTrack => t !== null);
  }, [filteredSubmissions]);

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        {/* Top row: back, photo, name/email, settings */}
        <div className="flex items-center gap-3">
          <button title="Back to campers"
            onClick={() => onNavigate('campers')}
            className="hidden sm:flex w-10 h-10 rounded-full border border-slate-200 items-center justify-center text-slate-500 hover:bg-slate-100 transition-colors flex-shrink-0"
          >
            <i className="fa-solid fa-arrow-left"></i>
          </button>
          {camper.pictureOverrideUrl || camper.picture ? (
            <ArtworkImage
              fileId={undefined}
              fallbackUrl={camper.pictureOverrideUrl || camper.picture}
              alt={camper.name}
              className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl object-cover flex-shrink-0"
              fallback={
                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-indigo-100 text-indigo-600 flex items-center justify-center text-2xl font-bold flex-shrink-0">
                  {camper.name?.[0] || 'C'}
                </div>
              }
            />
          ) : (
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-indigo-100 text-indigo-600 flex items-center justify-center text-2xl font-bold flex-shrink-0">
              {camper.name?.[0] || 'C'}
            </div>
          )}
          <div className="flex-1 min-w-0">
            {/* Mobile: intake badge above name */}
            {camper.intakeSemester && (() => {
              const intakeStyle = getSeasonStyle(camper.intakeSemester);
              return <span className={`sm:hidden inline-flex items-center gap-1 px-2 py-0.5 rounded-full ${intakeStyle.bg} ${intakeStyle.text} text-[10px] font-semibold whitespace-nowrap mb-1`}>
                <i className={`fa-solid ${intakeStyle.icon} text-[9px]`}></i>
                {camper.intakeSemester.replace(/^(\w)\w+\s+\d{2}(\d{2})$/, "$1 '$2")}
              </span>;
            })()}
            <h2 className="text-xl sm:text-3xl font-bold text-slate-800 truncate">
              {camper.name || 'Unknown Camper'}
              {camper.role === 'visitor' && (
                <span className="ml-2 text-xs font-bold uppercase tracking-widest bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full align-middle">Visitor</span>
              )}
            </h2>
            {visibleEmail(camper.email) && <p className="text-slate-500 text-xs sm:text-sm mt-0.5 truncate">{camper.email}</p>}
            {camper.lastSignedInAt && (
              <p className="text-[11px] text-slate-400 mt-0.5">Last active {new Date(camper.lastSignedInAt).toLocaleDateString()}</p>
            )}
          </div>
          {/* Desktop: intake badge + settings on the right */}
          <div className="hidden sm:flex items-center gap-2 flex-shrink-0">
            {camper.intakeSemester && (() => {
              const intakeStyle = getSeasonStyle(camper.intakeSemester);
              return isAdmin && onUpdateCamperIntake ? (
                <select
                  className={`text-xs font-semibold ${intakeStyle.text} ${intakeStyle.bg} border border-slate-200 rounded-full px-3 py-1 focus:ring-2 focus:ring-indigo-500 cursor-pointer appearance-none`}
                  value={camper.intakeSemester || ''}
                  onChange={(e) => onUpdateCamperIntake(camper.email, e.target.value)}
                >
                  <option value="">Not set</option>
                  {allSemesters.map(s => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              ) : (
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full ${intakeStyle.bg} ${intakeStyle.text} text-xs font-semibold whitespace-nowrap`}>
                  <i className={`fa-solid ${intakeStyle.icon} text-[10px]`}></i>
                  {camper.intakeSemester}
                </span>
              );
            })()}
            {isOwnProfile && (
              <button
                onClick={() => onNavigate('settings')}
                className="px-4 py-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 text-sm font-medium transition-colors flex items-center"
              >
                <i className="fa-solid fa-gear mr-2"></i>
                Settings
              </button>
            )}
          </div>
          {/* Mobile: settings icon only */}
          {isOwnProfile && (
            <button title="Settings"
              onClick={() => onNavigate('settings')}
              className="sm:hidden flex-shrink-0 w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 transition-colors flex items-center justify-center"
            >
              <i className="fa-solid fa-gear"></i>
            </button>
          )}
        </div>
        {/* Details: location, status — aligned with photo */}
        <div className="space-y-1 text-sm text-slate-500 sm:pl-[52px]">
          {editingField === 'location' ? (
            <input
              type="text"
              value={editValue}
              onChange={(e) => setEditValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleProfileSave('location', editValue);
                if (e.key === 'Escape') setEditingField(null);
              }}
              onBlur={() => handleProfileSave('location', editValue)}
              placeholder="Add location"
              className="text-sm text-slate-700 bg-transparent border-b-2 border-indigo-400 outline-none py-0.5 w-40"
              autoFocus
            />
          ) : (
            <span
              className={`inline-flex items-center gap-1 ${onUpdateProfile ? 'cursor-pointer hover:text-slate-700 group/loc' : ''}`}
              onClick={() => {
                if (!onUpdateProfile) return;
                setEditingField('location');
                setEditValue(camper.location || '');
              }}
            >
              <i className="fa-solid fa-location-dot text-xs text-slate-400"></i>
              {camper.location || (onUpdateProfile ? <span className="italic text-slate-400">Add location</span> : '—')}
              {onUpdateProfile && <i className="fa-solid fa-pencil text-[10px] text-slate-300 opacity-0 group-hover/loc:opacity-100 transition-opacity ml-0.5"></i>}
            </span>
          )}
          <div>
            {editingField === 'status' ? (
              <input
                type="text"
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleProfileSave('status', editValue);
                  if (e.key === 'Escape') setEditingField(null);
                }}
                onBlur={() => handleProfileSave('status', editValue)}
                placeholder="Add status"
                className="text-sm text-slate-700 bg-transparent border-b-2 border-indigo-400 outline-none py-0.5 w-full max-w-xs"
                autoFocus
              />
            ) : (camper.status || onUpdateProfile) && (
              <span
                className={`inline-flex items-center gap-1 ${onUpdateProfile ? 'cursor-pointer hover:text-slate-700 group/status' : ''}`}
                onClick={() => {
                  if (!onUpdateProfile) return;
                  setEditingField('status');
                  setEditValue(camper.status || '');
                }}
              >
                <i className="fa-solid fa-comment text-xs text-slate-400"></i>
                {camper.status || <span className="italic text-slate-400">Add status</span>}
                {onUpdateProfile && <i className="fa-solid fa-pencil text-[10px] text-slate-300 opacity-0 group-hover/status:opacity-100 transition-opacity ml-0.5"></i>}
              </span>
            )}
            {camper.status && camper.statusUpdatedAt && (
              <p className="text-[11px] text-slate-400 mt-0.5 pl-4">{new Date(camper.statusUpdatedAt).toLocaleDateString()}</p>
            )}
          </div>
        </div>
      </div>

      {earnedSemesters.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-3xl p-6">
          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-3">Semesters</p>
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">
            {earnedSemesters.map(term => {
              const style = getSeasonStyle(term);
              return (
                <button
                  key={term}
                  onClick={() => onNavigate('semester-detail', term)}
                  className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-semibold transition-all hover:shadow-md hover:scale-105 ${style.bg} ${style.text}`}
                >
                  <i className={`fa-solid ${style.icon} text-xs`}></i>
                  {term}
                </button>
              );
            })}
          </div>
        </section>
      )}

      <section className="bg-white border border-slate-200 rounded-3xl p-6">
        <div className="flex flex-col md:flex-row md:justify-between md:items-center gap-4 mb-6">
          <div className="flex items-center gap-3">
            <h3 className="text-lg font-bold text-slate-800">Songs Uploaded</h3>
            <span className="bg-slate-100 text-slate-600 px-3 py-1 rounded-full text-xs font-bold">
              {filteredSubmissions.length !== submissions.length ? `${filteredSubmissions.length} / ${submissions.length}` : submissions.length}
            </span>
          </div>
          {submissions.length > 0 && (
            <div className="flex items-center gap-3 self-start md:self-auto">
              <button
                onClick={async () => {
                  if (allTracks.length === 0) return;
                  await onPlayTrack(allTracks[0]);
                  for (let i = 1; i < allTracks.length; i++) {
                    onAddToQueue(allTracks[i]);
                  }
                }}
                className="inline-flex items-center gap-2 bg-indigo-600 text-white px-3 py-2 rounded-full text-[10px] font-bold uppercase tracking-widest hover:bg-indigo-700 transition-colors"
              >
                <i className="fa-solid fa-play"></i>
                Play All
              </button>
              <button
                onClick={() => onShufflePlay(allTracks)}
                className="inline-flex items-center gap-2 bg-amber-500 text-white px-3 py-2 rounded-full text-[10px] font-bold uppercase tracking-widest hover:bg-amber-600 transition-colors"
              >
                <i className="fa-solid fa-shuffle"></i>
                Shuffle
              </button>
            </div>
          )}
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-4 mb-5">
          <div className="flex items-center gap-3">
            <div className="relative flex-1">
              <i className="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm"></i>
              <input
                type="text"
                placeholder="Search songs..."
                value={searchTerm}
                onChange={e => onSearchTermChange(e.target.value)}
                className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <button
              onClick={() => setShowFilters(!showFilters)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition-colors flex-shrink-0 ${
                showFilters ? 'bg-indigo-50 border-indigo-200 text-indigo-600' : 'border-slate-200 text-slate-500 hover:text-slate-700'
              }`}
            >
              <i className="fa-solid fa-sliders"></i>
              Filters
              <i className={`fa-solid fa-chevron-${showFilters ? 'up' : 'down'} text-[10px]`}></i>
            </button>
          </div>
          <div className={`${showFilters ? 'block' : 'hidden'} space-y-3`}>
            <div>
              <label className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Sort By</label>
              <select
                value={sortBy}
                onChange={e => setSortBy(e.target.value as SortOption)}
                className="mt-2 w-full px-4 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="date-desc">Newest First</option>
                <option value="date-asc">Oldest First</option>
                <option value="title-asc">Title A–Z</option>
                <option value="title-desc">Title Z–A</option>
              </select>
            </div>
            {allSubmissionTags.length > 0 && (
              <div>
                <label className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Tags</label>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {allSubmissionTags.map(tag => (
                    <button
                      key={tag}
                      onClick={() => onSelectedTagsChange(prev =>
                        prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag]
                      )}
                      className={`text-xs px-3 py-1 rounded-full font-semibold transition-colors ${
                        selectedTags.includes(tag)
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3 mb-5">
          <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-full p-1">
            <button
              onClick={() => onSongsViewChange('cards')}
              className={`px-4 py-1 rounded-full text-xs font-bold uppercase tracking-widest transition-colors ${
                songsView === 'cards' ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              Cards
            </button>
            <button
              onClick={() => onSongsViewChange('list')}
              className={`px-4 py-1 rounded-full text-xs font-bold uppercase tracking-widest transition-colors ${
                songsView === 'list' ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              List
            </button>
          </div>
          {songsView === 'cards' && (
            <div className="hidden xl:flex items-center gap-1 bg-white border border-slate-200 rounded-full p-1">
              {([3, 4, 5] as const).map(n => (
                <button
                  key={n}
                  onClick={() => onGridSizeChange(n)}
                  className={`w-7 h-7 rounded-full text-xs font-bold transition-colors ${
                    gridSize === n ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:text-slate-700'
                  }`}
                  title={`${n} per row`}
                >
                  {n}
                </button>
              ))}
            </div>
          )}
        </div>

        {songsView === 'cards' ? (
          <div className="grid gap-4" style={getGridStyle(gridSize)}>
            {filteredSubmissions.map((submission) => {
              const track = trackFromSubmission(submission, collaborations);
              const bocaCount = bocas.filter(b => b.submissionId === submission.id).length;
              const isFavorited = favoritedSubmissionIds.includes(submission.id);
              return (
                <div
                  key={submission.id}
                  onClick={() => onNavigate('song-detail', submission.id)}
                  className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm hover:shadow-md hover:border-indigo-200 transition-all cursor-pointer group"
                >
                  <div className="w-full aspect-square bg-slate-100 flex items-center justify-center overflow-hidden relative">
                    <ArtworkImage
                      fileId={submission.artworkFileId}
                      fallbackUrl={submission.artworkUrl}
                      alt={`${submission.title} artwork`}
                      className="w-full h-full object-contain bg-slate-100"
                      fallback={<i className="fa-solid fa-compact-disc text-4xl text-indigo-400"></i>}
                    />
                    <button
                      onClick={(e) => { e.stopPropagation(); onToggleFavorite(submission.id); }}
                      className={`absolute top-3 left-3 w-8 h-8 rounded-full flex items-center justify-center transition-all z-10 ${
                        isFavorited
                          ? 'bg-red-500 text-white shadow-md'
                          : 'bg-black/30 text-white/70 opacity-0 group-hover:opacity-100 hover:bg-black/50'
                      }`}
                      title={isFavorited ? 'Remove from favorites' : 'Add to favorites'}
                    >
                      <i className={`${isFavorited ? 'fa-solid' : 'fa-regular'} fa-heart text-sm`}></i>
                    </button>
                    {bocaCount > 0 && (
                      <div className="absolute top-3 right-3 bg-amber-400 text-amber-900 px-2.5 py-1 rounded-full font-bold text-[10px] flex items-center gap-1 shadow-md z-10">
                        <i className="fa-solid fa-star text-[8px]"></i>
                        {bocaCount} BOCA{bocaCount !== 1 ? 's' : ''}
                      </div>
                    )}
                    {track && (
                      <div className="absolute inset-0 flex items-center justify-center gap-3 opacity-0 group-hover:opacity-100 transition-opacity bg-black/20">
                        <button
                          onClick={(e) => { e.stopPropagation(); onPlayTrack(track); }}
                          disabled={playingTrackId === track.versionId}
                          className="w-14 h-14 rounded-full bg-indigo-600 text-white flex items-center justify-center shadow-lg hover:bg-indigo-700 hover:scale-105 transition-all disabled:opacity-70"
                          title="Play"
                        >
                          <i className={`fa-solid ${playingTrackId === track.versionId ? 'fa-spinner fa-spin' : 'fa-play'} text-lg ml-0.5`}></i>
                        </button>
                        <button
                          onClick={(e) => { e.stopPropagation(); onAddToQueue(track); }}
                          disabled={queueingTrackId === track.versionId}
                          className="w-10 h-10 rounded-full bg-white/90 text-slate-600 border border-slate-200 flex items-center justify-center shadow-lg hover:bg-white hover:scale-105 transition-all disabled:opacity-70"
                          title="Add to queue"
                        >
                          <i className={`fa-solid ${queueingTrackId === track.versionId ? 'fa-spinner fa-spin' : 'fa-list'} text-sm`}></i>
                        </button>
                        {onAddToPlaylist && playlists && (
                          <div onClick={e => e.stopPropagation()}>
                            <PlaylistPickerButton submissionId={submission.id} playlists={playlists} onAddToPlaylist={onAddToPlaylist} onCreatePlaylist={onCreatePlaylist} className="w-10 h-10 rounded-full bg-white/90 text-slate-600 border border-slate-200 shadow-lg hover:bg-white hover:scale-105" />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="p-4">
                    <h4 className="font-bold text-slate-800 text-lg leading-tight truncate">{submission.title}</h4>
                    <div className="mt-3 text-xs text-slate-500 space-y-1">
                      <p className="text-[10px] uppercase tracking-widest text-slate-400 font-bold">Assignment</p>
                      <p className="font-semibold text-slate-700 truncate">{assignments.find(a => a.id === submission.assignmentId)?.title || 'Independent Work'}</p>
                    </div>
                    <div className="mt-3 flex items-center justify-between text-xs text-slate-400 border-t border-slate-100 pt-3">
                      <span className="flex items-center gap-1">
                        <i className="fa-solid fa-calendar"></i>
                        {formatDate(submission.versions?.length ? submission.versions[submission.versions.length - 1].timestamp : submission.updatedAt, dateFormat)}
                      </span>
                      <span className="text-[10px] bg-indigo-50 text-indigo-500 px-2 py-0.5 rounded-full font-semibold">{getTerm(submission.versions?.length ? submission.versions[submission.versions.length - 1].timestamp : submission.updatedAt)}</span>
                    </div>
                  </div>
                </div>
              );
            })}
            {filteredSubmissions.length === 0 && (
              <div className="col-span-full text-center text-slate-400 border-2 border-dashed border-slate-200 rounded-3xl p-10">
                {submissions.length > 0 ? (
                  <>
                    <p>No songs match your filters.</p>
                    <button onClick={() => { onSearchTermChange(''); onSelectedTagsChange([]); }} className="text-indigo-600 font-bold hover:underline mt-2">Clear filters</button>
                  </>
                ) : 'No songs uploaded yet.'}
              </div>
            )}
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
            <table className="w-full text-left">
              <thead className="text-[10px] text-slate-400 uppercase font-bold tracking-widest border-b border-slate-200">
                <tr>
                  <th className="px-3 sm:px-4 py-3">Song</th>
                  <th className="px-4 py-3 hidden sm:table-cell">Uploaded</th>
                  <th className="px-4 py-3 hidden sm:table-cell"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSubmissions.map((submission) => {
                  const track = trackFromSubmission(submission, collaborations);
                  const bocaCount = bocas.filter(b => b.submissionId === submission.id).length;
                  const isFavorited = favoritedSubmissionIds.includes(submission.id);
                  return (
                    <tr
                      key={submission.id}
                      onClick={() => onNavigate('song-detail', submission.id)}
                      className="cursor-pointer hover:bg-slate-50 transition-colors group"
                    >
                      <td className="px-3 sm:px-4 py-3 max-w-0 sm:max-w-none">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-lg overflow-hidden bg-slate-100 flex-shrink-0 flex items-center justify-center">
                            <ArtworkImage
                              fileId={submission.artworkFileId}
                              fallbackUrl={submission.artworkUrl}
                              alt={`${submission.title} artwork`}
                              className="w-full h-full object-cover"
                              containerClassName="w-full h-full flex items-center justify-center"
                              fallback={<i className="fa-solid fa-compact-disc text-indigo-400 text-sm"></i>}
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <p className="text-sm font-semibold text-slate-800 truncate">{submission.title}</p>
                              {bocaCount > 0 && (
                                <span className="bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 flex-shrink-0">
                                  <i className="fa-solid fa-star text-[8px]"></i>
                                  {bocaCount}
                                </span>
                              )}
                            </div>
                          </div>
                          {track && (
                            <button
                              onClick={(e) => { e.stopPropagation(); onPlayTrack(track); }}
                              disabled={playingTrackId === track.versionId}
                              className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center hover:bg-indigo-100 transition-colors flex-shrink-0 sm:hidden"
                              title="Play"
                            >
                              <i className={`fa-solid ${playingTrackId === track.versionId ? 'fa-spinner fa-spin' : 'fa-play'} text-xs`}></i>
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap hidden sm:table-cell">{formatDate(submission.versions?.length ? submission.versions[submission.versions.length - 1].timestamp : submission.updatedAt, dateFormat)}</td>
                      <td className="px-4 py-3 hidden sm:table-cell">
                        <div className="flex gap-1.5">
                          <button
                            onClick={(e) => { e.stopPropagation(); onToggleFavorite(submission.id); }}
                            className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
                              isFavorited
                                ? 'bg-red-50 text-red-500'
                                : 'bg-slate-50 text-slate-300 border border-slate-200 hover:text-red-400 hover:bg-red-50'
                            }`}
                            title={isFavorited ? 'Remove from favorites' : 'Add to favorites'}
                          >
                            <i className={`${isFavorited ? 'fa-solid' : 'fa-regular'} fa-heart text-xs`}></i>
                          </button>
                          {track && (
                            <>
                              <button
                                onClick={(e) => { e.stopPropagation(); onPlayTrack(track); }}
                                disabled={playingTrackId === track.versionId}
                                className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center hover:bg-indigo-100 transition-colors"
                                title="Play"
                              >
                                <i className={`fa-solid ${playingTrackId === track.versionId ? 'fa-spinner fa-spin' : 'fa-play'} text-xs`}></i>
                              </button>
                              <button
                                onClick={(e) => { e.stopPropagation(); onAddToQueue(track); }}
                                disabled={queueingTrackId === track.versionId}
                                className="w-8 h-8 rounded-lg bg-slate-50 text-slate-400 border border-slate-200 flex items-center justify-center hover:bg-slate-100 transition-colors"
                                title="Add to queue"
                              >
                                <i className={`fa-solid ${queueingTrackId === track.versionId ? 'fa-spinner fa-spin' : 'fa-list'} text-xs`}></i>
                              </button>
                              {onAddToPlaylist && playlists && (
                                <div onClick={e => e.stopPropagation()}>
                                  <PlaylistPickerButton submissionId={submission.id} playlists={playlists} onAddToPlaylist={onAddToPlaylist} onCreatePlaylist={onCreatePlaylist} />
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredSubmissions.length === 0 && (
                  <tr>
                    <td className="px-4 py-6 text-center text-slate-400" colSpan={3}>
                      {submissions.length > 0 ? (
                        <>
                          <p>No songs match your filters.</p>
                          <button onClick={() => { onSearchTermChange(''); onSelectedTagsChange([]); }} className="text-indigo-600 font-bold hover:underline mt-2">Clear filters</button>
                        </>
                      ) : 'No songs uploaded yet.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="bg-white border border-slate-200 rounded-3xl p-6">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <h3 className="text-lg font-bold text-slate-800">Prompts Recommended</h3>
            <span className="bg-slate-100 text-slate-600 px-3 py-1 rounded-full text-xs font-bold">{prompts.length}</span>
          </div>
        </div>
        <div className="space-y-3">
          {prompts.map((prompt) => (
            <button
              key={prompt.id}
              onClick={() => onNavigate('prompt-detail', prompt.id)}
              className="w-full text-left bg-slate-50 border border-slate-100 rounded-2xl p-4 hover:border-indigo-200 hover:bg-white transition-all"
            >
              <p className="text-sm font-semibold text-slate-800">{prompt.title}</p>
              <p className="text-xs text-slate-500 line-clamp-1">{prompt.description}</p>
            </button>
          ))}
          {prompts.length === 0 && (
            <p className="text-slate-400 text-sm italic">No prompts yet.</p>
          )}
        </div>
      </section>
    </div>
  );
};

export default CamperDetail;
