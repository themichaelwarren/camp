
import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Prompt, Assignment, PromptStatus } from '../types';
import TagInput from '../components/TagInput';
import MarkdownEditor from '../components/MarkdownEditor';
import TagManager from '../components/TagManager';
import * as googleService from '../services/googleService';
import { getPromptStatus, getPromptStatusStyle } from '../utils';

interface PromptsPageProps {
  prompts: Prompt[];
  assignments: Assignment[];
  onAdd?: (prompt: Prompt) => void;
  onUpdate?: (prompt: Prompt) => void;
  onUpvote?: (prompt: Prompt) => void;
  onViewDetail: (id: string) => void;
  userProfile?: { name?: string; email?: string } | null;
  upvotedPromptIds: string[];
  upvotingPromptId?: string | null;
  spreadsheetId: string;
  searchTerm: string;
  onSearchTermChange: (value: string) => void;
  statusFilter: 'all' | PromptStatus;
  onStatusFilterChange: (value: 'all' | PromptStatus) => void;
  sortBy: 'newest' | 'oldest' | 'upvotes' | 'title';
  onSortByChange: (value: 'newest' | 'oldest' | 'upvotes' | 'title') => void;
  viewMode: 'cards' | 'list';
  onViewModeChange: (value: 'cards' | 'list') => void;
}

