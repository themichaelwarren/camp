import { Assignment, Event as CampEvent, PromptStatus, Submission, SongVersion, Collaboration, CollaboratorRole, PlayableTrack, CamperProfile, Playlist } from './types';

export function isSubmissionVisible(
  sub: Submission,
  currentUserEmail: string,
  collaborations: Collaboration[]
): boolean {
  if (sub.deletedAt) return false;
  if (sub.status === 'public') return true;
  if (!currentUserEmail) return false; // Public visitors only see 'public' songs
  if (!sub.status || sub.status === 'shared') return true; // All logged-in users see 'shared'
  if (sub.camperId === currentUserEmail) return true;
  return collaborations.some(c => c.submissionId === sub.id && c.camperId === currentUserEmail);
}

export function isPlaylistVisible(
  playlist: Playlist,
  currentUserEmail: string,
  submissions: Submission[]
): boolean {
  if (playlist.deletedAt) return false;
  if (playlist.creatorEmail === currentUserEmail) return true;
  if (!playlist.status || playlist.status === 'private') return false;
  if (playlist.status === 'shared') return !!currentUserEmail; // logged-in campers only
  if (playlist.status === 'public') {
    // Public only if all songs in the playlist are also public
    const playlistSongs = playlist.submissionIds.map(entry => submissions.find(s => s.id === parsePlaylistEntry(entry).submissionId)).filter(Boolean) as Submission[];
    return playlistSongs.length > 0 && playlistSongs.every(s => s.status === 'public');
  }
  return false;
}

/**
 * Semesters follow the meteorological seasons: Winter Dec-Feb, Spring Mar-May, Summer Jun-Aug, Fall Sep-Nov.
 * December belongs to the NEXT year's Winter (Dec 2026 is "Winter 2027"), so one winter never splits across two labels.
 */
export function getTerm(dateStr: string): string {
  const d = new Date(dateStr + (dateStr.includes('T') ? '' : 'T00:00:00'));
  const m = d.getMonth();
  const y = d.getFullYear();
  if (m === 11) return `Winter ${y + 1}`;
  const season = m < 2 ? 'Winter' : m < 5 ? 'Spring' : m < 8 ? 'Summer' : 'Fall';
  return `${season} ${y}`;
}

const SEASON_ORDER: Record<string, number> = { Winter: 0, Spring: 1, Summer: 2, Fall: 3 };

export function getTermSortKey(term: string): number {
  const [season, year] = term.split(' ');
  return parseInt(year) * 10 + (SEASON_ORDER[season] ?? 0);
}

/** True when a camper has joined by the end of `term`, for terms up to the current one. Campers with no intake semester are not counted. */
export function isEnrolledInTerm(intakeSemester: string | undefined, term: string): boolean {
  if (!intakeSemester) return false;
  const key = getTermSortKey(term);
  return getTermSortKey(intakeSemester) <= key && key <= getTermSortKey(getTerm(new Date().toISOString()));
}

export function isCurrentOrFutureTerm(term: string): boolean {
  return getTermSortKey(term) >= getTermSortKey(getTerm(new Date().toISOString()));
}

/** Open assignments always accept songs; closed ones only while their semester is current. */
export function isAcceptingSubmissions(assignment: Assignment): boolean {
  return assignment.status === 'Open' || isCurrentOrFutureTerm(getTerm(assignment.dueDate));
}

const LATE_GRACE_DAYS = 7;

/** True when the song's first upload came more than a week after the end of the due date (viewer's local time). */
export function isLateSubmission(sub: Submission, assignment?: Assignment): boolean {
  if (!assignment?.dueDate) return false;
  const uploadTimes = sub.versions.map(v => new Date(v.timestamp).getTime()).filter(t => !isNaN(t));
  if (uploadTimes.length === 0) return false;
  const due = new Date(assignment.dueDate + (assignment.dueDate.includes('T') ? '' : 'T23:59:59'));
  due.setDate(due.getDate() + LATE_GRACE_DAYS);
  return Math.min(...uploadTimes) > due.getTime();
}

export type Tone = 'blue' | 'green' | 'purple' | 'amber' | 'rose' | 'orange' | 'slate';

export function getSeasonStyle(term: string): { bg: string; text: string; icon: string; tone: Tone } {
  const season = term.split(' ')[0];
  switch (season) {
    case 'Winter': return { bg: 'bg-sky-100', text: 'text-sky-700', icon: 'fa-snowflake', tone: 'blue' };
    case 'Spring': return { bg: 'bg-emerald-100', text: 'text-emerald-700', icon: 'fa-leaf', tone: 'green' };
    case 'Summer': return { bg: 'bg-amber-100', text: 'text-amber-700', icon: 'fa-sun', tone: 'amber' };
    case 'Fall':   return { bg: 'bg-orange-100', text: 'text-orange-700', icon: 'fa-wind', tone: 'orange' };
    default:       return { bg: 'bg-slate-100', text: 'text-slate-600', icon: 'fa-calendar', tone: 'slate' };
  }
}

