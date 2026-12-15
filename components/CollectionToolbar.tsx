import React from 'react';

interface CollectionToolbarProps {
  search: string;
  onSearch: (value: string) => void;
  placeholder?: string;
  view: 'cards' | 'list';
  onView: (value: 'cards' | 'list') => void;
  gridSize?: 3 | 4 | 5;
  onGridSize?: (value: 3 | 4 | 5) => void;
  /** Filter controls; a Filters button appears when given */
  filters?: React.ReactNode;
  filtersOpen?: boolean;
  onToggleFilters?: () => void;
  activeFilterCount?: number;
  onClear?: () => void;
  /** e.g. "4 of 11 songs" */
  summary?: string;
}

const seg = (on: boolean) =>
  `px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-widest transition-colors ${on ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:text-slate-800'}`;

export const ViewSwitch: React.FC<{ view: 'cards' | 'list'; onView: (v: 'cards' | 'list') => void }> = ({ view, onView }) => (
  <div className="flex items-center gap-0.5 bg-white border border-slate-200 rounded-full p-0.5">
    <button onClick={() => onView('cards')} className={seg(view === 'cards')} title="Show covers">Cards</button>
    <button onClick={() => onView('list')} className={seg(view === 'list')} title="Show a compact list">List</button>
  </div>
);

/** One slim row: search, filters, and the cards/list switch. Filters unfold underneath. */
const CollectionToolbar: React.FC<CollectionToolbarProps> = ({
  search, onSearch, placeholder = 'Search…', view, onView, gridSize, onGridSize,
  filters, filtersOpen, onToggleFilters, activeFilterCount = 0, onClear, summary,
}) => (
  <div className="space-y-3">
    <div className="flex items-center gap-2 flex-wrap">
      <div className="relative flex-1 min-w-[12rem]">
        <i className="fa-solid fa-magnifying-glass absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs"></i>
        <input
          type="text"
          value={search}
          onChange={e => onSearch(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          className="w-full h-9 pl-9 pr-3 rounded-full border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
      </div>
      {filters && (
        <button
          onClick={onToggleFilters}
          className={`h-9 inline-flex items-center gap-1.5 px-3.5 rounded-full border text-xs font-bold transition-colors ${filtersOpen || activeFilterCount > 0 ? 'bg-indigo-50 border-indigo-200 text-indigo-600' : 'border-slate-200 bg-white text-slate-500 hover:text-slate-800'}`}
        >
          <i className="fa-solid fa-sliders"></i>
          Filters
          {activeFilterCount > 0 && <span className="bg-indigo-600 text-white rounded-full w-4 h-4 text-[9px] flex items-center justify-center">{activeFilterCount}</span>}
        </button>
      )}
      <ViewSwitch view={view} onView={onView} />
      {view === 'cards' && gridSize && onGridSize && (
        <div className="hidden xl:flex items-center gap-0.5 bg-white border border-slate-200 rounded-full p-0.5">
          {([3, 4, 5] as const).map(n => (
            <button key={n} onClick={() => onGridSize(n)} className={`w-7 h-7 rounded-full text-xs font-bold transition-colors ${gridSize === n ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:text-slate-800'}`} title={`${n} per row`}>
              {n}
            </button>
          ))}
        </div>
      )}
    </div>
    {filters && filtersOpen && (
      <div className="bg-white border border-slate-200 rounded-2xl p-4">{filters}</div>
    )}
    {(summary || onClear) && (
      <div className="flex items-center gap-3 text-xs">
        {summary && <span className="text-slate-400 font-medium">{summary}</span>}
        {onClear && (
          <button onClick={onClear} className="text-indigo-600 hover:text-indigo-800 font-semibold">Clear filters</button>
        )}
      </div>
    )}
  </div>
);

export default CollectionToolbar;
