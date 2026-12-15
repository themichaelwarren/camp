
import React, { useState, useMemo } from 'react';
import { Submission, Assignment, Prompt, PlayableTrack, Boca, Collaboration, CamperProfile } from '../types';
import { getTerm, getTermSortKey, DateFormat, formatDate, trackFromSubmission } from '../utils';
import SongCollection, { SongEnv, SongSection } from '../components/SongCollection';
import CollectionToolbar from '../components/CollectionToolbar';
import SubmitSongModal from '../components/SubmitSongModal';

interface SubmissionsPageProps {
  submissions: Submission[];
  assignments: Assignment[];
  prompts: Prompt[];
  onAdd?: (submission: Submission) => void;
  onViewDetail: (id: string) => void;
  onPlayTrack: (track: PlayableTrack) => Promise<void>;
  onAddToQueue: (track: PlayableTrack) => Promise<void>;
  playingTrackId?: string | null;
  queueingTrackId?: string | null;
  onStartJukebox: (tracks: PlayableTrack[]) => void;
  userProfile?: { name?: string; email?: string } | null;
  viewMode: 'cards' | 'list';
  onViewModeChange: (value: 'cards' | 'list') => void;
  searchTerm: string;
  onSearchTermChange: (value: string) => void;
  assignmentFilter: string;
  onAssignmentFilterChange: (value: string) => void;
  promptFilter: string;
  onPromptFilterChange: (value: string) => void;
  sortBy: SortOption;
  onSortByChange: (value: SortOption) => void;
  semesterFilter: string;
  onSemesterFilterChange: (value: string) => void;
  bocas: Boca[];
  dateFormat: DateFormat;
  gridSize: 3 | 4 | 5;
  onGridSizeChange: (value: 3 | 4 | 5) => void;
  favoritedSubmissionIds: string[];
  onToggleFavorite?: (submissionId: string) => void;
  collaborations: Collaboration[];
  campers?: CamperProfile[];
  onAddCollaborators?: (submissionId: string, collaborators: Array<{ camperId: string; camperName: string; role: string }>) => void;
  playlists?: { id: string; title: string }[];
  onAddToPlaylist?: (submissionId: string, playlistId: string, versionId?: string) => void;
  onCreatePlaylist?: (title: string) => void;
}

type SortOption = 'date-desc' | 'date-asc' | 'title-asc' | 'title-desc' | 'assignment-asc' | 'assignment-desc' | 'prompt-asc' | 'prompt-desc' | 'semester-desc' | 'semester-asc';


