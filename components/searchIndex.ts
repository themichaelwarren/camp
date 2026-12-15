import type { Assignment, Boca, CamperProfile, Comment, Event, Playlist, Prompt, StatusUpdate, Submission, ViewState } from '../types';
import { getTerm } from '../utils';
import { GO_KEYS, MOD } from './shortcuts';

export type HitKind = 'song' | 'assignment' | 'prompt' | 'camper' | 'semester' | 'event' | 'playlist' | 'comment' | 'page' | 'action';

/** Where a hit leads: a screen (with an id), or an action to run. */
export interface Target { view?: ViewState; id?: string | null; action?: string; submissionId?: string }

export interface Doc {
  kind: HitKind;
  title: string;
  sub?: string;
  target: Target;
  fields: { text: string; weight: number }[];
  date?: string;
  /** Names that count as an exact hit besides the title */
  names?: string[];
}

export interface Hit { kind: HitKind; title: string; sub: string; target: Target; score: number; date?: string }

export interface IndexInput {
  submissions: Submission[];
  assignments: Assignment[];
  prompts: Prompt[];
  campers: CamperProfile[];
  events: Event[];
  playlists: Playlist[];
  comments: Comment[];
  bocas: Boca[];
  statusUpdates: StatusUpdate[];
  semesters: string[];
  /** Lyrics and About text fetched from Google Docs, by submission id */
  lyrics: Record<string, string>;
  about: Record<string, string>;
  /** What this person can open: public visitors see fewer screens */
  canGo: (view: ViewState) => boolean;
  actions: { id: string; title: string; sub?: string; keywords: string }[];
}

/** Lowercase and strip accents so "Étoile" ≈ "etoile". */
const norm = (s: string) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();
const squash = (s: string) => norm(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const clip = (s: string, n = 70) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);

const PAGE_KEYWORDS: Partial<Record<ViewState, string>> = {
  dashboard: 'home dashboard start',
  inbox: 'inbox new unheard',
  submissions: 'songs music tracks submissions',
  favorites: 'favorites favourites hearts liked',
  playlists: 'playlists lists mixes',
  bocas: 'boca best of camp awards stars',
  assignments: 'assignments homework due',
  prompts: 'prompts ideas',
  events: 'events calendar listening party',
  semesters: 'semesters terms seasons',
  campers: 'campers people members',
  feedback: 'feedback bugs ideas report',
  changelog: "what's new updates releases changelog",
  settings: 'settings profile theme account',
};

