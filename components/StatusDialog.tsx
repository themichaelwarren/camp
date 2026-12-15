import React, { useEffect, useRef, useState } from 'react';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Your status now ('' if none) */
  current: string;
  /** Statuses you have used before, newest first */
  recent: string[];
  onSave: (status: string) => Promise<void>;
}

const MAX = 140;

/** A small dialog to set or clear your status from anywhere (the user menu, or search). */
const StatusDialog: React.FC<Props> = ({ open, onClose, current, recent, onSave }) => {
  const [value, setValue] = useState('');
  const [saving, setSaving] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => { if (open) { setValue(current); setSaving(false); setTimeout(() => input.current?.select(), 0); } }, [open, current]);
  if (!open) return null;

  const save = async (next: string) => {
    if (saving) return;
    setSaving(true);
    try { await onSave(next.trim()); onClose(); } finally { setSaving(false); }
  };
  const suggestions = recent.filter(r => r && r !== current).slice(0, 4);

  return (
    <div data-camp-dialog className="fixed inset-0 z-[90] bg-black/40 backdrop-blur-[2px] flex items-start justify-center p-4 pt-[16vh]" onMouseDown={onClose}>
      <div role="dialog" aria-label="Update your status" onMouseDown={e => e.stopPropagation()} className="w-full max-w-md bg-white border border-slate-200 rounded-[28px] shadow-2xl p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base font-bold text-slate-800">What are you up to?</h2>
          <button onClick={onClose} aria-label="Close" title="Close (Esc)" className="w-8 h-8 rounded-full hover:bg-slate-100 text-slate-500 flex items-center justify-center"><i className="fa-solid fa-xmark"></i></button>
        </div>
        <input
          ref={input}
          autoFocus
          value={value}
          maxLength={MAX}
          onChange={e => setValue(e.target.value)}
          placeholder="Writing a bridge, on tour, taking a break…"
          aria-label="Status"
          className="w-full rounded-full border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-800 outline-none focus:ring-2 focus:ring-indigo-200 placeholder:text-slate-400"
          onKeyDown={e => {
            if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); }
            else if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); save(value); }
          }}
        />
        <p className="text-[11px] text-slate-400 mt-1.5 px-1">Shown on your camper page and on the Home activity feed. {value.length}/{MAX}</p>
        {suggestions.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {suggestions.map(r => (
              <button key={r} onClick={() => setValue(r)} className="max-w-full text-left rounded-2xl border border-slate-200 px-3 py-1 text-xs text-slate-600 hover:bg-slate-50">{r}</button>
            ))}
          </div>
        )}
        <div className="flex items-center justify-between mt-4">
          {current ? (
            <button onClick={() => save('')} disabled={saving} className="text-xs font-semibold text-slate-500 hover:text-rose-600 px-2 py-1">Clear status</button>
          ) : <span />}
          <div className="flex items-center gap-2">
            <button onClick={onClose} className="px-4 py-2 rounded-full text-sm font-semibold text-slate-500 hover:bg-slate-100">Cancel</button>
            <button onClick={() => save(value)} disabled={saving || value.trim() === current.trim()} className="px-5 py-2 rounded-full text-sm font-bold bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50 transition-colors">
              {saving ? <i className="fa-solid fa-spinner fa-spin"></i> : 'Save'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default StatusDialog;
