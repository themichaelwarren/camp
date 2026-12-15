import { useCallback, useEffect, useState } from 'react';
import { GitHubIssue, ViewState } from '../types';
import { ELEMENT_LINE_RE } from './pagePointer';

/**
 * Feedback is filed as GitHub issues on a PUBLIC repo, so the screen a report came from is
 * recorded as a view name plus, for a few detail pages, a short id. Never a title, name or email.
 */
const SHORT_ID_VIEWS: ViewState[] = ['song-detail', 'assignment-detail', 'prompt-detail', 'event-detail', 'playlist-detail'];

export function screenKey(view: ViewState, id: string | null): string {
  if (SHORT_ID_VIEWS.includes(view) && id) return `${view}:${id.slice(-6)}`;
  if (view === 'semester-detail' && id && !id.includes('@')) return `${view}:${id}`;
  return view;
}

const SCREEN_LABELS: Record<string, string> = {
  dashboard: 'Home', inbox: 'Inbox', prompts: 'Prompts', assignments: 'Assignments', submissions: 'Songs', events: 'Events',
  campers: 'Campers', settings: 'Settings', 'prompt-detail': 'Prompt page', 'assignment-detail': 'Assignment page',
  'song-detail': 'Song page', 'event-detail': 'Event page', 'camper-detail': 'Camper page', bocas: 'BOCAs', favorites: 'Favorites',
  semesters: 'Semesters', 'semester-detail': 'Semester page', playlists: 'Playlists', 'playlist-detail': 'Playlist page',
  changelog: "What's new", about: 'About', feedback: 'Feedback', privacy: 'Privacy', terms: 'Terms',
};

export const screenLabel = (key: string): string => SCREEN_LABELS[key.split(':')[0]] || key;

const SCREEN_LINE = /^Screen: ([a-z-]+(?::[\w-]+)?)[ \t]*$/m;
export const parseScreen = (body: string): string | null => body.match(SCREEN_LINE)?.[1] ?? null;

/** The body as people read it: without the Screen line and the "Submitted by" footer. */
export const stripFeedbackMeta = (body: string): string =>
  body.replace(/---\n\*Submitted by:.*\*/, '').replace(SCREEN_LINE, '').replace(ELEMENT_LINE_RE, '').trim();

export const submittedByOf = (body: string): string | null => body.match(/\*Submitted by: (.+?)\*/)?.[1] ?? null;

export function timeAgo(dateStr: string): string {
  const seconds = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return `${Math.floor(days / 30)}mo ago`;
}

/** Japanese input: the Enter that confirms a conversion must never post or submit. */
export const isComposingKey = (e: { nativeEvent: KeyboardEvent; keyCode?: number }): boolean =>
  !!e.nativeEvent?.isComposing || e.keyCode === 229;

export function useFeedbackIssues() {
  const [issues, setIssues] = useState<GitHubIssue[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const baseUrl = window.location.hostname === 'localhost' ? 'https://camp.themichaelwarren.com' : '';
      const resp = await fetch(`${baseUrl}/api/github/issues`);
      const data = await resp.json();
      setIssues((Array.isArray(data) ? data : []).map((i: any): GitHubIssue => ({
        number: i.number,
        title: i.title,
        body: i.body || '',
        state: i.state,
        labels: (i.labels || []).map((l: any) => ({ name: l.name, color: l.color })),
        created_at: i.created_at,
        updated_at: i.updated_at,
        html_url: i.html_url,
        user: { login: i.user?.login || '', avatar_url: i.user?.avatar_url || '' },
        comments: i.comments || 0,
      })));
    } catch (err) {
      console.error('Failed to fetch GitHub issues', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { reload(); }, [reload]);
  return { issues, loading, reload };
}
