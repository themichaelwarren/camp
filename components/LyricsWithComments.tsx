import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { CamperProfile, Comment as CommentType, DocTextSegment } from '../types';
import CommentForm from './CommentForm';
import { postComment, type NewCommentContext, type CommentAnchor } from './commentPosting';
import { useNowPlaying, usePlaybackTime } from './NowPlayingContext';
import { formatTime } from './usePlayback';
import { toast } from './Toast';

/** Where a comment's quote sits in the lyrics text, as character offsets. null when the lyric has changed. */
export const locateQuote = (text: string, quote: string, context = ''): [number, number] | null => {
  if (!quote) return null;
  const hits: number[] = [];
  for (let i = text.indexOf(quote); i !== -1; i = text.indexOf(quote, i + 1)) hits.push(i);
  if (hits.length === 0) return null;
  const withContext = context ? hits.find(i => i >= context.length && text.slice(i - context.length, i) === context) : undefined;
  const at = withContext ?? hits[0];
  return [at, at + quote.length];
};

interface Piece { start: number; end: number; segment: DocTextSegment; ids: string[] }

/** Cut the lyrics at every segment edge and every highlight edge, so each piece has one style and one set of comments. */
export const buildPieces = (segments: DocTextSegment[], ranges: { id: string; start: number; end: number }[]): Piece[] => {
  const cuts = new Set<number>();
  const owners: { start: number; segment: DocTextSegment }[] = [];
  let at = 0;
  for (const seg of segments) { owners.push({ start: at, segment: seg }); cuts.add(at); at += seg.text.length; cuts.add(at); }
  const total = at;
  for (const r of ranges) { cuts.add(Math.max(0, r.start)); cuts.add(Math.min(total, r.end)); }
  const points = [...cuts].sort((a, b) => a - b);
  const pieces: Piece[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b] = [points[i], points[i + 1]];
    if (a === b) continue;
    let owner = owners[0];
    for (const o of owners) { if (o.start <= a) owner = o; else break; }
    pieces.push({ start: a, end: b, segment: owner.segment, ids: ranges.filter(r => r.start < b && r.end > a).map(r => r.id) });
  }
  return pieces;
};

/** Turn a point in the page's selection into a character offset in the lyrics text. */
const offsetFor = (root: HTMLElement, node: Node, offset: number, total: number): number | null => {
  if (!root.contains(node)) return null;
  if (node === root) {
    const child = root.children[offset] as HTMLElement | undefined;
    return child?.dataset.s ? Number(child.dataset.s) : total;
  }
  const el = (node.nodeType === Node.TEXT_NODE ? node.parentElement : (node as Element))?.closest<HTMLElement>('[data-s]');
  if (!el || !root.contains(el)) return null;
  const start = Number(el.dataset.s);
  if (node.nodeType === Node.TEXT_NODE) return start + offset;
  return offset > 0 ? Number(el.dataset.e) : start;
};

const QUOTE_MAX = 400;
const CONTEXT_LEN = 40;
const SHOW_KEY = 'camp-show-comments-while-playing';

interface Props {
  segments: DocTextSegment[];
  comments: CommentType[];
  /** The drive ids of this song's versions, to tell whether the player is on this song */
  versionIds: string[];
  ctx: NewCommentContext;
  campers: CamperProfile[];
  canComment: boolean;
  onPosted: (comment: CommentType) => void;
  onOpenComments: () => void;
  onSeekToComment: (comment: CommentType) => void;
}

