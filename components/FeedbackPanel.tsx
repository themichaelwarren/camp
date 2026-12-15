import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ViewState } from '../types';
import IconTile from './IconTile';
import ReleaseList, { formatReleaseDate } from './ReleaseList';
import { releaseFixing, useWhatsNew } from './releases';
import { isComposingKey, parseScreen, screenKey, screenLabel, stripFeedbackMeta, submittedByOf, timeAgo, useFeedbackIssues } from './feedbackShared';
import { POINTER_SKIP, PickedElement, describeElement, flashElement, parseElement, pickable } from './pagePointer';

type Scope = 'here' | 'all';
type StateFilter = 'open' | 'fixed' | 'all';

interface FeedbackPanelProps {
  open: boolean;
  onClose: () => void;
  view: ViewState;
  selectedId: string | null;
  userName?: string;
  upvotedIssueNumbers: number[];
  upvoteCounts: Record<number, number>;
  onUpvote: (issueNumber: number) => void;
  onSubmit: (data: { type: 'bug' | 'feature'; title: string; body: string; screen?: string; element?: string }) => Promise<unknown>;
  onLoadUpvoteCounts: () => void;
  onOpenFullPage: () => void;
}

const FeedbackPanel: React.FC<FeedbackPanelProps> = ({ open, onClose, view, selectedId, userName, upvotedIssueNumbers, upvoteCounts, onUpvote, onSubmit, onLoadUpvoteCounts, onOpenFullPage }) => {
  const { issues, loading, reload } = useFeedbackIssues();
  const [scope, setScope] = useState<Scope>('here');
  const [stateFilter, setStateFilter] = useState<StateFilter>('open');
  const [type, setType] = useState<'bug' | 'feature'>('bug');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [attach, setAttach] = useState(true);
  const [sending, setSending] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<PickedElement | null>(null);
  const [tab, setTab] = useState<'feedback' | 'new'>('feedback');
  const { unseen, markSeen } = useWhatsNew();
  const titleRef = useRef<HTMLInputElement>(null);

  const here = screenKey(view, selectedId);
  const canAttach = view !== 'feedback';

  useEffect(() => {
    if (!open) { setPicking(false); return; }
    onLoadUpvoteCounts();
    reload();
    setTimeout(() => titleRef.current?.focus(), 50);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // Looking at What's new counts as having seen it; leaving the form ends any pointing
  useEffect(() => { if (open && tab === 'new') markSeen(); }, [open, tab, markSeen]);
  useEffect(() => { if (tab !== 'feedback') setPicking(false); }, [tab]);

  // The pointer picks an element of the page and never lets the click through to it
  useEffect(() => {
    if (!picking) return;
    const box = document.createElement('div');
    box.setAttribute('data-camp-pointer', '');
    Object.assign(box.style, { position: 'fixed', zIndex: '50000', pointerEvents: 'none', display: 'none', border: '2px solid var(--accent)', borderRadius: '8px', background: 'color-mix(in srgb, var(--accent) 14%, transparent)' });
    document.body.appendChild(box);
    const prevCursor = document.body.style.cursor;
    document.body.style.cursor = 'crosshair';

    const inPanel = (e: Event) => (e.target as Element | null)?.closest?.(POINTER_SKIP);
    const move = (e: MouseEvent) => {
      const el = pickable(e.target);
      if (!el) { box.style.display = 'none'; return; }
      const r = el.getBoundingClientRect();
      Object.assign(box.style, { display: 'block', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    };
    const block = (e: Event) => { if (inPanel(e)) return; e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); };
    const click = (e: MouseEvent) => {
      const el = pickable(e.target);
      if (!el) return;
      block(e);
      setPicked(describeElement(el));
      setPicking(false);
      setTimeout(() => titleRef.current?.focus(), 50);
    };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setPicking(false); } };

    document.addEventListener('mousemove', move, true);
    document.addEventListener('click', click, true);
    document.addEventListener('mousedown', block, true);
    document.addEventListener('pointerdown', block, true);
    document.addEventListener('keydown', key, true);
    return () => {
      document.removeEventListener('mousemove', move, true);
      document.removeEventListener('click', click, true);
      document.removeEventListener('mousedown', block, true);
      document.removeEventListener('pointerdown', block, true);
      document.removeEventListener('keydown', key, true);
      document.body.style.cursor = prevCursor;
      box.remove();
    };
  }, [picking]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.isComposing && e.keyCode !== 229) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const rows = useMemo(() => {
    let list = issues.map(i => ({ issue: i, screen: parseScreen(i.body), element: parseElement(i.body) }));
    if (scope === 'here') list = list.filter(r => r.screen === here);
    if (stateFilter === 'open') list = list.filter(r => r.issue.state === 'open');
    if (stateFilter === 'fixed') list = list.filter(r => r.issue.state === 'closed');
    return list.sort((a, b) => (upvoteCounts[b.issue.number] || 0) - (upvoteCounts[a.issue.number] || 0)
      || new Date(b.issue.created_at).getTime() - new Date(a.issue.created_at).getTime());
  }, [issues, scope, stateFilter, here, upvoteCounts]);

  const hereCount = useMemo(() => issues.filter(i => i.state === 'open' && parseScreen(i.body) === here).length, [issues, here]);

  const submit = async () => {
    if (!title.trim() || sending) return;
    setSending(true);
    setNote(null);
    try {
      await onSubmit({ type, title: title.trim(), body: body.trim(), screen: canAttach && attach ? here : undefined, element: picked && canAttach && attach ? picked.line : undefined });
      setTitle('');
      setBody('');
      setPicked(null);
      setNote('Thank you! Your report is in.');
      await reload();
    } catch {
      setNote('Not sent. Please try again.');
    } finally {
      setSending(false);
    }
  };

  const onFieldKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !isComposingKey(e)) { e.preventDefault(); submit(); }
  };

  const showSpot = (path: string) => { if (!flashElement(path)) setNote("Can't find that spot on this page."); };

  if (!open) return null;

  // The page's menus and dropdowns close on any click outside them. This panel is outside, so clicks
  // in it must not reach those handlers, or an open menu closes the moment you press "Point at something".
  const keepPageOpen = (e: React.SyntheticEvent) => e.stopPropagation();

  const seg = (active: boolean) => `px-3 py-1 rounded-full text-xs font-bold transition-colors ${active ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`;

  return (
    <aside
      className="fixed top-14 bottom-0 right-0 z-40 w-full sm:w-[380px] bg-white border-l border-slate-200 shadow-2xl flex flex-col lg:sticky lg:z-auto lg:top-14 lg:bottom-auto lg:right-auto lg:h-[calc(100vh-3.5rem)] lg:w-[380px] lg:flex-shrink-0 lg:shadow-none"
      aria-label="Feedback"
      onMouseDown={keepPageOpen}
      onPointerDown={keepPageOpen}
      onTouchStart={keepPageOpen}
      onClick={keepPageOpen}
    >
      <div className="h-12 px-4 flex items-center justify-between border-b border-slate-200 flex-shrink-0">
        <h3 className="font-bold text-slate-800 flex items-center gap-2.5"><IconTile icon="fa-comment-dots" tone="orange" size="sm" />Feedback</h3>
        <div className="flex items-center gap-1">
          <button onClick={onOpenFullPage} title="Open the full feedback page" aria-label="Open the full feedback page" className="w-8 h-8 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center text-xs"><i className="fa-solid fa-up-right-from-square"></i></button>
          <button onClick={onClose} title="Close (Esc)" aria-label="Close feedback" className="w-8 h-8 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center"><i className="fa-solid fa-xmark"></i></button>
        </div>
      </div>

      <div className="px-4 pt-3 flex-shrink-0">
        <div className="flex items-center gap-1 bg-slate-100 rounded-full p-1" role="tablist" aria-label="Feedback panel">
          <button role="tab" aria-selected={tab === 'feedback'} onClick={() => setTab('feedback')} className={`flex-1 px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${tab === 'feedback' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>Feedback</button>
          <button role="tab" aria-selected={tab === 'new'} onClick={() => setTab('new')} className={`flex-1 px-3 py-1.5 rounded-full text-xs font-bold transition-colors flex items-center justify-center gap-1.5 ${tab === 'new' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
            What's new{unseen && <span className="w-2 h-2 rounded-full bg-amber-400" aria-label="New updates"></span>}
          </button>
        </div>
      </div>

      {tab === 'feedback' && picking && (
        <div role="status" className="camp-tint camp-tone-orange mx-4 mt-3 rounded-2xl px-4 py-3 flex items-start gap-3">
          <IconTile icon="fa-crosshairs" tone="orange" size="sm" />
          <div className="flex-1 text-sm text-slate-700 leading-snug">
            <strong>Click the part of the page your report is about.</strong>
            <span className="block text-xs text-slate-500 mt-0.5">Nothing you click will run. Esc cancels.</span>
          </div>
          <button onClick={() => setPicking(false)} className="text-xs font-bold text-indigo-600 hover:underline flex-shrink-0">Cancel</button>
        </div>
      )}

      {tab === 'new' ? (
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <ReleaseList compact />
          <p className="text-xs text-slate-500 text-center">
            Something not working or missing?{' '}
            <button onClick={() => setTab('feedback')} className="font-bold text-indigo-600 hover:underline">Tell us</button>
          </p>
        </div>
      ) : (
      <div className="flex-1 overflow-y-auto">
        <div className="p-4 space-y-3 border-b border-slate-100">
          <div className="flex items-center gap-1 bg-slate-100 rounded-full p-1 w-fit">
            <button onClick={() => setType('bug')} className={`px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1.5 ${type === 'bug' ? 'bg-rose-500 text-white' : 'text-slate-500 hover:text-slate-700'}`}><i className="fa-solid fa-bug text-[10px]"></i>Something's broken</button>
            <button onClick={() => setType('feature')} className={`px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1.5 ${type === 'feature' ? 'bg-emerald-500 text-white' : 'text-slate-500 hover:text-slate-700'}`}><i className="fa-solid fa-lightbulb text-[10px]"></i>An idea</button>
          </div>
          <input
            ref={titleRef}
            value={title}
            onChange={e => setTitle(e.target.value)}
            onKeyDown={onFieldKey}
            placeholder={type === 'bug' ? 'What went wrong?' : 'What would you like to see?'}
            aria-label="Summary"
            className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <textarea
            value={body}
            onChange={e => setBody(e.target.value)}
            onKeyDown={onFieldKey}
            placeholder="Details (optional)"
            aria-label="Details"
            className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 h-20 resize-none"
          />

          {canAttach && (
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                <input type="checkbox" checked={attach} onChange={e => setAttach(e.target.checked)} className="accent-[var(--accent)]" />
                <span>Note which screen this is about: <strong className="text-slate-800">{screenLabel(here)}</strong></span>
              </label>
              {attach && (picked ? (
                <div className="camp-tint camp-tone-blue rounded-xl px-3 py-2 flex items-center gap-2.5">
                  <IconTile icon="fa-crosshairs" tone="blue" size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-800 truncate">Pointing at: {picked.label}</p>
                    <p className="text-[11px] text-slate-500">Only its type and label are shared, not the text on it.</p>
                  </div>
                  <button onClick={() => showSpot(picked.path)} title="Show it on the page" aria-label="Show it on the page" className="w-7 h-7 rounded-full text-slate-500 hover:bg-white/70 flex items-center justify-center text-xs"><i className="fa-solid fa-eye"></i></button>
                  <button onClick={() => setPicked(null)} title="Remove" aria-label="Remove the pointed-at spot" className="w-7 h-7 rounded-full text-slate-500 hover:bg-white/70 flex items-center justify-center text-xs"><i className="fa-solid fa-xmark"></i></button>
                </div>
              ) : (
                <button
                  onClick={() => setPicking(p => !p)}
                  onMouseDown={e => e.preventDefault()}
                  aria-pressed={picking}
                  title={picking ? 'Stop pointing (Esc)' : 'Pick a part of the page'}
                  className={`inline-flex items-center gap-2 h-9 px-3.5 rounded-full text-sm font-semibold transition-colors ${picking ? 'bg-indigo-600 text-white hover:bg-indigo-700' : 'border border-dashed border-slate-300 text-slate-600 hover:border-indigo-300 hover:text-indigo-600 hover:bg-indigo-50'}`}
                >
                  <i className={`fa-solid ${picking ? 'fa-xmark' : 'fa-crosshairs'} text-xs`}></i>{picking ? 'Stop pointing' : 'Point at something'}
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center gap-3">
            <button
              onClick={submit}
              disabled={!title.trim() || sending}
              className={`inline-flex items-center gap-2 h-9 px-4 rounded-full text-sm font-bold text-white transition-colors disabled:bg-slate-200 disabled:text-slate-400 ${type === 'bug' ? 'bg-rose-500 hover:bg-rose-600' : 'bg-emerald-500 hover:bg-emerald-600'}`}
            >
              {sending ? <><i className="fa-solid fa-spinner fa-spin text-xs"></i>Sending…</> : 'Send'}
            </button>
            <span className="text-[11px] text-slate-400">⌘/Ctrl + Enter</span>
            {note && <span role="status" className="text-xs font-semibold text-slate-600">{note}</span>}
          </div>
          <p className="text-[11px] text-slate-400 leading-snug">
            Reports are public on GitHub{userName ? <>, shown with your name (<strong>{userName}</strong>)</> : null}. Please leave out anything private.
          </p>
        </div>

        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1 bg-slate-100 rounded-full p-0.5" role="tablist" aria-label="Show reports">
              <button role="tab" aria-selected={scope === 'here'} onClick={() => setScope('here')} className={seg(scope === 'here')}>This screen{hereCount > 0 ? ` (${hereCount})` : ''}</button>
              <button role="tab" aria-selected={scope === 'all'} onClick={() => setScope('all')} className={seg(scope === 'all')}>All</button>
            </div>
            <div className="flex items-center gap-1 bg-slate-100 rounded-full p-0.5" aria-label="Status">
              {([['open', 'Open'], ['fixed', 'Fixed'], ['all', 'Any']] as const).map(([v, l]) => (
                <button key={v} onClick={() => setStateFilter(v)} className={seg(stateFilter === v)}>{l}</button>
              ))}
            </div>
          </div>

          {loading && issues.length === 0 ? (
            <div className="py-8 text-center text-slate-400"><i className="fa-solid fa-spinner fa-spin"></i></div>
          ) : rows.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">
              {scope === 'here' ? 'Nothing reported about this screen yet.' : 'No reports match.'}
              {scope === 'here' && <button onClick={() => setScope('all')} className="block mx-auto mt-2 text-indigo-600 font-semibold hover:underline">See all reports</button>}
            </p>
          ) : (
            <ul className="space-y-2.5">
              {rows.map(({ issue, screen, element }) => {
                const mine = upvotedIssueNumbers.includes(issue.number);
                const count = upvoteCounts[issue.number] || 0;
                const preview = stripFeedbackMeta(issue.body).slice(0, 140);
                const isBug = issue.labels.some(l => l.name === 'bug');
                const fixed = issue.state === 'closed';
                const tone = fixed ? 'purple' : isBug ? 'rose' : 'green';
                const canShow = !!element && screen === here;
                return (
                  <li key={issue.number} className={`camp-tint camp-tone-${tone} rounded-2xl p-3 flex gap-3 items-start`}>
                    <IconTile icon={fixed ? 'fa-check' : isBug ? 'fa-bug' : 'fa-lightbulb'} tone={tone} size="md" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-800 leading-snug">{issue.title}{fixed && <span className="camp-chip camp-tone-purple ml-2 align-middle text-[10px] font-bold px-1.5 py-0.5 rounded-full">{releaseFixing(issue.number) ? `Fixed in ${formatReleaseDate(releaseFixing(issue.number)!.date)}` : 'Fixed'}</span>}</p>
                      {preview && <p className="text-xs text-slate-500 mt-1 line-clamp-2">{preview}</p>}
                      {element && (
                        <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-slate-500 min-w-0">
                          <i className="fa-solid fa-crosshairs text-[10px] camp-ink camp-tone-blue"></i>
                          <span className="truncate">On the {element.label}</span>
                          {canShow && <button onClick={() => showSpot(element.path)} className="font-bold text-indigo-600 hover:underline flex-shrink-0">Show</button>}
                        </p>
                      )}
                      <p className="text-[11px] text-slate-400 mt-1.5 flex items-center gap-2 flex-wrap">
                        <span>{timeAgo(issue.created_at)}</span>
                        {submittedByOf(issue.body) && <span>· {submittedByOf(issue.body)}</span>}
                        {scope === 'all' && screen && <span>· {screenLabel(screen)}</span>}
                        <a href={issue.html_url} target="_blank" rel="noopener noreferrer" className="ml-auto hover:text-indigo-500" title="Open on GitHub" aria-label="Open on GitHub"><i className="fa-brands fa-github"></i></a>
                      </p>
                    </div>
                    <button
                      onClick={() => !mine && onUpvote(issue.number)}
                      disabled={mine}
                      title={mine ? 'You agree' : 'I agree, this matters to me too'}
                      aria-label={`${mine ? 'You agree' : 'Agree'} with ${issue.title}`}
                      className={`flex flex-col items-center w-9 flex-shrink-0 rounded-full py-1.5 text-xs font-bold transition-colors ${mine ? 'bg-indigo-100 text-indigo-600' : 'bg-white/70 text-slate-400 hover:bg-white hover:text-indigo-500'}`}
                    >
                      <i className="fa-solid fa-chevron-up text-[10px]"></i>{count}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
      )}
    </aside>
  );
};

export default FeedbackPanel;