export function buildIndex(x: IndexInput): Doc[] {
  const docs: Doc[] = [];
  const promptById = new Map(x.prompts.map(p => [p.id, p]));
  const assignmentById = new Map(x.assignments.map(a => [a.id, a]));
  const submissionById = new Map(x.submissions.map(s => [s.id, s]));
  const bocaReasons = new Map<string, string[]>();
  for (const b of x.bocas) if (b.reason) bocaReasons.set(b.submissionId, [...(bocaReasons.get(b.submissionId) ?? []), b.reason]);

  // Pages first: what the sidebar leads to
  for (const g of GO_KEYS) {
    if (!x.canGo(g.view)) continue;
    docs.push({ kind: 'page', title: g.label, sub: `Go to · G then ${g.key.toUpperCase()}`, target: { view: g.view }, fields: [{ text: `${g.label} ${PAGE_KEYWORDS[g.view] ?? ''}`, weight: 10 }] });
  }
  for (const a of x.actions) docs.push({ kind: 'action', title: a.title, sub: a.sub, target: { action: a.id }, fields: [{ text: `${a.title} ${a.keywords}`, weight: 10 }] });

  for (const s of x.submissions) {
    if (s.deletedAt) continue;
    const a = assignmentById.get(s.assignmentId);
    const promptTitles = (a?.promptIds?.length ? a.promptIds : a ? [a.promptId] : []).map(id => promptById.get(id)).filter(Boolean) as Prompt[];
    const tags = promptTitles.flatMap(p => p.tags);
    docs.push({
      kind: 'song',
      title: s.title,
      sub: [s.camperName, a?.title].filter(Boolean).join(' · '),
      target: { view: 'song-detail', id: s.id, submissionId: s.id },
      date: s.updatedAt,
      fields: [
        { text: s.title, weight: 10 },
        { text: s.camperName, weight: 6 },
        { text: `${a?.title ?? ''} ${promptTitles.map(p => p.title).join(' ')} ${tags.join(' ')}`, weight: 4 },
        { text: s.details || '', weight: 3 },
        { text: (bocaReasons.get(s.id) ?? []).join(' '), weight: 3 },
        { text: x.lyrics[s.id] || s.lyrics || '', weight: 2 },
        { text: x.about[s.id] || '', weight: 2 },
        { text: (s.versions ?? []).map(v => `${v.fileName} ${v.notes}`).join(' '), weight: 1 },
      ],
    });
  }

  for (const a of x.assignments) {
    if (a.deletedAt) continue;
    const prompts = (a.promptIds?.length ? a.promptIds : [a.promptId]).map(id => promptById.get(id)).filter(Boolean) as Prompt[];
    docs.push({
      kind: 'assignment',
      title: a.title,
      sub: `Assignment · ${getTerm(a.dueDate)}${a.status === 'Open' ? ' · Open' : ''}`,
      target: { view: 'assignment-detail', id: a.id },
      date: a.dueDate,
      fields: [
        { text: a.title, weight: 10 },
        { text: `${prompts.map(p => p.title).join(' ')} ${prompts.flatMap(p => p.tags).join(' ')}`, weight: 5 },
        { text: getTerm(a.dueDate), weight: 4 },
        { text: a.instructions || '', weight: 3 },
      ],
    });
  }

  for (const p of x.prompts) {
    if (p.deletedAt) continue;
    docs.push({
      kind: 'prompt',
      title: p.title,
      sub: `Prompt${p.tags.length ? ' · ' + p.tags.slice(0, 3).join(', ') : ''}`,
      target: { view: 'prompt-detail', id: p.id },
      date: p.createdAt,
      fields: [{ text: p.title, weight: 10 }, { text: p.tags.join(' '), weight: 6 }, { text: p.description || '', weight: 3 }],
    });
  }

  const latestStatus = new Map<string, StatusUpdate>();
  for (const u of x.statusUpdates) { const cur = latestStatus.get(u.camperEmail); if (!cur || u.timestamp > cur.timestamp) latestStatus.set(u.camperEmail, u); }
  for (const c of x.campers) {
    docs.push({
      kind: 'camper',
      title: c.name,
      sub: ['Camper', c.location, c.intakeSemester].filter(Boolean).join(' · '),
      target: { view: 'camper-detail', id: c.id },
      fields: [
        { text: c.name, weight: 10 },
        { text: `${c.location ?? ''} ${c.intakeSemester ?? ''}`, weight: 4 },
        { text: `${c.status ?? ''} ${latestStatus.get(c.email)?.status ?? ''}`, weight: 3 },
      ],
    });
  }

  for (const sem of x.semesters) docs.push({ kind: 'semester', title: sem, sub: 'Semester', target: { view: 'semester-detail', id: sem }, fields: [{ text: `${sem} semester term`, weight: 10 }] });

  for (const e of x.events) {
    if (e.deletedAt) continue;
    docs.push({
      kind: 'event',
      title: e.title,
      sub: `Event · ${new Date(e.startDateTime).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`,
      target: { view: 'event-detail', id: e.id },
      date: e.startDateTime,
      fields: [{ text: e.title, weight: 10 }, { text: `${e.location ?? ''} ${e.description || ''}`, weight: 3 }, { text: e.attendees.map(a => a.name || '').join(' '), weight: 2 }],
    });
  }

  for (const p of x.playlists) {
    if (p.deletedAt) continue;
    const songs = p.submissionIds.map(id => submissionById.get(id)?.title ?? '').join(' ');
    docs.push({
      kind: 'playlist',
      title: p.title,
      sub: `Playlist · ${p.creatorName} · ${p.submissionIds.length} songs`,
      target: { view: 'playlist-detail', id: p.id },
      date: p.updatedAt,
      fields: [{ text: p.title, weight: 10 }, { text: p.creatorName, weight: 5 }, { text: p.description || '', weight: 3 }, { text: songs, weight: 2 }],
    });
  }

  const viewFor: Record<Comment['entityType'], ViewState> = { song: 'song-detail', prompt: 'prompt-detail', assignment: 'assignment-detail', playlist: 'playlist-detail' };
  const entityTitle = (c: Comment) =>
    c.entityType === 'song' ? submissionById.get(c.entityId)?.title : c.entityType === 'assignment' ? assignmentById.get(c.entityId)?.title : c.entityType === 'prompt' ? promptById.get(c.entityId)?.title : x.playlists.find(p => p.id === c.entityId)?.title;
  for (const c of x.comments) {
    const where = entityTitle(c);
    if (!where) continue;
    docs.push({
      kind: 'comment',
      title: clip(c.text.replace(/\s+/g, ' '), 80),
      sub: `${c.author} on ${where}`,
      target: { view: viewFor[c.entityType], id: c.entityId },
      date: c.timestamp,
      fields: [{ text: c.text, weight: 3 }, { text: c.author, weight: 2 }],
    });
  }
  return docs;
}

