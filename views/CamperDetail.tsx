import React, { useState, useMemo } from 'react';
import { CamperProfile, Prompt, Assignment, Submission, PlayableTrack, ViewState, Boca, Collaboration } from '../types';
import { getTerm, getTermSortKey, isCurrentOrFutureTerm, getSeasonStyle, DateFormat, formatDate, getDisplayArtist, trackFromSubmission, getGridStyle, visibleEmail } from '../utils';
import ArtworkImage from '../components/ArtworkImage';
import SongCollection, { SongEnv } from '../components/SongCollection';
import CollectionToolbar from '../components/CollectionToolbar';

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

  const env: SongEnv = {
    assignments, bocas, collaborations, dateFormat,
    favoritedIds: favoritedSubmissionIds,
    playingTrackId, queueingTrackId,
    onOpen: (id) => onNavigate('song-detail', id),
    onPlayTrack, onAddToQueue, onToggleFavorite,
    playlists, onAddToPlaylist, onCreatePlaylist,
  };
  const bocasReceived = bocas.filter(b => submissions.some(s => s.id === b.submissionId)).length;
  const activeFilterCount = (sortBy !== 'date-desc' ? 1 : 0) + (selectedTags.length > 0 ? 1 : 0);
  const clearFilters = () => { onSearchTermChange(''); onSelectedTagsChange([]); setSortBy('date-desc'); };
  const hasActive = !!searchTerm.trim() || activeFilterCount > 0;

  return (
    <div className="space-y-6">
      <header className="relative rounded-3xl border border-slate-200 bg-white overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-indigo-50 via-transparent to-transparent pointer-events-none"></div>
        <div className="relative p-5 md:p-6 flex items-start gap-4 md:gap-5">
          <button title="Back to campers"
            onClick={() => onNavigate('campers')}
            className="hidden sm:flex w-9 h-9 rounded-full border border-slate-200 items-center justify-center text-slate-500 hover:bg-slate-100 transition-colors flex-shrink-0"
          >
            <i className="fa-solid fa-arrow-left"></i>
          </button>
          <div className="camp-polaroid hidden sm:block flex-shrink-0 !p-1.5 !pb-4 w-24 h-28">
            {camper.pictureOverrideUrl || camper.picture ? (
              <ArtworkImage
                fileId={undefined}
                fallbackUrl={camper.pictureOverrideUrl || camper.picture}
                alt={camper.name}
                className="w-full h-full object-cover"
                containerClassName="w-full h-full"
                fallback={<div className="w-full h-full bg-indigo-100 text-indigo-600 flex items-center justify-center text-4xl font-bold">{camper.name?.[0] || 'C'}</div>}
              />
            ) : (
              <div className="w-full h-full bg-indigo-100 text-indigo-600 flex items-center justify-center text-4xl font-bold">{camper.name?.[0] || 'C'}</div>
            )}
          </div>
          <div className="flex-1 min-w-0 space-y-3">
            <div>
              <h2 className="text-3xl md:text-4xl font-bold text-slate-800 leading-tight">
                {camper.name || 'Unknown Camper'}
                {camper.role === 'visitor' && (
                  <span className="ml-2 text-xs font-bold uppercase tracking-widest bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full align-middle">Visitor</span>
                )}
              </h2>
              {visibleEmail(camper.email) && <p className="text-slate-500 text-sm mt-0.5 truncate">{camper.email}</p>}
              {camper.lastSignedInAt && (
                <p className="text-[11px] text-slate-400 mt-0.5">Last active {new Date(camper.lastSignedInAt).toLocaleDateString()}</p>
              )}
            </div>
            {/* Details: location, status — aligned with photo */}
        <div className="space-y-1 text-sm text-slate-500">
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
          ) : (camper.location || onUpdateProfile) && (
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

            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="camp-chip camp-tone-blue inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-semibold"><i className="fa-solid fa-music text-xs"></i>{submissions.length} song{submissions.length !== 1 ? 's' : ''}</span>
              {bocasReceived > 0 && <span className="camp-sticker inline-flex items-center gap-1.5 px-3 py-1 text-sm font-bold"><i className="fa-solid fa-star text-xs"></i>{bocasReceived} BOCA{bocasReceived !== 1 ? 's' : ''}</span>}
              {earnedSemesters.map(term => {
                const style = getSeasonStyle(term);
                return (
                  <button
                    key={term}
                    onClick={() => onNavigate('semester-detail', term)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold transition-transform hover:scale-105 ${style.bg} ${style.text}`}
                    title={`Open ${term}`}
                  >
                    <i className={`fa-solid ${style.icon} text-[10px]`}></i>
                    {term}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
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
        </div>
      </header>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-baseline gap-3">
            <h3 className="text-xl font-bold text-slate-800">Songs</h3>
            <span className="text-sm font-bold text-slate-400">{submissions.length}</span>
          </div>
          {submissions.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                onClick={async () => {
                  if (allTracks.length === 0) return;
                  await onPlayTrack(allTracks[0]);
                  for (let i = 1; i < allTracks.length; i++) {
                    onAddToQueue(allTracks[i]);
                  }
                }}
                className="inline-flex items-center gap-2 bg-indigo-600 text-white px-3.5 py-2 rounded-full text-[11px] font-bold uppercase tracking-widest hover:bg-indigo-700 transition-colors"
              >
                <i className="fa-solid fa-play"></i>
                Play all
              </button>
              <button
                onClick={() => onShufflePlay(allTracks)}
                className="inline-flex items-center gap-2 bg-amber-400 text-amber-950 px-3.5 py-2 rounded-full text-[11px] font-bold uppercase tracking-widest hover:bg-amber-500 transition-colors"
              >
                <i className="fa-solid fa-shuffle"></i>
                Shuffle
              </button>
            </div>
          )}
        </div>

        {submissions.length > 0 && (
          <CollectionToolbar
            search={searchTerm}
            onSearch={onSearchTermChange}
            placeholder="Search songs…"
            view={songsView}
            onView={onSongsViewChange}
            gridSize={gridSize}
            onGridSize={onGridSizeChange}
            filtersOpen={showFilters}
            onToggleFilters={() => setShowFilters(!showFilters)}
            activeFilterCount={activeFilterCount}
            onClear={hasActive ? clearFilters : undefined}
            summary={hasActive ? `${filteredSubmissions.length} of ${submissions.length} songs` : undefined}
            filters={
              <div className="space-y-3">
                <div className="max-w-xs">
                  <label className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Sort by</label>
                  <select
                    value={sortBy}
                    onChange={e => setSortBy(e.target.value as SortOption)}
                    className="mt-1.5 w-full h-9 px-3 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="date-desc">Newest first</option>
                    <option value="date-asc">Oldest first</option>
                    <option value="title-asc">Title A–Z</option>
                    <option value="title-desc">Title Z–A</option>
                  </select>
                </div>
                {allSubmissionTags.length > 0 && (
                  <div>
                    <label className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Tags</label>
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {allSubmissionTags.map(tag => (
                        <button
                          key={tag}
                          onClick={() => onSelectedTagsChange(prev => prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag])}
                          className={`text-xs px-3 py-1 rounded-full font-semibold transition-colors ${selectedTags.includes(tag) ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                        >
                          {tag}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            }
          />
        )}

        {filteredSubmissions.length === 0 ? (
          <div className="text-center text-slate-400 border-2 border-dashed border-slate-200 rounded-3xl p-10">
            {submissions.length > 0 ? (
              <>
                <p>No songs match your filters.</p>
                <button onClick={clearFilters} className="text-indigo-600 font-bold hover:underline mt-2">Clear filters</button>
              </>
            ) : 'No songs uploaded yet.'}
          </div>
        ) : (
          <SongCollection
            sections={[{ key: 'all', songs: filteredSubmissions }]}
            env={env}
            view={songsView}
            gridSize={gridSize}
            showAssignment
          />
        )}
      </section>

      {prompts.length > 0 && (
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
      )}
    </div>
  );
};

export default CamperDetail;