const SubmissionsPage: React.FC<SubmissionsPageProps> = ({ submissions, assignments, prompts, onAdd, onViewDetail, onPlayTrack, onAddToQueue, playingTrackId, queueingTrackId, onStartJukebox, userProfile, viewMode, onViewModeChange, searchTerm, onSearchTermChange, assignmentFilter, onAssignmentFilterChange, promptFilter, onPromptFilterChange, sortBy, onSortByChange, semesterFilter, onSemesterFilterChange, bocas, dateFormat, gridSize, onGridSizeChange, favoritedSubmissionIds, onToggleFavorite, collaborations, campers, onAddCollaborators, playlists, onAddToPlaylist, onCreatePlaylist }) => {
  const [showUpload, setShowUpload] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  const getSubmissionDate = (sub: Submission): string => {
    return sub.versions?.length ? sub.versions[sub.versions.length - 1].timestamp : sub.updatedAt;
  };

  // Resolve prompt for a submission via its assignment
  const getPromptForSubmission = (sub: Submission): Prompt | undefined => {
    const assignment = assignments.find(a => a.id === sub.assignmentId);
    if (!assignment) return undefined;
    return prompts.find(p => assignment.promptIds?.includes(p.id) || assignment.promptId === p.id);
  };

  const availableSemesters = useMemo(() => {
    const terms = new Set<string>(submissions.map(s => getTerm(getSubmissionDate(s))));
    return Array.from(terms).sort((a, b) => getTermSortKey(b) - getTermSortKey(a));
  }, [submissions]);

  // Filter and sort
  const filteredSubmissions = useMemo(() => {
    const normalized = searchTerm.trim().toLowerCase();

    return submissions
      .filter(sub => {
        // Term filter
        if (semesterFilter !== 'all' && getTerm(getSubmissionDate(sub)) !== semesterFilter) return false;

        // Assignment filter
        if (assignmentFilter !== 'all' && sub.assignmentId !== assignmentFilter) return false;

        // Prompt filter
        if (promptFilter !== 'all') {
          const assignment = assignments.find(a => a.id === sub.assignmentId);
          if (!assignment) return false;
          const hasPrompt = assignment.promptIds?.includes(promptFilter) || assignment.promptId === promptFilter;
          if (!hasPrompt) return false;
        }

        // Search
        if (normalized) {
          const inTitle = sub.title.toLowerCase().includes(normalized);
          const inCamper = sub.camperName.toLowerCase().includes(normalized);
          if (!inTitle && !inCamper) return false;
        }

        return true;
      })
      .sort((a, b) => {
        switch (sortBy) {
          case 'date-desc': {
            const cmp = new Date(getSubmissionDate(b)).getTime() - new Date(getSubmissionDate(a)).getTime();
            return cmp !== 0 ? cmp : a.title.localeCompare(b.title);
          }
          case 'date-asc': {
            const cmp = new Date(getSubmissionDate(a)).getTime() - new Date(getSubmissionDate(b)).getTime();
            return cmp !== 0 ? cmp : a.title.localeCompare(b.title);
          }
          case 'title-asc':
            return a.title.localeCompare(b.title);
          case 'title-desc':
            return b.title.localeCompare(a.title);
          case 'assignment-asc':
          case 'assignment-desc': {
            const aTitle = assignments.find(x => x.id === a.assignmentId)?.title || '';
            const bTitle = assignments.find(x => x.id === b.assignmentId)?.title || '';
            return sortBy === 'assignment-asc' ? aTitle.localeCompare(bTitle) : bTitle.localeCompare(aTitle);
          }
          case 'prompt-asc':
          case 'prompt-desc': {
            const aPrompt = getPromptForSubmission(a)?.title || '';
            const bPrompt = getPromptForSubmission(b)?.title || '';
            return sortBy === 'prompt-asc' ? aPrompt.localeCompare(bPrompt) : bPrompt.localeCompare(aPrompt);
          }
          case 'semester-desc':
          case 'semester-asc': {
            const aKey = getTermSortKey(getTerm(getSubmissionDate(a)));
            const bKey = getTermSortKey(getTerm(getSubmissionDate(b)));
            const termCmp = sortBy === 'semester-desc' ? bKey - aKey : aKey - bKey;
            if (termCmp !== 0) return termCmp;
            return new Date(getSubmissionDate(b)).getTime() - new Date(getSubmissionDate(a)).getTime();
          }
          default:
            return 0;
        }
      });
  }, [submissions, assignments, prompts, searchTerm, assignmentFilter, promptFilter, semesterFilter, sortBy]);

  // Unique prompts that are used by at least one assignment with submissions
  const usedPrompts = useMemo(() => {
    const promptIds = new Set<string>();
    submissions.forEach(sub => {
      const assignment = assignments.find(a => a.id === sub.assignmentId);
      if (assignment) {
        if (assignment.promptIds?.length) {
          assignment.promptIds.forEach(id => promptIds.add(id));
        } else if (assignment.promptId) {
          promptIds.add(assignment.promptId);
        }
      }
    });
    return prompts.filter(p => promptIds.has(p.id));
  }, [submissions, assignments, prompts]);

  const hasActiveFilters = searchTerm || assignmentFilter !== 'all' || promptFilter !== 'all' || semesterFilter !== 'all';

  const isSemesterSort = sortBy === 'semester-desc' || sortBy === 'semester-asc';
  const groupedBySemester: [string, Submission[]][] = useMemo(() => {
    if (!isSemesterSort) return [];
    const groups: Record<string, Submission[]> = {};
    filteredSubmissions.forEach(sub => {
      const term = getTerm(getSubmissionDate(sub));
      if (!groups[term]) groups[term] = [];
      groups[term].push(sub);
    });
    return Object.entries(groups);
  }, [filteredSubmissions, isSemesterSort]);

  const env: SongEnv = {
    assignments, bocas, collaborations, dateFormat,
    favoritedIds: favoritedSubmissionIds,
    playingTrackId, queueingTrackId,
    onOpen: onViewDetail, onPlayTrack, onAddToQueue, onToggleFavorite,
    playlists, onAddToPlaylist, onCreatePlaylist,
  };
  const clearAll = () => { onSearchTermChange(''); onAssignmentFilterChange('all'); onPromptFilterChange('all'); onSemesterFilterChange('all'); };
  const activeFilterCount = [semesterFilter, assignmentFilter, promptFilter].filter(v => v !== 'all').length;
  const sections: SongSection[] = isSemesterSort
    ? groupedBySemester.map(([term, songs]) => ({ key: term, label: term, songs }))
    : [{ key: 'all', songs: filteredSubmissions }];
  const selectCls = 'mt-1.5 w-full h-9 px-3 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500';
  const labelCls = 'text-[10px] font-bold uppercase tracking-widest text-slate-400';

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:justify-between md:items-end gap-3">
        <div>
          <div className="flex items-baseline gap-3">
            <h2 className="text-3xl font-bold text-slate-800">Song Vault</h2>
            <span className="text-sm font-bold text-slate-400">{submissions.length}</span>
          </div>
          <p className="text-slate-500 text-sm mt-0.5">Every song written at camp. Press play on anything.</p>
        </div>
        <div className="flex items-center gap-2 self-start md:self-auto">
          <button
            onClick={() => {
              const tracks = filteredSubmissions
                .map(s => trackFromSubmission(s, collaborations))
                .filter((t): t is PlayableTrack => t !== null);
              if (tracks.length > 0) onStartJukebox(tracks);
            }}
            className="inline-flex items-center gap-2 bg-amber-400 text-amber-950 px-3.5 py-2 rounded-full text-[11px] font-bold uppercase tracking-widest hover:bg-amber-500 transition-colors"
          >
            <i className="fa-solid fa-radio"></i>
            Camp Radio
          </button>
          {onAdd && (
            <button
              onClick={() => setShowUpload(true)}
              className="inline-flex items-center gap-2 bg-indigo-600 text-white px-3.5 py-2 rounded-full text-[11px] font-bold uppercase tracking-widest hover:bg-indigo-700 transition-colors"
            >
              <i className="fa-solid fa-cloud-arrow-up"></i>
              Submit a song
            </button>
          )}
        </div>
      </div>

      <CollectionToolbar
        search={searchTerm}
        onSearch={onSearchTermChange}
        placeholder="Search by title or camper…"
        view={viewMode}
        onView={onViewModeChange}
        gridSize={gridSize}
        onGridSize={onGridSizeChange}
        filtersOpen={showFilters}
        onToggleFilters={() => setShowFilters(!showFilters)}
        activeFilterCount={activeFilterCount}
        onClear={hasActiveFilters ? clearAll : undefined}
        summary={hasActiveFilters ? `${filteredSubmissions.length} of ${submissions.length} songs` : undefined}
        filters={
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className={labelCls}>Semester</label>
              <select value={semesterFilter} onChange={e => onSemesterFilterChange(e.target.value)} className={selectCls}>
                <option value="all">All semesters</option>
                {availableSemesters.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label className={labelCls}>Assignment</label>
              <select value={assignmentFilter} onChange={e => onAssignmentFilterChange(e.target.value)} className={selectCls}>
                <option value="all">All assignments</option>
                {[...assignments].sort((a, b) => new Date(b.dueDate).getTime() - new Date(a.dueDate).getTime()).map(a => (
                  <option key={a.id} value={a.id}>{a.title} — {formatDate(a.dueDate, dateFormat)}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Prompt</label>
              <select value={promptFilter} onChange={e => onPromptFilterChange(e.target.value)} className={selectCls}>
                <option value="all">All prompts</option>
                {usedPrompts.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
              </select>
            </div>
            <div>
              <label className={labelCls}>Sort by</label>
              <select value={sortBy} onChange={e => onSortByChange(e.target.value as SortOption)} className={selectCls}>
                <option value="date-desc">Newest first</option>
                <option value="date-asc">Oldest first</option>
                <option value="title-asc">Title A → Z</option>
                <option value="title-desc">Title Z → A</option>
                <option value="assignment-asc">Assignment A → Z</option>
                <option value="assignment-desc">Assignment Z → A</option>
                <option value="prompt-asc">Prompt A → Z</option>
                <option value="prompt-desc">Prompt Z → A</option>
                <option value="semester-desc">By semester: newest</option>
                <option value="semester-asc">By semester: oldest</option>
              </select>
            </div>
          </div>
        }
      />

      {submissions.length === 0 ? (
        <div className="bg-white border-2 border-dashed border-slate-200 rounded-3xl p-12 text-center">
          <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-4 text-slate-300 text-3xl">
            <i className="fa-solid fa-music"></i>
          </div>
          <h3 className="font-bold text-slate-800 text-xl">No songs yet</h3>
          <p className="text-slate-500 mt-2 mb-6">Nothing has been uploaded. Start writing!</p>
          {onAdd && <button onClick={() => setShowUpload(true)} className="text-indigo-600 font-bold hover:underline">Upload your first draft</button>}
        </div>
      ) : filteredSubmissions.length === 0 ? (
        <div className="bg-white border-2 border-dashed border-slate-200 rounded-3xl p-12 text-center">
          <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-4 text-slate-300 text-3xl">
            <i className="fa-solid fa-filter"></i>
          </div>
          <h3 className="font-bold text-slate-800 text-xl">No songs match</h3>
          <p className="text-slate-500 mt-2 mb-6">Try a different search or loosen a filter.</p>
          <button onClick={clearAll} className="text-indigo-600 font-bold hover:underline">Clear all filters</button>
        </div>
      ) : (
        <SongCollection sections={sections} env={env} view={viewMode} gridSize={gridSize} showAssignment />
      )}

      {showUpload && onAdd && (
        <SubmitSongModal
          assignments={assignments}
          userProfile={userProfile}
          onAdd={onAdd}
          onClose={() => setShowUpload(false)}
          campers={campers}
          onAddCollaborators={onAddCollaborators}
        />
      )}
    </div>
  );
};

export default SubmissionsPage;