export function getPromptStatus(promptId: string, assignments: Assignment[]): PromptStatus {
  const relevant = assignments.filter(
    a => !a.deletedAt && (a.promptIds?.includes(promptId) || a.promptId === promptId)
  );
  if (relevant.length === 0) return PromptStatus.UNUSED;
  if (relevant.some(a => a.status === 'Open')) return PromptStatus.ACTIVE;
  return PromptStatus.CLOSED;
}

export function getPromptStatusStyle(status: PromptStatus): string {
  switch (status) {
    case PromptStatus.ACTIVE: return 'bg-green-100 text-green-700';
    case PromptStatus.CLOSED: return 'bg-slate-100 text-slate-600';
    case PromptStatus.UNUSED:
    default: return 'bg-amber-100 text-amber-700';
  }
}

export type DateFormat = 'system' | 'yyyy-mm-dd' | 'mm/dd/yyyy' | 'dd/mm/yyyy' | 'short';

export function formatDate(input: string | Date, format: DateFormat): string {
  const date = typeof input === 'string' ? new Date(input.includes('T') ? input : input + 'T00:00:00') : input;
  if (isNaN(date.getTime())) return String(input);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  switch (format) {
    case 'yyyy-mm-dd': return `${y}-${m}-${d}`;
    case 'mm/dd/yyyy': return `${m}/${d}/${y}`;
    case 'dd/mm/yyyy': return `${d}/${m}/${y}`;
    case 'short': return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    case 'system': default: return date.toLocaleDateString();
  }
}

export interface ArtistSegment {
  name: string;
  camperId: string;
  role: CollaboratorRole;
}

export function getDisplayArtist(submission: Submission, collaborations: Collaboration[]): string {
  const collabs = collaborations.filter(c => c.submissionId === submission.id);
  if (collabs.length === 0) return submission.camperName;

  const primaries: string[] = [submission.camperName];
  const featured: string[] = [];
  const producers: string[] = [];

  for (const c of collabs) {
    const role = c.role || 'collaborator';
    if (role === 'collaborator') primaries.push(c.camperName);
    else if (role === 'featured') featured.push(c.camperName);
    else if (role === 'producer') producers.push(c.camperName);
  }

  let result = primaries.join(' & ');
  if (featured.length > 0) result += ' ft. ' + featured.join(' & ');
  if (producers.length > 0) result += ' (prod. ' + producers.join(' & ') + ')';
  return result;
}

export function getArtistSegments(submission: Submission, collaborations: Collaboration[]): ArtistSegment[] {
  const segments: ArtistSegment[] = [{
    name: submission.camperName,
    camperId: submission.camperId,
    role: '' as CollaboratorRole
  }];
  const collabs = collaborations.filter(c => c.submissionId === submission.id);
  for (const c of collabs) {
    segments.push({ name: c.camperName, camperId: c.camperId, role: c.role });
  }
  return segments;
}

export function getPrimaryVersion(sub: Submission): SongVersion | null {
  if (!sub.versions?.length) return null;
  if (sub.primaryVersionId) {
    const found = sub.versions.find(v => v.id === sub.primaryVersionId);
    if (found) return found;
  }
  return sub.versions[0];
}

export function parsePlaylistEntry(entry: string): { submissionId: string; versionId?: string } {
  const idx = entry.indexOf(':');
  if (idx === -1) return { submissionId: entry };
  return { submissionId: entry.substring(0, idx), versionId: entry.substring(idx + 1) };
}

export function getGridStyle(gridSize: 3 | 4 | 5): { gridTemplateColumns: string } {
  const minWidths: Record<3 | 4 | 5, number> = { 3: 280, 4: 240, 5: 200 };
  const gaps = gridSize - 1;
  return {
    gridTemplateColumns: `repeat(auto-fill, minmax(max(calc((100% - ${gaps}rem) / ${gridSize}), ${minWidths[gridSize]}px), 1fr))`,
  };
}

export function trackFromSubmission(sub: Submission, collaborations: Collaboration[]): PlayableTrack | null {
  const primary = getPrimaryVersion(sub);
  if (!primary) return null;
  return {
    versionId: primary.id,
    title: sub.title,
    artist: getDisplayArtist(sub, collaborations),
    camperId: sub.camperId,
    submissionId: sub.id,
    artworkFileId: sub.artworkFileId,
    artworkUrl: sub.artworkUrl
  };
}

export type MentionSegment = { type: 'text'; value: string } | { type: 'mention'; value: string; email?: string };

