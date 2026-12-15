import { useEffect, useRef, useState } from 'react';
import type { Submission } from '../types';
import { fetchDocContent } from '../services/googleService';

const CACHE_KEY = 'camp-doc-text-v1';
const MAX_AGE = 3 * 24 * 3600 * 1000;
const CONCURRENCY = 3;

type Entry = { v: string; at: number; t: string };
const docIdOf = (url?: string) => url?.match(/\/d\/([\w-]+)/)?.[1];
const loadCache = (): Record<string, Entry> => { try { return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}'); } catch { return {}; } };
const saveCache = (c: Record<string, Entry>) => { try { localStorage.setItem(CACHE_KEY, JSON.stringify(c)); } catch { /* storage full: next visit refetches */ } };

interface Job { sid: string; kind: 'lyrics' | 'about'; docId: string; ver: string }

/**
 * Lyrics and About text live in Google Docs, not the sheet. To search inside them, fetch each song's docs once
 * (a few at a time, in the background, only after search is first opened) and keep the text in this browser,
 * refreshed when the song changes or after a few days.
 */
export function useDocText(submissions: Submission[], enabled: boolean) {
  const [lyrics, setLyrics] = useState<Record<string, string>>({});
  const [about, setAbout] = useState<Record<string, string>>({});
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const tried = useRef(new Set<string>());
  const cache = useRef<Record<string, Entry> | null>(null);

  useEffect(() => {
    if (!enabled) return;
    if (!cache.current) cache.current = loadCache();
    const store = cache.current;
    const jobs: Job[] = [];
    const nextL: Record<string, string> = {};
    const nextA: Record<string, string> = {};
    for (const s of submissions) {
      if (s.deletedAt) continue;
      const ver = `${s.updatedAt}|${s.lyricsRevisionCount ?? 0}`;
      for (const [kind, url] of [['lyrics', s.lyricsDocUrl], ['about', s.aboutDocUrl]] as const) {
        const docId = docIdOf(url);
        if (!docId) continue;
        const hit = store[`${kind}:${s.id}`];
        if (hit && hit.v === ver && Date.now() - hit.at < MAX_AGE) { (kind === 'lyrics' ? nextL : nextA)[s.id] = hit.t; continue; }
        if (!tried.current.has(`${kind}:${s.id}:${ver}`)) jobs.push({ sid: s.id, kind, docId, ver });
      }
    }
    setLyrics(p => ({ ...p, ...nextL }));
    setAbout(p => ({ ...p, ...nextA }));
    // Progress: of every doc to index, how many are read (or tried and unreadable)
    const total = submissions.reduce((n, s) => n + (s.deletedAt ? 0 : (docIdOf(s.lyricsDocUrl) ? 1 : 0) + (docIdOf(s.aboutDocUrl) ? 1 : 0)), 0);
    const report = () => setProgress({ total, done: Math.min(total, total - jobs.filter(j => !tried.current.has(`${j.kind}:${j.sid}:${j.ver}`) || inFlight.has(`${j.kind}:${j.sid}`)).length) });
    const inFlight = new Set<string>();
    report();
    if (!jobs.length) return;

    let cancelled = false;
    let flush: ReturnType<typeof setTimeout> | undefined;
    const pendL: Record<string, string> = {};
    const pendA: Record<string, string> = {};
    const flushNow = () => {
      flush = undefined;
      if (cancelled) return;
      if (Object.keys(pendL).length) setLyrics(p => ({ ...p, ...pendL }));
      if (Object.keys(pendA).length) setAbout(p => ({ ...p, ...pendA }));
      for (const k of Object.keys(pendL)) delete pendL[k];
      for (const k of Object.keys(pendA)) delete pendA[k];
      report();
      saveCache(store);
    };
    const queue = [...jobs];
    const worker = async () => {
      while (!cancelled) {
        const job = queue.shift();
        if (!job) return;
        tried.current.add(`${job.kind}:${job.sid}:${job.ver}`);
        inFlight.add(`${job.kind}:${job.sid}`);
        try {
          const segs = await fetchDocContent(job.docId);
          const text = segs.map(s => s.text).join('').replace(/\s+\n/g, '\n').trim();
          store[`${job.kind}:${job.sid}`] = { v: job.ver, at: Date.now(), t: text };
          (job.kind === 'lyrics' ? pendL : pendA)[job.sid] = text;
        } catch { /* a doc that can't be read just isn't searchable */ }
        inFlight.delete(`${job.kind}:${job.sid}`);
        if (!flush) flush = setTimeout(flushNow, 250);
      }
    };
    Promise.all(Array.from({ length: CONCURRENCY }, worker)).then(() => { if (!cancelled) flushNow(); });
    return () => { cancelled = true; if (flush) clearTimeout(flush); };
  }, [submissions, enabled]);

  return { lyrics, about, progress };
}
