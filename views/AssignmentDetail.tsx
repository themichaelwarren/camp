
import React, { useState, useEffect } from 'react';
import IconTile from '../components/IconTile';
import { createPortal } from 'react-dom';
import { Assignment, Prompt, Submission, PlayableTrack, ViewState, Event, Boca, CamperProfile, Collaboration, Playlist } from '../types';
import { DateFormat, formatDate, getDisplayArtist, trackFromSubmission, getTerm, getTermSortKey, parsePlaylistEntry, isAcceptingSubmissions, isLateSubmission, googleCalendarUrl, downloadIcs, toDateTimeLocalValue } from '../utils';
import MultiPromptSelector from '../components/MultiPromptSelector';
import MarkdownPreview from '../components/MarkdownPreview';
import MarkdownEditor from '../components/MarkdownEditor';
import CommentsSection from '../components/CommentsSection';
import SubmitSongModal from '../components/SubmitSongModal';
import * as googleService from '../services/googleService';
import ConfirmModal from '../components/ConfirmModal';
import ArtworkImage from '../components/ArtworkImage';
import SongCollection, { SongEnv, SongSection } from '../components/SongCollection';
import { ViewSwitch } from '../components/CollectionToolbar';

interface AssignmentDetailProps {
  assignment: Assignment;
  prompt?: Prompt;
  prompts: Prompt[];
  assignments: Assignment[];
  submissions: Submission[];
  events: Event[];
  campersCount: number;
  onNavigate: (view: ViewState, id?: string) => void;
  onUpdate?: (assignment: Assignment) => void;
  onAddPrompt?: (prompt: Prompt) => Promise<void>;
  onPlayTrack: (track: PlayableTrack) => Promise<void>;
  onAddToQueue: (track: PlayableTrack) => Promise<void>;
  onShufflePlay: (tracks: PlayableTrack[]) => Promise<void>;
  playingTrackId?: string | null;
  queueingTrackId?: string | null;
  onAddSubmission?: (submission: Submission) => void;
  onCreateEvent?: (assignmentId: string) => Promise<void>;
  currentUser?: { name: string; email: string };
  spreadsheetId?: string;
  availableTags?: string[];
  bocas?: Boca[];
  campers?: CamperProfile[];
  dateFormat: DateFormat;
  favoritedSubmissionIds?: string[];
  onToggleFavorite?: (submissionId: string) => void;
  collaborations: Collaboration[];
  onAddCollaborators?: (submissionId: string, collaborators: Array<{ camperId: string; camperName: string; role: string }>) => void;
  playlists?: { id: string; title: string }[];
  onAddToPlaylist?: (submissionId: string, playlistId: string, versionId?: string) => void;
  onCreatePlaylist?: (title: string) => void;
  allPlaylists?: Playlist[];
}