function snippet(text: string, q: string): string {
  const flat = text.replace(/\s+/g, ' ');
  const i = norm(flat).indexOf(q);
  if (i < 0) return '';
  const start = Math.max(0, i - 28);
  return (start > 0 ? '…' : '') + flat.slice(start, i + q.length + 56) + (i + q.length + 56 < flat.length ? '…' : '');
}

/** Where `t` starts a word in `hay` (so "our" matches "our song" more strongly than "hour"). */
const atWordStart = (hay: string, t: string) => {
  for (let i = hay.indexOf(t); i >= 0; i = hay.indexOf(t, i + 1)) if (i === 0 || !/[a-z0-9]/.test(hay[i - 1]) || !/[a-z0-9]/.test(t[0])) return true;
  return false;
};

const KIND_ORDER: Record<HitKind, number> = { song: 0, assignment: 1, prompt: 1, camper: 1, playlist: 1, event: 1, semester: 1, page: 2, action: 2, comment: 3 };

/**
 * Every word must match somewhere. A word that starts a word counts in full, one found inside a word counts half;
 * a title that starts with the query or is exactly it ranks higher. Matches in the body (lyrics, instructions,
 * comments) show a snippet of the matching text under the title.
 */
export function search(docs: Doc[], query: string, limit = 50): Hit[] {
  const terms = norm(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  const phrase = squash(query);
  const hits: Hit[] = [];
  for (const d of docs) {
    let score = 0;
    let sub = d.sub ?? '';
    let snip = '';
    let ok = true;
    const hays = d.fields.map(f => norm(f.text));
    for (const t of terms) {
      let best = 0;
      d.fields.forEach((f, i) => {
        if (!hays[i].includes(t)) return;
        best = Math.max(best, atWordStart(hays[i], t) ? f.weight : f.weight / 2);
        if (!snip && f.weight <= 3) snip = snippet(f.text, t);
      });
      if (!best) { ok = false; break; }
      score += best;
    }
    if (!ok) continue;
    if (norm(d.title).startsWith(terms[0])) score += 4;
    if (terms.length > 1 && d.fields.some((f, i) => f.weight >= 5 && atWordStart(squash(f.text), phrase))) score += 5;
    if ([d.title, ...(d.names ?? [])].some(n => squash(n) === phrase)) score += 10;
    if (snip && d.kind !== 'comment') sub = `${d.sub ? d.sub + ' — ' : ''}${snip}`;
    else if (snip && d.kind === 'comment') sub = d.sub ?? '';
    score -= KIND_ORDER[d.kind] * 0.1;
    hits.push({ kind: d.kind, title: d.title, sub, target: d.target, score, date: d.date });
  }
  return hits.sort((a, b) => b.score - a.score || (b.date ?? '').localeCompare(a.date ?? '')).slice(0, limit);
}

/** What shows before anything is typed: the pages and actions. */
export function quickDocs(docs: Doc[], limit = 9): Hit[] {
  return docs.filter(d => d.kind === 'page' || d.kind === 'action').slice(0, limit).map(d => ({ kind: d.kind, title: d.title, sub: d.sub ?? '', target: d.target, score: 0 }));
}

export { MOD };
