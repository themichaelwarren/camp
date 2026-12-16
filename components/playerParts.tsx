import React, { useEffect, useState } from 'react';
import { DocTextSegment } from '../types';
import { extractDocIdFromUrl, fetchDocContent } from '../services/googleService';

/** Live-updating matchMedia. */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setMatches(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [query]);
  return matches;
}

/** Phones (portrait) and landscape phones (touch, short screen) get the full-screen sheet instead of the desktop overlay. */
export const SHEET_MQ = '(max-width: 767px), (pointer: coarse) and (max-height: 500px)';

/** A song's lyrics, read from its Google Doc. */
export function useLyrics(lyricsDocUrl?: string) {
  const [lyrics, setLyrics] = useState<DocTextSegment[] | null>(null);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    setLyrics(null);
    if (!lyricsDocUrl) { setLoading(false); return; }
    const docId = extractDocIdFromUrl(lyricsDocUrl);
    if (!docId) return;
    let cancelled = false;
    setLoading(true);
    fetchDocContent(docId)
      .then(s => { if (!cancelled) setLyrics(s); })
      .catch(() => { if (!cancelled) setLyrics(null); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [lyricsDocUrl]);
  return { lyrics, loading };
}

export const LyricsText: React.FC<{ lyrics: DocTextSegment[] | null; loading: boolean }> = ({ lyrics, loading }) => (
  loading ? (
    <p className="text-slate-400 text-xs flex items-center gap-2"><i className="fa-solid fa-spinner fa-spin"></i>Loading lyrics…</p>
  ) : lyrics ? (
    <>
      {lyrics.map((seg, i) =>
        seg.text === '\n' ? <br key={i} /> :
        seg.bold && seg.italic ? <strong key={i}><em>{seg.text}</em></strong> :
        seg.bold ? <strong key={i}>{seg.text}</strong> :
        seg.italic ? <em key={i}>{seg.text}</em> :
        <span key={i}>{seg.text}</span>
      )}
    </>
  ) : (
    <p className="text-slate-400 text-xs">Couldn't load the lyrics.</p>
  )
);
