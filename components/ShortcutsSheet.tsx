import React, { useEffect } from 'react';
import { SHORTCUT_GROUPS } from './shortcuts';

const ShortcutsSheet: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === '?') { e.preventDefault(); e.stopPropagation(); onClose(); }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div data-camp-dialog className="fixed inset-0 z-[90] bg-black/40 backdrop-blur-[2px] flex items-start justify-center p-4 pt-[8vh] overflow-y-auto" onMouseDown={onClose}>
      <div role="dialog" aria-label="Keyboard shortcuts" onMouseDown={e => e.stopPropagation()} className="w-full max-w-3xl bg-white border border-slate-200 rounded-[28px] shadow-2xl p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-slate-800">Keyboard shortcuts</h2>
          <button onClick={onClose} aria-label="Close" title="Close (Esc)" className="w-8 h-8 rounded-full hover:bg-slate-100 text-slate-500 flex items-center justify-center"><i className="fa-solid fa-xmark"></i></button>
        </div>
        <div className="grid gap-x-8 gap-y-5 md:grid-cols-3">
          {SHORTCUT_GROUPS.map(g => (
            <section key={g.title}>
              <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-2">{g.title}</h3>
              <dl className="space-y-1.5">
                {g.items.map(it => (
                  <div key={it.label} className="flex items-center justify-between gap-3 text-sm">
                    <dd className="text-slate-700 min-w-0">{it.label}</dd>
                    <dt className="flex items-center gap-1 shrink-0">
                      {it.keys.map((k, i) => (
                        <span key={k + i} className="flex items-center gap-1">
                          {i > 0 && <span className="text-slate-300 text-xs">{it.keys[0] === 'G' ? 'then' : 'or'}</span>}
                          <kbd className="font-mono text-[11px] px-1.5 py-0.5 rounded-md border border-slate-200 bg-slate-50 text-slate-600 min-w-[1.5rem] text-center">{k}</kbd>
                        </span>
                      ))}
                    </dt>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
        <p className="text-xs text-slate-400 mt-5">Shortcuts that are a single key pause while you are typing in a field.</p>
      </div>
    </div>
  );
};

export default ShortcutsSheet;
