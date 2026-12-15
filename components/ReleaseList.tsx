import React from 'react';
import { RELEASES } from './releases';
import IconTile from './IconTile';

export const formatReleaseDate = (iso: string): string =>
  new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

/** The release notes as a timeline; the same list in the Feedback panel and on the What's New page. */
const ReleaseList: React.FC<{ compact?: boolean }> = ({ compact }) => (
  <ol className={compact ? 'space-y-3' : 'space-y-5'}>
    {RELEASES.map((r, i) => (
      <li key={r.id} className={`camp-tint ${i === 0 ? 'camp-tone-orange' : 'camp-tone-slate'} rounded-2xl ${compact ? 'p-3.5' : 'p-5'}`}>
        <div className="flex items-start gap-3">
          <IconTile icon={i === 0 ? 'fa-wand-magic-sparkles' : 'fa-bolt'} tone={i === 0 ? 'orange' : 'slate'} size={compact ? 'md' : 'lg'} />
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold uppercase tracking-widest text-slate-500 flex items-center gap-2">
              {formatReleaseDate(r.date)}
              {i === 0 && <span className="camp-chip camp-tone-orange normal-case tracking-normal text-[10px] px-2 py-0.5 rounded-full">Latest</span>}
            </p>
            <h4 className={`font-bold text-slate-800 leading-snug ${compact ? 'text-sm mt-0.5' : 'text-lg mt-1'}`}>{r.title}</h4>
            <ul className={`mt-2 space-y-1.5 ${compact ? 'text-xs' : 'text-sm'} text-slate-600 leading-relaxed`}>
              {r.notes.map(n => (
                <li key={n} className="flex gap-2">
                  <i className="fa-solid fa-circle text-[5px] mt-[0.55em] text-slate-300 flex-shrink-0"></i>
                  <span>{n}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </li>
    ))}
  </ol>
);

export default ReleaseList;