const AssignmentDetail: React.FC<AssignmentDetailProps> = ({ assignment, prompt, prompts, assignments, submissions, events, campersCount, onNavigate, onUpdate, onAddPrompt, onPlayTrack, onAddToQueue, onShufflePlay, playingTrackId, queueingTrackId, onAddSubmission, onCreateEvent, currentUser, spreadsheetId, availableTags = [], bocas = [], campers = [], dateFormat, favoritedSubmissionIds = [], onToggleFavorite, collaborations = [], onAddCollaborators, playlists, onAddToPlaylist, onCreatePlaylist, allPlaylists = [] }) => {
  const canSubmit = isAcceptingSubmissions(assignment);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showEventEditModal, setShowEventEditModal] = useState(false);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [isCreatingEvent, setIsCreatingEvent] = useState(false);
  const [submissionsViewMode, setSubmissionsViewMode] = useState<'cards' | 'list'>('cards');
  const [confirmClose, setConfirmClose] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Initialize promptIds from assignment, falling back to single promptId
  const initialPromptIds = assignment.promptIds?.length ? assignment.promptIds : [assignment.promptId].filter(Boolean);
  const [editForm, setEditForm] = useState({
    title: assignment.title,
    promptIds: initialPromptIds,
    extraCreditPromptIds: assignment.extraCreditPromptIds || [] as string[],
    startDate: assignment.startDate || '',
    dueDate: assignment.dueDate,
    instructions: assignment.instructions,
    status: assignment.status
  });

  const [editEventForm, setEditEventForm] = useState({
    title: '',
    description: '',
    startDateTime: '',
    endDateTime: '',
    location: '',
    meetLink: ''
  });

  // Count unique participants: submitters + collaborators
  const participantEmails = new Set<string>();
  submissions.forEach(sub => {
    if (sub.camperId) participantEmails.add(sub.camperId.toLowerCase());
    collaborations.filter(c => c.submissionId === sub.id).forEach(c => {
      if (c.camperId) participantEmails.add(c.camperId.toLowerCase());
    });
  });
  const participantCount = participantEmails.size;

  // Total campers = those whose intake semester is on or before the assignment's semester
  const assignmentTerm = assignment.dueDate ? getTerm(assignment.dueDate) : null;
  const assignmentTermKey = assignmentTerm ? getTermSortKey(assignmentTerm) : null;
  const activeCampers = assignmentTermKey !== null
    ? campers.filter(c => c.intakeSemester && getTermSortKey(c.intakeSemester) <= assignmentTermKey).length
    : campers.length;
  const totalCampers = activeCampers || campersCount || 0;
  const submissionRate = totalCampers > 0 ? Math.min(Math.round((participantCount / totalCampers) * 100), 100) : 0;

  // Find the event associated with this assignment
  const assignmentEvent = assignment.eventId ? events.find(e => e.id === assignment.eventId) : null;

  const formatEventDateTime = (isoDateTime: string) => {
    const date = new Date(isoDateTime);
    const dateStr = date.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric'
    });
    const timeStr = date.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });
    return { dateStr, timeStr };
  };

  useEffect(() => {
    // Only sync form state when modal is closed to avoid overwriting user's edits
    if (!showEditModal) {
      const promptIds = assignment.promptIds?.length ? assignment.promptIds : [assignment.promptId].filter(Boolean);
      setEditForm({
        title: assignment.title,
        promptIds,
        extraCreditPromptIds: assignment.extraCreditPromptIds || [],
        startDate: assignment.startDate || '',
        dueDate: assignment.dueDate,
        instructions: assignment.instructions,
        status: assignment.status
      });
    }
  }, [assignment, showEditModal]);

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const updatedAssignment: Assignment = {
      ...assignment,
      title: editForm.title.trim(),
      promptId: editForm.promptIds[0] || '',    // First prompt for backwards compat
      promptIds: editForm.promptIds,             // All prompts
      extraCreditPromptIds: editForm.extraCreditPromptIds,
      startDate: editForm.startDate,
      dueDate: editForm.dueDate,
      instructions: editForm.instructions.trim(),
      status: editForm.status
    };
    onUpdate?.(updatedAssignment);
    setShowEditModal(false);
  };

  const handleCloseAssignment = () => {
    setConfirmClose(true);
  };

  const handleDeleteAssignment = () => {
    setConfirmDelete(true);
  };

  const handleEditEvent = () => {
    if (!assignmentEvent) return;

    setEditEventForm({
      title: assignmentEvent.title,
      description: assignmentEvent.description,
      startDateTime: toDateTimeLocalValue(assignmentEvent.startDateTime),
      endDateTime: toDateTimeLocalValue(assignmentEvent.endDateTime),
      location: assignmentEvent.location || '',
      meetLink: assignmentEvent.meetLink || ''
    });
    setShowEventEditModal(true);
  };

  const handleEventEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignmentEvent || !spreadsheetId) return;

    const updatedEvent = {
      ...assignmentEvent,
      title: editEventForm.title.trim(),
      description: editEventForm.description.trim(),
      startDateTime: new Date(editEventForm.startDateTime).toISOString(),
      endDateTime: new Date(editEventForm.endDateTime).toISOString(),
      location: editEventForm.location.trim(),
      meetLink: editEventForm.meetLink.trim(),
      updatedAt: new Date().toISOString()
    };

    try {
      await googleService.updateEventRow(spreadsheetId, updatedEvent);

      setShowEventEditModal(false);
      alert('Event updated! Page will refresh to show changes.');
      window.location.reload(); // Simple refresh to get updated data
    } catch (error) {
      console.error('Failed to update event', error);
      alert('Failed to update event. Please try again.');
    }
  };

  return (
    <>
    <div className="space-y-6 animate-in fade-in duration-300">
      {(() => {
        const covers = submissions.filter(s => s.artworkFileId || s.artworkUrl).slice(0, 5);
        return (
      <header className="relative rounded-3xl border border-slate-200 bg-white overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-indigo-50 via-transparent to-transparent pointer-events-none"></div>
        <div className="relative flex flex-col md:flex-row md:items-center gap-5 p-5 md:p-6">
          <button title="Back to assignments"
            onClick={() => onNavigate('assignments')}
            className="w-9 h-9 rounded-full border border-slate-200 flex items-center justify-center text-slate-500 hover:bg-slate-100 transition-colors shrink-0 self-start"
          >
            <i className="fa-solid fa-arrow-left"></i>
          </button>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap text-xs mb-1.5">
              <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider ${
                assignment.status === 'Open' ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-500'
              }`}>
                {assignment.status}
              </span>
              <span className="text-slate-400 font-medium">
                {assignment.startDate ? `${formatDate(assignment.startDate, dateFormat)} → ` : 'Due '}{formatDate(assignment.dueDate, dateFormat)}
              </span>
            </div>
            <h2 className="text-3xl md:text-4xl font-bold text-slate-800 leading-tight">{assignment.title}</h2>
            <p className="text-sm text-slate-500 mt-1.5">
              <strong className="text-slate-700">{submissions.length}</strong> song{submissions.length !== 1 ? 's' : ''} from <strong className="text-slate-700">{participantCount}</strong> of {totalCampers} campers
            </p>
          </div>
          {covers.length > 0 && (
            <div className="hidden sm:flex items-center pl-4 flex-shrink-0" aria-hidden="true">
              {covers.map((s, i) => (
                <div key={s.id} className="w-20 h-20 -ml-5 first:ml-0 rounded-lg overflow-hidden ring-4 ring-white shadow-md bg-slate-100" style={{ transform: `rotate(${(i % 2 ? 1 : -1) * (2 + i)}deg)`, zIndex: covers.length - i }}>
                  <ArtworkImage fileId={s.artworkFileId} fallbackUrl={s.artworkUrl} alt="" className="w-full h-full object-cover" containerClassName="w-full h-full" fallback={<i className="fa-solid fa-music text-indigo-300"></i>} />
                </div>
              ))}
            </div>
          )}
          {(onAddSubmission || onUpdate) && (
            <div className="flex items-center gap-2 flex-shrink-0 self-start md:self-center">
              {onAddSubmission && canSubmit && (
                <button
                  onClick={() => setShowSubmitModal(true)}
                  className="inline-flex items-center gap-2 bg-indigo-600 text-white px-3.5 py-2 rounded-full text-[11px] font-bold uppercase tracking-widest hover:bg-indigo-700 transition-colors"
                >
                  <i className="fa-solid fa-cloud-arrow-up"></i>
                  <span className="hidden sm:inline">Submit a song</span>
                </button>
              )}
              {onUpdate && (
                <button
                  onClick={() => setShowEditModal(true)}
                  className="inline-flex items-center gap-2 border border-slate-300 text-slate-700 px-3.5 py-2 rounded-full text-[11px] font-bold uppercase tracking-widest hover:bg-slate-100 transition-colors"
                >
                  <i className="fa-solid fa-pen"></i>
                  <span className="hidden sm:inline">Edit</span>
                </button>
              )}
            </div>
          )}
        </div>
      </header>
        );
      })()}

      <div className="grid grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_21rem] gap-6 items-start">
        {/* Main column: the brief, then the songs */}
        <div className="space-y-8 min-w-0">
          <section>
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">The brief</h3>
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <MarkdownPreview content={assignment.instructions} className="text-slate-700" />
            </div>
          </section>

          {(() => {
            const regularSubmissions = submissions.filter(s => !s.isExtraCredit);
            const extraCreditSubmissions = submissions.filter(s => s.isExtraCredit);
            const allCount = regularSubmissions.length + extraCreditSubmissions.length;
            const sections: SongSection[] = [
              { key: 'regular', songs: regularSubmissions },
              { key: 'ec', label: 'Extra credit', tone: 'extra-credit' as const, songs: extraCreditSubmissions },
            ].filter(sec => sec.songs.length > 0);
            const env: SongEnv = {
              assignments, bocas, collaborations, dateFormat,
              favoritedIds: favoritedSubmissionIds,
              playingTrackId, queueingTrackId,
              onOpen: (id) => onNavigate('song-detail', id),
              onPlayTrack, onAddToQueue, onToggleFavorite,
              playlists, onAddToPlaylist, onCreatePlaylist,
            };
            return (
          <section>
            <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
              <div className="flex items-center gap-3">
                <h3 className="text-xl font-bold text-slate-800">Submitted songs</h3>
                <span className="text-sm font-bold text-slate-400">{allCount}</span>
              </div>
              <div className="flex items-center gap-2">
                <ViewSwitch view={submissionsViewMode} onView={setSubmissionsViewMode} />
                {submissions.some(s => s.versions?.length > 0 && s.versions[0].id) && (
                  <button
                    onClick={async () => {
                      const playable = submissions.map(s => trackFromSubmission(s, collaborations)).filter((t): t is PlayableTrack => t !== null);
                      onShufflePlay(playable);
                    }}
                    disabled={!!playingTrackId}
                    className="inline-flex items-center gap-2 bg-indigo-600 text-white h-8 px-3.5 rounded-full text-[11px] font-bold uppercase tracking-widest hover:bg-indigo-700 transition-colors disabled:opacity-70"
                  >
                    <i className={`fa-solid ${playingTrackId ? 'fa-spinner fa-spin' : 'fa-shuffle'} text-xs`}></i>
                    <span className="hidden sm:inline">Shuffle all</span>
                  </button>
                )}
              </div>
            </div>

            {allCount === 0 ? (
              <div className="p-12 text-center bg-slate-50 rounded-3xl border-2 border-dashed border-slate-200 text-slate-400">
                <i className="fa-solid fa-music text-3xl mb-4 opacity-20"></i>
                <p className="font-medium">No songs for this assignment yet.</p>
              </div>
            ) : (
              <SongCollection
                sections={sections}
                env={env}
                view={submissionsViewMode}
                gridSize={5}
                showAssignment={false}
                badgesFor={(s) => isLateSubmission(s, assignment) ? (
                  <span className="bg-rose-50 text-rose-600 px-1.5 py-0.5 rounded-full text-[9px] font-bold flex items-center gap-0.5 flex-shrink-0" title="Fashionably late: submitted more than a week after the due date">
                    <i className="fa-solid fa-clock text-[7px]"></i>LATE
                  </span>
                ) : null}
              />
            )}
          </section>
            );
          })()}
        </div>

        {/* Side rail: progress, listening party, prompts */}
        <aside className="space-y-4 min-w-0 lg:sticky lg:top-16">
          {/* Compact activity ring */}
          <div className="camp-tint camp-tone-green rounded-2xl flex items-center gap-4 px-4 py-3.5">
            <svg width="48" height="48" viewBox="0 0 48 48" className="flex-shrink-0 text-slate-800 dark:text-slate-100">
              <circle cx="24" cy="24" r="20" fill="none" stroke="var(--border)" strokeWidth="5" />
              <circle
                cx="24" cy="24" r="20" fill="none"
                stroke="var(--accent)" strokeWidth="5" strokeLinecap="round"
                strokeDasharray={`${2 * Math.PI * 20}`}
                strokeDashoffset={`${2 * Math.PI * 20 * (1 - submissionRate / 100)}`}
                transform="rotate(-90 24 24)"
              />
              <text x="24" y="25" textAnchor="middle" dominantBaseline="central" className="text-[11px] font-black" fill="currentColor">
                {submissionRate}%
              </text>
            </svg>
            <div>
              <p className="text-sm font-bold text-slate-700">{participantCount} / {totalCampers} Campers</p>
              <p className="text-[11px] text-slate-400">Submission Rate</p>
            </div>
          </div>

          {/* Listening Party inline */}
          {assignmentEvent ? (
            assignment.status === 'Closed' ? (
              <div className="flex items-center gap-4 bg-slate-50 rounded-2xl border border-slate-200 shadow-sm px-4 py-3.5  min-w-0">
                <div className="w-10 h-10 rounded-full bg-slate-200 flex items-center justify-center flex-shrink-0">
                  <i className="fa-solid fa-calendar-days text-slate-500 text-sm"></i>
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-700 truncate">Listening Party</p>
                  <p className="text-[11px] text-slate-500 truncate">
                    {formatEventDateTime(assignmentEvent.startDateTime).dateStr} · {formatEventDateTime(assignmentEvent.startDateTime).timeStr}
                    {assignmentEvent.location && ` · ${assignmentEvent.location}`}
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-4 bg-gradient-to-r from-green-50 to-green-100 rounded-2xl border border-green-200 shadow-sm px-4 py-3.5  min-w-0">
                <div className="w-10 h-10 rounded-full bg-green-200 flex items-center justify-center flex-shrink-0">
                  <i className="fa-solid fa-calendar-days text-green-700 text-sm"></i>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-green-900 truncate">Listening Party</p>
                  <p className="text-[11px] text-green-700 truncate">
                    {formatEventDateTime(assignmentEvent.startDateTime).dateStr} · {formatEventDateTime(assignmentEvent.startDateTime).timeStr}
                    {assignmentEvent.location && ` · ${assignmentEvent.location}`}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  {assignmentEvent.meetLink && (
                    <a
                      href={assignmentEvent.meetLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-green-600 text-white hover:bg-green-700 transition-colors"
                      title="Join video call"
                    >
                      <i className="fa-solid fa-video text-xs"></i>
                    </a>
                  )}
                  <button
                    onClick={handleEditEvent}
                    className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-white text-green-700 border border-green-300 hover:bg-green-50 transition-colors"
                    title="Edit event"
                  >
                    <i className="fa-solid fa-pen text-xs"></i>
                  </button>
                  <a
                    href={googleCalendarUrl(assignmentEvent)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-white text-green-700 border border-green-300 hover:bg-green-50 transition-colors"
                    title="Add to Google Calendar"
                  >
                    <i className="fa-solid fa-calendar-plus text-xs"></i>
                  </a>
                  <button
                    onClick={() => downloadIcs(assignmentEvent)}
                    className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-white text-green-700 border border-green-300 hover:bg-green-50 transition-colors"
                    title="Download .ics (Apple Calendar, Outlook)"
                  >
                    <i className="fa-solid fa-download text-xs"></i>
                  </button>
                </div>
              </div>
            )
          ) : assignment.status !== 'Closed' && currentUser && onCreateEvent ? (
            <button
              onClick={async () => {
                setIsCreatingEvent(true);
                try {
                  await onCreateEvent(assignment.id);
                } finally {
                  setIsCreatingEvent(false);
                }
              }}
              disabled={isCreatingEvent}
              className="flex items-center gap-4 bg-white rounded-2xl border-2 border-dashed border-slate-200 shadow-sm px-4 py-3.5 hover:border-green-300 hover:bg-green-50 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center flex-shrink-0">
                <i className={`fa-solid ${isCreatingEvent ? 'fa-spinner fa-spin' : 'fa-calendar-plus'} text-slate-400 text-sm`}></i>
              </div>
              <div>
                <p className="text-sm font-bold text-slate-500">{isCreatingEvent ? 'Creating...' : 'Create Listening Party'}</p>
                <p className="text-[11px] text-slate-400">No event scheduled yet</p>
              </div>
            </button>
          ) : null}

          {(() => {
            const linkedPromptIds = assignment.promptIds?.length ? assignment.promptIds : [assignment.promptId].filter(Boolean);
            const linkedPrompts = linkedPromptIds.map(pid => prompts.find(p => p.id === pid)).filter(Boolean);
            const ecPrompts = (assignment.extraCreditPromptIds || []).map(pid => prompts.find(p => p.id === pid)).filter(Boolean);
            if (linkedPrompts.length === 0 && ecPrompts.length === 0) return null;
            const row = (p: Prompt, extra: boolean) => (
              <button
                key={p.id}
                onClick={() => onNavigate('prompt-detail', p.id)}
                className={`w-full flex items-center gap-3 p-2.5 rounded-xl text-left transition-colors group ${extra ? 'hover:bg-amber-50' : 'hover:bg-slate-50'}`}
              >
                <IconTile icon={extra ? 'fa-star' : 'fa-lightbulb'} tone={extra ? 'amber' : 'purple'} size="sm" />
                <span className="font-semibold text-sm text-slate-800 flex-1 min-w-0 truncate">{p.title}</span>
                <i className="fa-solid fa-chevron-right text-slate-300 text-[10px] group-hover:text-slate-500"></i>
              </button>
            );
            return (
              <div className="bg-white rounded-2xl border border-slate-200 p-3">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest px-2.5 pt-1 pb-1.5">Prompt{linkedPrompts.length > 1 ? 's' : ''}</p>
                {linkedPrompts.map(p => row(p as Prompt, false))}
                {ecPrompts.length > 0 && (
                  <>
                    <p className="text-[10px] font-bold text-amber-600 uppercase tracking-widest px-2.5 pt-3 pb-1.5 flex items-center gap-1.5"><i className="fa-solid fa-star text-[8px]"></i>Extra credit</p>
                    {ecPrompts.map(p => row(p as Prompt, true))}
                  </>
                )}
              </div>
            );
          })()}
        </aside>
      </div>

      {/* Playlists featuring songs from this assignment */}
      {(() => {
        const submissionIds = new Set(submissions.map(s => s.id));
        const relatedPlaylists = allPlaylists.filter(p =>
          !p.deletedAt && p.submissionIds.some(entry => submissionIds.has(parsePlaylistEntry(entry).submissionId))
        );
        if (relatedPlaylists.length === 0) return null;
        return (
          <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6">
            <h3 className="text-lg font-bold text-slate-800 mb-4">
              <i className="fa-solid fa-rectangle-list text-indigo-400 mr-2"></i>
              Playlists
            </h3>
            <div className="space-y-2">
              {relatedPlaylists.map(p => {
                const matchCount = p.submissionIds.filter(entry => submissionIds.has(parsePlaylistEntry(entry).submissionId)).length;
                return (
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
                        by {p.creatorName} · {matchCount} song{matchCount !== 1 ? 's' : ''} from this assignment
                      </p>
                    </div>
                    <i className="fa-solid fa-chevron-right text-slate-300 text-xs"></i>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })()}

      {currentUser && (
        <CommentsSection
          entityType="assignment"
          entityId={assignment.id}
          spreadsheetId={spreadsheetId}
          currentUser={currentUser}
          campers={campers}
          entityTitle={assignment.title}
        />
      )}

      {showEditModal && createPortal(
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center z-[9999] p-4" onClick={() => setShowEditModal(false)}>
          <div className="bg-white rounded-3xl w-full max-w-xl max-h-[90vh] shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95" onClick={e => e.stopPropagation()}>
            <div className="p-6 border-b border-slate-100 flex justify-between items-center shrink-0">
              <h3 className="font-bold text-xl text-slate-800">Edit Assignment</h3>
              <button title="Close" onClick={() => setShowEditModal(false)} className="text-slate-400 hover:text-slate-600">
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>
            <form onSubmit={handleEditSubmit} className="flex flex-col flex-1 min-h-0">
              <div className="p-6 space-y-4 overflow-y-auto overflow-x-hidden flex-1">
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Project Title</label>
                  <input
                    required
                    type="text"
                    className="w-full px-4 py-2 rounded-xl border border-slate-200 text-base focus:ring-2 focus:ring-indigo-500"
                    value={editForm.title}
                    onChange={e => setEditForm({...editForm, title: e.target.value})}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Select Prompts</label>
                  <MultiPromptSelector
                    prompts={prompts}
                    assignments={assignments}
                    selectedPromptIds={editForm.promptIds}
                    onChange={(promptIds) => setEditForm({...editForm, promptIds})}
                    onCreatePrompt={onAddPrompt}
                    availableTags={availableTags}
                    spreadsheetId={spreadsheetId}
                    userEmail={currentUser?.email}
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-1">
                    Extra Credit Prompts <span className="text-slate-400 font-normal normal-case">(optional)</span>
                  </label>
                  <MultiPromptSelector
                    prompts={prompts}
                    assignments={assignments}
                    selectedPromptIds={editForm.extraCreditPromptIds}
                    onChange={(extraCreditPromptIds) => setEditForm({...editForm, extraCreditPromptIds})}
                    onCreatePrompt={onAddPrompt}
                    availableTags={availableTags}
                    spreadsheetId={spreadsheetId}
                    userEmail={currentUser?.email}
                    placeholder="Search for extra credit prompts..."
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Start Date</label>
                    <input
                      type="date"
                      className="w-full px-4 py-2 rounded-xl border border-slate-200 text-base focus:ring-2 focus:ring-indigo-500"
                      value={editForm.startDate}
                      onChange={e => setEditForm({...editForm, startDate: e.target.value})}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Due Date</label>
                    <input
                      required
                      type="date"
                      className="w-full px-4 py-2 rounded-xl border border-slate-200 text-base focus:ring-2 focus:ring-indigo-500"
                      value={editForm.dueDate}
                      onChange={e => setEditForm({...editForm, dueDate: e.target.value})}
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Instructions / Specific Goals</label>
                  <MarkdownEditor
                    value={editForm.instructions}
                    onChange={(instructions) => setEditForm({...editForm, instructions})}
                    placeholder="e.g. Focus on complex chord changes or experimental vocals..."
                    required
                    minHeight="h-48"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Status</label>
                  <select
                    className="w-full px-4 py-2 rounded-xl border border-slate-200 text-base focus:ring-2 focus:ring-indigo-500"
                    value={editForm.status}
                    onChange={e => setEditForm({...editForm, status: e.target.value as 'Open' | 'Closed'})}
                  >
                    <option value="Open">Open</option>
                    <option value="Closed">Closed</option>
                  </select>
                </div>
              </div>
              <div className="p-6 border-t border-slate-100 shrink-0 space-y-3">
                <button type="submit" className="w-full bg-indigo-600 text-white py-3 rounded-xl font-bold hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-100">
                  Save Changes
                </button>
                <div className="flex gap-3">
                  {assignment.status === 'Open' && (
                    <button
                      type="button"
                      onClick={() => { handleCloseAssignment(); setShowEditModal(false); }}
                      className="flex-1 text-amber-600 border border-amber-200 py-2 rounded-xl text-sm font-semibold hover:bg-amber-50 transition-colors"
                    >
                      Close Assignment
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleDeleteAssignment}
                    className="flex-1 text-rose-600 border border-rose-200 py-2 rounded-xl text-sm font-semibold hover:bg-rose-50 transition-colors"
                  >
                    Delete Assignment
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {showEventEditModal && createPortal(
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center z-[9999] p-4" onClick={() => setShowEventEditModal(false)}>
          <div className="bg-white rounded-3xl w-full max-w-xl max-h-[90vh] shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95" onClick={e => e.stopPropagation()}>
            <div className="p-6 border-b border-slate-100 flex justify-between items-center shrink-0">
              <h3 className="font-bold text-xl text-slate-800">Edit Event</h3>
              <button title="Close" onClick={() => setShowEventEditModal(false)} className="text-slate-400 hover:text-slate-600">
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>
            <form onSubmit={handleEventEditSubmit} className="flex flex-col flex-1 min-h-0">
              <div className="p-6 space-y-4 overflow-y-auto overflow-x-hidden flex-1">
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Event Title</label>
                  <input
                    required
                    type="text"
                    className="w-full px-4 py-2 rounded-xl border border-slate-200 text-base focus:ring-2 focus:ring-indigo-500"
                    value={editEventForm.title}
                    onChange={e => setEditEventForm({...editEventForm, title: e.target.value})}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Description</label>
                  <textarea
                    required
                    className="w-full px-4 py-2 rounded-xl border border-slate-200 text-base focus:ring-2 focus:ring-indigo-500 h-24"
                    value={editEventForm.description}
                    onChange={e => setEditEventForm({...editEventForm, description: e.target.value})}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Start Date & Time</label>
                    <input
                      required
                      type="datetime-local"
                      className="w-full px-4 py-2 rounded-xl border border-slate-200 text-base focus:ring-2 focus:ring-indigo-500"
                      value={editEventForm.startDateTime}
                      onChange={e => setEditEventForm({...editEventForm, startDateTime: e.target.value})}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">End Date & Time</label>
                    <input
                      required
                      type="datetime-local"
                      className="w-full px-4 py-2 rounded-xl border border-slate-200 text-base focus:ring-2 focus:ring-indigo-500"
                      value={editEventForm.endDateTime}
                      onChange={e => setEditEventForm({...editEventForm, endDateTime: e.target.value})}
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Location</label>
                  <input
                    type="text"
                    className="w-full px-4 py-2 rounded-xl border border-slate-200 text-base focus:ring-2 focus:ring-indigo-500"
                    value={editEventForm.location}
                    onChange={e => setEditEventForm({...editEventForm, location: e.target.value})}
                    placeholder="Virtual"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Video call link</label>
                  <input
                    type="url"
                    className="w-full px-4 py-2 rounded-xl border border-slate-200 text-base focus:ring-2 focus:ring-indigo-500"
                    value={editEventForm.meetLink}
                    onChange={e => setEditEventForm({...editEventForm, meetLink: e.target.value})}
                    placeholder="https://meet.google.com/…"
                  />
                </div>
              </div>
              <div className="p-6 border-t border-slate-100 shrink-0">
                <button type="submit" className="w-full bg-indigo-600 text-white py-3 rounded-xl font-bold hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-100">
                  Save Event Changes
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
      {showSubmitModal && (
        <SubmitSongModal
          assignments={[assignment]}
          defaultAssignmentId={assignment.id}
          lockAssignment
          userProfile={currentUser}
          onAdd={(sub) => { onAddSubmission?.(sub); setShowSubmitModal(false); }}
          onClose={() => setShowSubmitModal(false)}
          campers={campers}
          onAddCollaborators={onAddCollaborators}
        />
      )}
    </div>

    <ConfirmModal
      isOpen={confirmClose}
      onConfirm={() => {
        onUpdate?.({ ...assignment, status: 'Closed' });
        setConfirmClose(false);
      }}
      onCancel={() => setConfirmClose(false)}
      title="Close assignment"
      message="Close this assignment? This will prevent new submissions and mark it as archived."
      confirmLabel="Close"
      confirmColor="amber"
    />

    <ConfirmModal
      isOpen={confirmDelete}
      onConfirm={() => {
        onUpdate?.({
          ...assignment,
          deletedAt: new Date().toISOString(),
          deletedBy: currentUser?.email || currentUser?.name || 'Unknown'
        });
        onNavigate('assignments');
        setConfirmDelete(false);
      }}
      onCancel={() => setConfirmDelete(false)}
      title="Delete assignment"
      message="Delete this assignment? It will be hidden but can be restored later."
      confirmLabel="Delete"
      confirmColor="red"
    />
    </>
  );
};

export default AssignmentDetail;
