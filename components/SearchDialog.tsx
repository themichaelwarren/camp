import React, { useEffect, useMemo, useRef, useState } from 'react';
import IconTile from './IconTile';
import type { Tone } from '../utils';
import { Doc, Hit, HitKind, quickDocs, search } from './searchIndex';

const KIND: Record<HitKind, { icon: string; tone: Tone; label: string }> = {
  song: { icon: 'fa-music', tone: 'orange', label: 'Song' },
  assignment: { icon: 'fa-list-check', tone: 'blue', label: 'Assignment' },
  prompt: { icon: 'fa-lightbulb', tone: 'amber', label: 'Prompt' },
  camper: { icon: 'fa-user', tone: 'green', label: 'Camper' },
  semester: { icon: 'fa-book-open', tone: 'purple', label: 'Semester' },
  event: { icon: 'fa-calendar-days', tone: 'rose', label: 'Event' },
  playlist: { icon: 'fa-list-music', tone: 'purple', label: 'Playlist' },
  comment: { icon: 'fa-comment', tone: 'slate', label: 'Comment' },
  page: { icon: 'fa-arrow-right', tone: 'slate', label: 'Go to' },
  action: { icon: 'fa-bolt', tone: 'amber', label: 'Action' },
};

/** Wrap the matching words in <mark>. */
const highlight = (text: string, terms: string[]) => {
  if (!terms.length || !text) return text;
  const re = new RegExp(`(${terms.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'ig');
  return text.split(re).map((part, i) => (i % 2 === 1 ? <mark key={i} className="bg-amber-200/70 text-inherit rounded-sm px-0.5">{part}</mark> : part));
};

interface Props {
  open: boolean;
  onClose: () => void;
  docs: Doc[];
  /** Lyrics and About text still being read from Google Docs */
  progress: { done: number; total: number };
  onOpenHit: (hit: Hit, opts: { play?: boolean }) => void;
}

const SearchDialog: React.FC<Props> = ({ open, onClose, docs, progress, onOpenHit }) => {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const lastPointer = useRef<string | null>(null);
  const hits = useMemo(() => (q.trim() ? search(docs, q) : quickDocs(docs)), [docs, q]);
  const terms = useMemo(() => q.toLowerCase().split(/\s+/).filter(Boolean), [q]);

  useEffect(() => { if (open) { setSel(0); setTimeout(() => input.current?.select(), 0); } }, [open]);
  useEffect(() => setSel(0), [q]);
  useEffect(() => { list.current?.querySelector('[data-sel="true"]')?.scrollIntoView({ block: 'nearest' }); }, [sel, hits]);
  if (!open) return null;

  const go = (i: number, play = false) => { const h = hits[i]; if (!h) return; onClose(); onOpenHit(h, { play }); };
  // Hover picks a result only when the mouse really moves: results appearing under a still cursor must not steal the highlight
  const hover = (e: React.MouseEvent, i: number) => {
    const at = `${e.clientX},${e.clientY}`;
    const moved = lastPointer.current !== null && lastPointer.current !== at;
    lastPointer.current = at;
    if (moved && i !== sel) setSel(i);
  };
  const indexing = progress.total > 0 && progress.done < progress.total;

  return (
    <div data-camp-dialog className="fixed inset-0 z-[90] bg-black/40 backdrop-blur-[2px] flex items-start justify-center p-4 pt-[10vh]" onMouseDown={onClose}>
      <div role="dialog" aria-label="Search" onMouseDown={e => e.stopPropagation()} className="w-full max-w-2xl bg-white border border-slate-200 rounded-[28px] shadow-2xl overflow-hidden flex flex-col max-h-[78vh]">
        <div className="flex items-center gap-3 px-5 py-4 border-b border-slate-100">
          <i className="fa-solid fa-magnifying-glass text-slate-400"></i>
          <input
            ref={input}
            autoFocus
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder="Search songs, lyrics, campers, prompts, comments…"
            aria-label="Search"
            className="flex-1 min-w-0 bg-transparent outline-none text-base text-slate-800 placeholder:text-slate-400"
            onKeyDown={e => {
              if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); }
              else if (e.key === 'ArrowDown') { e.preventDefault(); setSel(s => Math.min(s + 1, hits.length - 1)); }
              else if (e.key === 'ArrowUp') { e.preventDefault(); setSel(s => Math.max(s - 1, 0)); }
              else if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); go(sel, e.metaKey || e.ctrlKey); }
            }}
          />
          {q && <button onClick={() => { setQ(''); input.current?.focus(); }} aria-label="Clear" title="Clear" className="w-6 h-6 rounded-full text-slate-400 hover:bg-slate-100 flex items-center justify-center"><i className="fa-solid fa-xmark text-xs"></i></button>}
          <kbd className="hidden sm:block font-mono text-[10px] px-1.5 py-0.5 rounded-md border border-slate-200 text-slate-400">esc</kbd>
        </div>
        <ol ref={list} className="overflow-y-auto p-2 flex-1">
          {q.trim() && hits.length === 0 && (
            <li className="px-4 py-8 text-center text-sm text-slate-500">
              Nothing matches “{q.trim()}”.{indexing && <span className="block text-xs text-slate-400 mt-1">Still reading lyrics ({progress.done}/{progress.total}), so try again in a moment.</span>}
            </li>
          )}
          {!q.trim() && <li className="px-4 pt-1 pb-2 text-[10px] font-bold uppercase tracking-widest text-slate-400">Jump to</li>}
          {hits.map((h, i) => {
            const k = KIND[h.kind];
            return (
              <li
                key={`${h.kind}:${h.target.view ?? ''}:${h.target.id ?? ''}:${h.target.action ?? ''}:${i}`}
                data-sel={i === sel}
                onMouseMove={e => hover(e, i)}
                onClick={() => go(i)}
                className={`flex items-center gap-3 px-3 py-2 rounded-2xl cursor-pointer ${i === sel ? 'bg-slate-100' : ''}`}
              >
                <IconTile icon={k.icon} tone={k.tone} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-slate-800 truncate">{highlight(h.title, terms)}</span>
                  {h.sub && <span className="block text-xs text-slate-500 truncate">{highlight(h.sub, terms)}</span>}
                </span>
                {h.kind === 'song' && i === sel && <span className="hidden sm:flex items-center gap-1 text-[10px] text-slate-400 shrink-0"><kbd className="font-mono px-1 rounded border border-slate-200">⌘⏎</kbd> play</span>}
                <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400 shrink-0">{k.label}</span>
              </li>
            );
          })}
        </ol>
        <div className="flex items-center gap-4 px-5 py-2.5 border-t border-slate-100 text-[11px] text-slate-400">
          <span><kbd className="font-mono">↑↓</kbd> move</span>
          <span><kbd className="font-mono">⏎</kbd> open</span>
          <span><kbd className="font-mono">esc</kbd> close</span>
          {indexing && <span className="ml-auto flex items-center gap-1.5"><i className="fa-solid fa-spinner fa-spin"></i>Reading lyrics {progress.done}/{progress.total}</span>}
          {!indexing && q.trim() && hits.length > 0 && <span className="ml-auto">{hits.length} result{hits.length === 1 ? '' : 's'}</span>}
        </div>
      </div>
    </div>
  );
};

export default SearchDialog;