// Fisher-Yates shuffle — unbiased random permutation
export function fisherYatesShuffle<T>(array: T[]): T[] {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// Smart shuffle: maximally spaces out songs by the same artist/camper
export function smartShuffle(tracks: PlayableTrack[]): PlayableTrack[] {
  if (tracks.length <= 2) return fisherYatesShuffle(tracks);

  const getKey = (t: PlayableTrack) => t.camperId || t.artist;

  const byArtist = new Map<string, PlayableTrack[]>();
  for (const t of tracks) {
    const key = getKey(t);
    if (!byArtist.has(key)) byArtist.set(key, []);
    byArtist.get(key)!.push(t);
  }
  for (const [, group] of byArtist) {
    const shuffled = fisherYatesShuffle(group);
    group.length = 0;
    group.push(...shuffled);
  }

  const result: PlayableTrack[] = [];
  const buckets = [...byArtist.entries()].map(([key, tracks]) => ({ key, tracks: [...tracks] }));

  while (buckets.some(b => b.tracks.length > 0)) {
    const lastKey = result.length > 0 ? getKey(result[result.length - 1]) : null;
    const available = buckets.filter(b => b.tracks.length > 0);
    const preferred = available.filter(b => b.key !== lastKey);
    const candidates = preferred.length > 0 ? preferred : available;

    const maxCount = Math.max(...candidates.map(b => b.tracks.length));
    const top = candidates.filter(b => b.tracks.length === maxCount);
    const chosen = top[Math.floor(Math.random() * top.length)];
    result.push(chosen.tracks.shift()!);
  }

  return result;
}

export function parseMentions(text: string, campers: CamperProfile[]): MentionSegment[] {
  const names = campers.map(c => c.name).filter(Boolean).sort((a, b) => b.length - a.length);
  if (names.length === 0) return [{ type: 'text', value: text }];

  const escaped = names.map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const pattern = new RegExp(`@(${escaped.join('|')})(?=\\s|$|[.,!?;:)]|\\n)`, 'g');

  const segments: MentionSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) segments.push({ type: 'text', value: text.slice(lastIndex, match.index) });
    const name = match[1];
    const camper = campers.find(c => c.name === name);
    segments.push({ type: 'mention', value: name, email: camper?.email });
    lastIndex = pattern.lastIndex;
  }
  if (lastIndex < text.length) segments.push({ type: 'text', value: text.slice(lastIndex) });
  return segments;
}

// --- Add-to-calendar links (Camp no longer writes to anyone's Google Calendar) ---

const toCalendarStamp = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

const calendarDetails = (event: CampEvent) =>
  [event.description, event.meetLink && `Join: ${event.meetLink}`].filter(Boolean).join('\n\n');

/** Opens Google Calendar's "new event" page pre-filled with this event. */
export function googleCalendarUrl(event: CampEvent): string {
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: event.title,
    dates: `${toCalendarStamp(event.startDateTime)}/${toCalendarStamp(event.endDateTime)}`,
    details: calendarDetails(event),
    location: event.meetLink || event.location || '',
  });
  return `https://calendar.google.com/calendar/render?${params}`;
}

const icsText = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

// RFC 5545: lines longer than 75 octets continue on the next line after a space
const foldIcsLine = (line: string) => line.length <= 74 ? line : line.match(/.{1,74}/g)!.join('\r\n ');

/** An .ics file for Apple Calendar, Outlook and others. */
export function eventToIcs(event: CampEvent): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Camp//Events//EN',
    'BEGIN:VEVENT',
    `UID:${event.id}@camp.themichaelwarren.com`,
    `DTSTAMP:${toCalendarStamp(new Date().toISOString())}`,
    `DTSTART:${toCalendarStamp(event.startDateTime)}`,
    `DTEND:${toCalendarStamp(event.endDateTime)}`,
    `SUMMARY:${icsText(event.title)}`,
    `DESCRIPTION:${icsText(calendarDetails(event))}`,
    `LOCATION:${icsText(event.meetLink || event.location || '')}`,
    ...(event.meetLink ? [`URL:${event.meetLink}`] : []),
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.map(foldIcsLine).join('\r\n') + '\r\n';
}

export function downloadIcs(event: CampEvent): void {
  const url = URL.createObjectURL(new Blob([eventToIcs(event)], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slugifyFileName(event.title) || 'camp-event'}.ics`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const slugifyFileName = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** An ISO time as a datetime-local input value, in the viewer's own time zone. */
export function toDateTimeLocalValue(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Signed-out visitors get pseudonyms instead of email addresses (worker/lib/privacy.ts); never show those. */
export const isHiddenEmail = (email?: string) => !!email && email.endsWith('@hidden.invalid');
export const visibleEmail = (email?: string) => (isHiddenEmail(email) ? '' : email || '');


/**
 * Shrink a picked image before uploading it: covers are shown at most a few hundred pixels wide,
 * so a multi-megabyte original only makes the upload and every later load slow.
 * Returns the original file when it is already small, or when the browser can't decode it.
 */
export const shrinkImageForUpload = async (file: File, maxSide = 1400): Promise<File> => {
  if (!file.type.startsWith('image/') || file.type === 'image/gif' || file.type === 'image/svg+xml') return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size <= 600 * 1024) { bitmap.close(); return file; }
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) { bitmap.close(); return file; }
    ctx.fillStyle = '#ffffff'; // JPEG has no transparency
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.86));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch {
    return file;
  }
};