const LyricsWithComments: React.FC<Props> = ({ segments, comments, versionIds, ctx, campers, canComment, onPosted, onOpenComments, onSeekToComment }) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const now = useNowPlaying();
  const time = usePlaybackTime();
  const isThisSong = !!now.versionId && versionIds.includes(now.versionId);
  const [showWhilePlaying, setShowWhilePlaying] = useState(() => localStorage.getItem(SHOW_KEY) !== '0');
  const [selection, setSelection] = useState<{ start: number; end: number; x: number; y: number } | null>(null);
  const [draft, setDraft] = useState<{ start: number; end: number; pinTime: number | null } | null>(null);
  const [openIds, setOpenIds] = useState<string[] | null>(null);

  const text = useMemo(() => segments.map(s => s.text).join(''), [segments]);

  // Top-level comments that point at a lyric, placed in the text (replies share their parent's spot)
  const anchored = useMemo(() => comments
    .filter(c => !c.parentId && c.quote)
    .map(c => ({ comment: c, at: locateQuote(text, c.quote!, c.quoteContext) }))
    .filter((x): x is { comment: CommentType; at: [number, number] } => x.at !== null), [comments, text]);
  const lostCount = comments.filter(c => !c.parentId && c.quote).length - anchored.length;
  const pieces = useMemo(() => buildPieces(segments, anchored.map(a => ({ id: a.comment.id, start: a.at[0], end: a.at[1] }))), [segments, anchored]);
  const byId = useMemo(() => new Map(comments.map(c => [c.id, c])), [comments]);

  // Comments pinned to a moment, in order, for showing them as the song plays
  const timed = useMemo(() => comments.filter(c => !c.parentId && c.songTime !== undefined && (!c.versionId || versionIds.includes(c.versionId))).sort((a, b) => a.songTime! - b.songTime!), [comments, versionIds]);
  const LINGER = 9; // seconds a comment stays up after its moment
  const live = isThisSong && showWhilePlaying ? timed.filter(c => time >= c.songTime! && time < c.songTime! + LINGER) : [];
  const liveIds = new Set(live.map(c => c.id));

  // Offer "Comment" when lyrics are selected
  useEffect(() => {
    if (!canComment) return;
    const onChange = () => {
      const root = rootRef.current;
      const sel = window.getSelection();
      if (!root || !sel || sel.isCollapsed || sel.rangeCount === 0) { setSelection(null); return; }
      let a = offsetFor(root, sel.anchorNode!, sel.anchorOffset, text.length);
      let b = offsetFor(root, sel.focusNode!, sel.focusOffset, text.length);
      if (a === null || b === null) { setSelection(null); return; }
      if (a > b) [a, b] = [b, a];
      while (a < b && /\s/.test(text[a])) a++;
      while (b > a && /\s/.test(text[b - 1])) b--;
      b = Math.min(b, a + QUOTE_MAX);
      if (b <= a) { setSelection(null); return; }
      const rect = sel.getRangeAt(0).getBoundingClientRect();
      setSelection({ start: a, end: b, x: rect.left + rect.width / 2, y: rect.bottom });
    };
    document.addEventListener('selectionchange', onChange);
    return () => document.removeEventListener('selectionchange', onChange);
  }, [canComment, text]);

  const startDraft = () => {
    if (!selection) return;
    setDraft({ start: selection.start, end: selection.end, pinTime: isThisSong ? now.getTime() : null });
    setOpenIds(null);
    setSelection(null);
  };

  const submit = async (body: string, mentions?: string[]) => {
    if (!draft) return;
    const anchor: CommentAnchor = {
      quote: text.slice(draft.start, draft.end),
      quoteContext: text.slice(Math.max(0, draft.start - CONTEXT_LEN), draft.start),
    };
    if (draft.pinTime !== null) {
      anchor.songTime = draft.pinTime;
      anchor.versionId = now.versionId;
    }
    const created = await postComment(ctx, body, mentions, anchor);
    onPosted(created);
    toast('Comment added');
    setDraft(null);
    window.getSelection()?.removeAllRanges();
  };

  const piecesEl = pieces.map(p => {
    const raw = text.slice(p.start, p.end);
    if (raw === '\n') return <br key={p.start} data-s={p.start} data-e={p.end} />;
    const { bold, italic } = p.segment;
    const inner = bold && italic ? <strong><em>{raw}</em></strong> : bold ? <strong>{raw}</strong> : italic ? <em>{raw}</em> : raw;
    if (p.ids.length === 0) return <span key={p.start} data-s={p.start} data-e={p.end}>{inner}</span>;
    const active = p.ids.some(id => liveIds.has(id));
    return (
      <span
        key={p.start}
        data-s={p.start}
        data-e={p.end}
        role="button"
        tabIndex={0}
        title={`${p.ids.length} comment${p.ids.length === 1 ? '' : 's'}`}
        onClick={() => { if (window.getSelection()?.isCollapsed !== false) { setOpenIds(p.ids); setDraft(null); } }}
        onKeyDown={e => { if (e.key === 'Enter') { setOpenIds(p.ids); setDraft(null); } }}
        className={`cursor-pointer rounded-[3px] px-[1px] -mx-[1px] border-b-2 transition-colors ${active ? 'bg-amber-300/80 border-amber-500' : 'bg-amber-200/50 border-amber-300 hover:bg-amber-200/90'}`}
      >{inner}</span>
    );
  });

  const popover = (node: React.ReactNode) => createPortal(
    <div className="fixed z-[65] bottom-24 lg:bottom-6 left-1/2 -translate-x-1/2 w-[min(92vw,26rem)] rounded-2xl bg-white border border-slate-200 shadow-2xl p-4 font-sans">{node}</div>,
    document.body,
  );

  const quoteBlock = (q: string) => <blockquote className="border-l-[3px] border-amber-300 bg-amber-50/70 rounded-r-lg pl-3 pr-2 py-1.5 font-serif text-sm text-slate-600 italic whitespace-pre-wrap break-words max-h-28 overflow-y-auto">{q}</blockquote>;

  return (
    <div>
      <div className="flex items-center justify-between gap-3 flex-wrap mb-3 font-sans text-xs text-slate-400">
        <span>
          {canComment ? <><i className="fa-solid fa-highlighter mr-1.5"></i>Select some lyrics to comment on them.</> : 'Sign in to comment on lyrics.'}
          {lostCount > 0 && <span className="ml-2 text-amber-600" title="The lyrics were edited, so these comments can't be placed on a line. They are still in the Comments tab.">{lostCount} comment{lostCount === 1 ? '' : 's'} on lyrics that changed</span>}
        </span>
        {timed.length > 0 && (
          <label className="flex items-center gap-2 cursor-pointer select-none text-slate-500">
            <input type="checkbox" checked={showWhilePlaying} onChange={e => { setShowWhilePlaying(e.target.checked); localStorage.setItem(SHOW_KEY, e.target.checked ? '1' : '0'); }} className="rounded border-slate-300 text-indigo-600" />
            Show comments as the song plays
          </label>
        )}
      </div>

      {/* Comments appearing at their moment in the song, floating at the corner of the lyrics */}
      {live.length > 0 && (
        <div className="sticky top-20 h-0 z-20 font-sans" aria-live="polite">
          <div className="absolute right-0 top-0 w-64 sm:w-72 space-y-2">
            {live.slice(-3).map(c => (
              <button key={c.id} onClick={() => { setOpenIds([c.id]); setDraft(null); }} className="block w-full text-left rounded-2xl bg-white/95 backdrop-blur border border-amber-200 shadow-lg px-3 py-2 animate-in fade-in slide-in-from-bottom-2 duration-300">
                <span className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500"><i className="fa-solid fa-comment text-amber-500 text-[10px]"></i>{c.author}<span className="text-indigo-500">{formatTime(c.songTime!)}</span></span>
                <span className="block text-sm text-slate-700 line-clamp-3 break-words">{c.text}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div ref={rootRef} className="text-lg text-slate-800 leading-relaxed max-w-xl whitespace-pre-wrap selection:bg-amber-200">{piecesEl}</div>

      {selection && !draft && createPortal(
        <button
          onMouseDown={e => e.preventDefault()}
          onTouchStart={e => e.preventDefault()}
          onClick={startDraft}
          style={{ left: Math.min(Math.max(selection.x, 70), window.innerWidth - 70), top: selection.y + 10 }}
          className="fixed z-[66] -translate-x-1/2 inline-flex items-center gap-1.5 rounded-full bg-slate-900 text-white text-xs font-bold px-3.5 py-2 shadow-xl hover:bg-slate-700 font-sans"
        ><i className="fa-solid fa-comment-medical"></i>Comment</button>,
        document.body,
      )}

      {draft && popover(
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold text-slate-800">Comment on this lyric</h4>
            <button onClick={() => setDraft(null)} className="w-7 h-7 rounded-full text-slate-400 hover:bg-slate-100" aria-label="Close"><i className="fa-solid fa-xmark"></i></button>
          </div>
          {quoteBlock(text.slice(draft.start, draft.end))}
          {isThisSong && (
            <label className="flex items-center gap-2 text-xs text-slate-500 cursor-pointer select-none w-fit">
              <input type="checkbox" checked={draft.pinTime !== null} onChange={e => setDraft({ ...draft, pinTime: e.target.checked ? now.getTime() : null })} className="rounded border-slate-300 text-indigo-600" />
              <i className="fa-solid fa-clock text-[10px] text-slate-400"></i>
              {draft.pinTime !== null ? `Pinned to ${formatTime(draft.pinTime)} in the song` : 'Pin to where the song is now'}
            </label>
          )}
          <CommentForm onSubmit={submit} onCancel={() => setDraft(null)} campers={campers} autoFocus placeholder="What do you think of this line?" />
        </div>
      )}

      {openIds && !draft && popover(
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold text-slate-800">{openIds.length === 1 ? 'Comment' : `${openIds.length} comments`} on this lyric</h4>
            <button onClick={() => setOpenIds(null)} className="w-7 h-7 rounded-full text-slate-400 hover:bg-slate-100" aria-label="Close"><i className="fa-solid fa-xmark"></i></button>
          </div>
          <div className="space-y-3 max-h-[50vh] overflow-y-auto">
            {openIds.map(id => byId.get(id)).filter((c): c is CommentType => !!c).map(c => {
              const replies = comments.filter(r => r.parentId === c.id).length;
              return (
                <div key={c.id} className="space-y-1.5">
                  {quoteBlock(c.quote || '')}
                  <p className="text-xs text-slate-500 flex items-center gap-2 flex-wrap"><span className="font-bold text-slate-700">{c.author}</span>
                    {c.songTime !== undefined && <button onClick={() => onSeekToComment(c)} className="inline-flex items-center gap-1 font-bold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 rounded-full px-2 py-0.5"><i className="fa-solid fa-play text-[8px]"></i>{formatTime(c.songTime)}</button>}
                  </p>
                  <p className="text-sm text-slate-700 whitespace-pre-wrap break-words">{c.text}</p>
                  <button onClick={() => { setOpenIds(null); onOpenComments(); }} className="text-xs font-bold text-indigo-600 hover:underline">{replies > 0 ? `${replies} repl${replies === 1 ? 'y' : 'ies'} · ` : ''}Open in Comments</button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default LyricsWithComments;
