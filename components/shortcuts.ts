import type { ViewState } from '../types';

/** ⌘ on Apple keyboards, Ctrl elsewhere. */
export const MOD = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+';

/** Every keyboard shortcut in one place: the ? sheet lists these, and tooltips borrow the first key. */
export const SHORTCUTS = {
  search: { keys: [`${MOD}K`, '/'], label: 'Search everything' },
  help: { keys: ['?'], label: 'Keyboard shortcuts' },
  sidebar: { keys: ['[', `${MOD}\\`], label: 'Show / hide the sidebar' },
  close: { keys: ['Esc'], label: 'Close search, full screen or a sheet' },
  play: { keys: ['Space', 'K'], label: 'Play / pause' },
  back: { keys: ['←'], label: 'Back 15 seconds' },
  fwd: { keys: ['→'], label: 'Forward 15 seconds' },
  prev: { keys: ['⇧←', 'P'], label: 'Previous song (or restart)' },
  next: { keys: ['⇧→', 'N'], label: 'Next song' },
  volUp: { keys: ['⇧↑'], label: 'Volume up' },
  volDown: { keys: ['⇧↓'], label: 'Volume down' },
  mute: { keys: ['X'], label: 'Mute / unmute' },
  mini: { keys: ['M'], label: 'Player panel / mini player' },
  full: { keys: ['F'], label: 'Full-screen player' },
} as const;
export type ShortcutId = keyof typeof SHORTCUTS;

/** "Go to" chords: press G, then the letter. */
export const GO_KEYS: { key: string; view: ViewState; label: string }[] = [
  { key: 'h', view: 'dashboard', label: 'Home' },
  { key: 'i', view: 'inbox', label: 'Inbox' },
  { key: 's', view: 'submissions', label: 'Songs' },
  { key: 'f', view: 'favorites', label: 'Favorites' },
  { key: 'l', view: 'playlists', label: 'Playlists' },
  { key: 'b', view: 'bocas', label: 'BOCAs' },
  { key: 'a', view: 'assignments', label: 'Assignments' },
  { key: 'p', view: 'prompts', label: 'Prompts' },
  { key: 'e', view: 'events', label: 'Events' },
  { key: 'm', view: 'semesters', label: 'Semesters' },
  { key: 'c', view: 'campers', label: 'Campers' },
  { key: 'u', view: 'feedback', label: 'Feedback' },
  { key: 'w', view: 'changelog', label: "What's new" },
  { key: ',', view: 'settings', label: 'Settings' },
];

export const SHORTCUT_GROUPS: { title: string; items: { keys: readonly string[]; label: string }[] }[] = [
  { title: 'Anywhere', items: (['search', 'help', 'sidebar', 'close'] as ShortcutId[]).map(id => SHORTCUTS[id]) },
  { title: 'Go to (press G, then…)', items: GO_KEYS.map(g => ({ keys: ['G', g.key.toUpperCase()], label: g.label })) },
  { title: 'Player', items: (['play', 'back', 'fwd', 'prev', 'next', 'volUp', 'volDown', 'mute', 'mini', 'full'] as ShortcutId[]).map(id => SHORTCUTS[id]) },
];

/** Typing in a field: shortcuts that are plain keys must stay out of the way. */
export const isTypingTarget = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
};

/** A search box, shortcut sheet or other dialog is open: leave keys to it. */
export const dialogOpen = () => !!document.querySelector('[data-camp-dialog]');