const PromptsPage: React.FC<PromptsPageProps> = ({ prompts, assignments, onAdd, onUpdate, onUpvote, onViewDetail, userProfile, upvotedPromptIds, upvotingPromptId, spreadsheetId, searchTerm, onSearchTermChange, statusFilter, onStatusFilterChange, sortBy, onSortByChange, viewMode, onViewModeChange }) => {
  const [showAddModal, setShowAddModal] = useState(false);
  const [showTagManager, setShowTagManager] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [newPrompt, setNewPrompt] = useState({ title: '', description: '', tags: [] as string[] });
  const [availableTags, setAvailableTags] = useState<string[]>([]);

  useEffect(() => {
    loadTags();
  }, []);

  const loadTags = async () => {
    try {
      const tags = await googleService.fetchTags(spreadsheetId);
      setAvailableTags(tags);
    } catch (error) {
      console.error('Failed to load tags', error);
    }
  };

  const handleUpvote = (prompt: Prompt) => {
    onUpvote?.(prompt);
  };

  const handleManualAdd = async (e: React.FormEvent) => {
    e.preventDefault();

    // Create any new tags that don't exist yet
    const newTags = newPrompt.tags.filter((tag: string) => !availableTags.includes(tag));
    for (const tag of newTags) {
      try {
        await googleService.createTag(spreadsheetId, tag);
      } catch (error) {
        console.error('Failed to create tag', error);
      }
    }

    // Reload tags to include newly created ones
    if (newTags.length > 0) {
      await loadTags();
    }

    const prompt: Prompt = {
      id: Math.random().toString(36).substr(2, 9),
      title: newPrompt.title,
      description: newPrompt.description,
      tags: newPrompt.tags,
      upvotes: 0,
      status: PromptStatus.UNUSED,
      createdAt: new Date().toISOString().split('T')[0],
      createdBy: userProfile?.email || userProfile?.name || 'Admin'
    };
    onAdd?.(prompt);
    setShowAddModal(false);
    setNewPrompt({ title: '', description: '', tags: [] });
  };

  const normalizedSearch = searchTerm.trim().toLowerCase();
  const filteredPrompts = prompts
    .filter((prompt) => {
      if (statusFilter !== 'all' && getPromptStatus(prompt.id, assignments) !== statusFilter) return false;
      if (!normalizedSearch) return true;
      const inTitle = prompt.title.toLowerCase().includes(normalizedSearch);
      const inDescription = prompt.description.toLowerCase().includes(normalizedSearch);
      const inTags = prompt.tags.join(' ').toLowerCase().includes(normalizedSearch);
      return inTitle || inDescription || inTags;
    })
    .sort((a, b) => {
      switch (sortBy) {
        case 'oldest':
          return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        case 'upvotes':
          return b.upvotes - a.upvotes;
        case 'title':
          return a.title.localeCompare(b.title);
        case 'newest':
        default:
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
    });

  return (
    <>
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-2xl font-bold text-slate-800">Prompt Library</h2>
            <span className="bg-slate-100 text-slate-600 px-3 py-1 rounded-full text-xs font-bold">{prompts.length}</span>
          </div>
          <p className="text-slate-500 text-sm">Collective inspiration for your next masterpiece.</p>
        </div>
        {onAdd && (
          <button
            onClick={() => setShowAddModal(true)}
            className="self-start md:self-auto inline-flex items-center gap-2 bg-indigo-600 text-white px-3 py-2 rounded-full text-[10px] font-bold uppercase tracking-widest hover:bg-indigo-700 transition-colors"
          >
            <i className="fa-solid fa-plus"></i>
            New Prompt
          </button>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-4">
        <div className="flex items-center gap-3">
          <div className="relative flex-1">
            <i className="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm"></i>
            <input
              type="text"
              className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-200 text-base focus:outline-none focus:ring-2 focus:ring-indigo-500"
              placeholder="Search title, description, tags..."
              value={searchTerm}
              onChange={(e) => onSearchTermChange(e.target.value)}
            />
          </div>
          <button
            onClick={() => setShowFilters(!showFilters)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition-colors flex-shrink-0 ${
              showFilters ? 'bg-indigo-50 border-indigo-200 text-indigo-600' : 'border-slate-200 text-slate-500 hover:text-slate-700'
            }`}
          >
            <i className="fa-solid fa-sliders"></i>
            Filters
            <i className={`fa-solid fa-chevron-${showFilters ? 'up' : 'down'} text-[10px]`}></i>
          </button>
          {(searchTerm || statusFilter !== 'all') && (
            <button
              onClick={() => { onSearchTermChange(''); onStatusFilterChange('all'); }}
              className="text-xs text-indigo-500 hover:text-indigo-700 font-semibold whitespace-nowrap"
            >
              Clear all
            </button>
          )}
        </div>
        <div className={`${showFilters ? 'block' : 'hidden'} space-y-3`}>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Status</label>
              <select
                className="mt-2 w-full px-4 py-2 rounded-xl border border-slate-200 text-base focus:outline-none focus:ring-2 focus:ring-indigo-500"
                value={statusFilter}
                onChange={(e) => onStatusFilterChange(e.target.value as 'all' | PromptStatus)}
              >
                <option value="all">All</option>
                <option value={PromptStatus.UNUSED}>Unused</option>
                <option value={PromptStatus.ACTIVE}>Active</option>
                <option value={PromptStatus.CLOSED}>Closed</option>
              </select>
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Sort</label>
              <select
                className="mt-2 w-full px-4 py-2 rounded-xl border border-slate-200 text-base focus:outline-none focus:ring-2 focus:ring-indigo-500"
                value={sortBy}
                onChange={(e) => onSortByChange(e.target.value as 'newest' | 'oldest' | 'upvotes' | 'title')}
              >
                <option value="newest">Newest</option>
                <option value="oldest">Oldest</option>
                <option value="upvotes">Most upvoted</option>
                <option value="title">Title A-Z</option>
              </select>
            </div>
          </div>
          <button
            onClick={() => setShowTagManager(true)}
            className="flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-500 hover:text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <i className="fa-solid fa-tags"></i>
            Manage Tags
          </button>
        </div>
      </div>

      {/* View toggle + results count */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-full p-1 w-fit">
          <button
            onClick={() => onViewModeChange('cards')}
            className={`px-4 py-1 rounded-full text-xs font-bold uppercase tracking-widest transition-colors ${
              viewMode === 'cards' ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            Cards
          </button>
          <button
            onClick={() => onViewModeChange('list')}
            className={`px-4 py-1 rounded-full text-xs font-bold uppercase tracking-widest transition-colors ${
              viewMode === 'list' ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            List
          </button>
        </div>
        <p className="text-xs text-slate-400 font-medium">
          {filteredPrompts.length} prompt{filteredPrompts.length !== 1 ? 's' : ''}
        </p>
      </div>

      {/* List View */}
      {viewMode === 'list' && <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <table className="w-full text-left">
          <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold tracking-widest border-b border-slate-200">
            <tr>
              <th className="px-4 sm:px-6 py-4">Title & Description</th>
              <th className="px-4 sm:px-6 py-4 hidden md:table-cell">Tags</th>
              <th className="px-4 sm:px-6 py-4 hidden sm:table-cell">Status</th>
              <th className="px-4 sm:px-6 py-4">Upvotes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredPrompts.map(prompt => (
              <tr
                key={prompt.id}
                className="hover:bg-slate-50 transition-colors group cursor-pointer"
                onClick={() => onViewDetail(prompt.id)}
              >
                <td className="px-4 sm:px-6 py-4 max-w-0 sm:max-w-xs">
                  <h4 className="font-bold text-slate-800 group-hover:text-indigo-600 transition-colors truncate">{prompt.title}</h4>
                  <p className="text-sm text-slate-500 line-clamp-1">{prompt.description}</p>
                  <div className="sm:hidden mt-1">
                    {(() => {
                      const cs = getPromptStatus(prompt.id, assignments);
                      return <span className={`text-[10px] font-bold px-2 py-0.5 rounded-lg ${getPromptStatusStyle(cs)}`}>{cs}</span>;
                    })()}
                  </div>
                </td>
                <td className="px-4 sm:px-6 py-4 hidden md:table-cell">
                  <div className="flex flex-wrap gap-1">
                    {prompt.tags.map(tag => (
                      <span key={tag} className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full font-semibold">
                        {tag}
                      </span>
                    ))}
                  </div>
                </td>
                <td className="px-4 sm:px-6 py-4 hidden sm:table-cell">
                  {(() => {
                    const cs = getPromptStatus(prompt.id, assignments);
                    return <span className={`text-[11px] font-bold px-2 py-1 rounded-lg ${getPromptStatusStyle(cs)}`}>{cs}</span>;
                  })()}
                </td>
                <td className="px-4 sm:px-6 py-4" onClick={e => e.stopPropagation()}>
                  <button
                    onClick={() => handleUpvote(prompt)}
                    disabled={upvotingPromptId === prompt.id}
                    title={upvotedPromptIds.includes(prompt.id) ? 'Take back your heart' : 'Heart this prompt'}
                    aria-pressed={upvotedPromptIds.includes(prompt.id)}
                    className={`flex items-center gap-2 font-bold transition-colors disabled:opacity-60 ${
                      upvotedPromptIds.includes(prompt.id)
                        ? 'text-rose-500 hover:text-rose-600'
                        : 'text-slate-500 hover:text-indigo-600'
                    }`}
                  >
                    <i className={`fa-solid fa-heart ${upvotedPromptIds.includes(prompt.id) ? 'text-rose-400' : 'text-slate-300 group-hover:text-red-400'}`}></i>
                    {prompt.upvotes}
                  </button>
                </td>
              </tr>
            ))}
            {filteredPrompts.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 sm:px-6 py-10 text-center text-slate-400">
                  No prompts match your filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>}

      {/* Card View */}
      {viewMode === 'cards' && <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredPrompts.map(prompt => (
          <div
            key={prompt.id}
            onClick={() => onViewDetail(prompt.id)}
            className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm active:scale-[0.98] transition-all flex flex-col"
          >
            <div className="flex items-start justify-between gap-3 mb-3">
              <h4 className="font-bold text-slate-800 flex-1">{prompt.title}</h4>
              {(() => {
                const cs = getPromptStatus(prompt.id, assignments);
                return <span className={`text-[10px] font-bold px-2 py-1 rounded-lg ${getPromptStatusStyle(cs)}`}>{cs}</span>;
              })()}
            </div>
            <p className="text-sm text-slate-600 mb-3 line-clamp-2">{prompt.description}</p>
            <div className="flex flex-wrap gap-1 mb-3">
              {prompt.tags.map(tag => (
                <span key={tag} className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full font-semibold">
                  {tag}
                </span>
              ))}
            </div>
            <div className="flex items-center justify-between pt-3 border-t border-slate-100">
              <span className="text-xs text-slate-400">By {prompt.createdBy}</span>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleUpvote(prompt);
                }}
                disabled={upvotingPromptId === prompt.id}
                title={upvotedPromptIds.includes(prompt.id) ? 'Take back your heart' : 'Heart this prompt'}
                aria-pressed={upvotedPromptIds.includes(prompt.id)}
                className={`flex items-center gap-1 text-sm font-bold disabled:opacity-60 ${
                  upvotedPromptIds.includes(prompt.id)
                    ? 'text-rose-500'
                    : 'text-slate-500'
                }`}
              >
                <i className={`fa-solid fa-heart ${upvotedPromptIds.includes(prompt.id) ? 'text-rose-400' : 'text-slate-300'}`}></i>
                {prompt.upvotes}
              </button>
            </div>
          </div>
        ))}
        {filteredPrompts.length === 0 && (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-400">
            No prompts match your filters.
          </div>
        )}
      </div>}

      {showAddModal && createPortal(
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center z-[9999] p-4" onClick={() => setShowAddModal(false)}>
          <div className="bg-white rounded-3xl w-full max-w-lg max-h-[90vh] shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95" onClick={e => e.stopPropagation()}>
            <div className="p-6 border-b border-slate-100 flex justify-between items-center shrink-0">
              <h3 className="font-bold text-xl text-slate-800">Add New Prompt</h3>
              <button title="Close" onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-slate-600">
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>
            <form onSubmit={handleManualAdd} className="flex flex-col flex-1 min-h-0">
              <div className="p-6 space-y-4 overflow-y-auto overflow-x-hidden flex-1">
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Title</label>
                  <input
                    required
                    type="text"
                    className="w-full px-4 py-2 rounded-xl border border-slate-200 text-base focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    value={newPrompt.title}
                    onChange={e => setNewPrompt({...newPrompt, title: e.target.value})}
                    placeholder="e.g. Moonlight Sonata Reimagined"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Description</label>
                  <MarkdownEditor
                    value={newPrompt.description}
                    onChange={(description) => setNewPrompt({...newPrompt, description})}
                    placeholder="Describe the challenge..."
                    required
                    minHeight="h-24"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Tags</label>
                  <TagInput
                    value={newPrompt.tags}
                    onChange={(tags) => setNewPrompt({ ...newPrompt, tags })}
                    availableTags={availableTags}
                    onCreateTag={async () => {}} // No-op: tags created on form submit
                    placeholder="Type to add tags..."
                  />
                </div>
              </div>
              <div className="p-6 border-t border-slate-100 shrink-0">
                <button type="submit" className="w-full bg-indigo-600 text-white py-3 rounded-xl font-bold hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-100">
                  Create Prompt
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
    </div>

    {showTagManager && (
      <TagManager
        spreadsheetId={spreadsheetId}
        prompts={prompts}
        onClose={() => setShowTagManager(false)}
        onTagsChanged={() => loadTags()}
      />
    )}
    </>
  );
};

export default PromptsPage;
