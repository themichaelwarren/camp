import { useCallback, useEffect, useState, type RefObject, type MutableRefObject } from 'react';

export interface Playback {
  isPlaying: boolean;
  time: number;
  duration: number;
  volume: number;
  muted: boolean;
  toggle: () => void;
  seek: (seconds: number) => void;
  setVolume: (v: number) => void;
  toggleMute: () => void;
}

export const formatTime = (seconds: number) => {
  if (!isFinite(seconds) || seconds < 0) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
};

/**
 * Playback state for the shared <audio> element, so the bar, the dock and the
 * full-screen player all show the same time, volume and play/pause state.
 */
export function usePlayback(
  audioRef: RefObject<HTMLAudioElement | null>,
  userPausedRef: MutableRefObject<boolean>,
  trackKey: string | undefined,
): Playback {
  const [isPlaying, setIsPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(1);
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    setIsPlaying(!a.paused);
    setTime(a.currentTime);
    setDuration(a.duration || 0);
    setVolumeState(a.volume);
    setMuted(a.muted);

    const onTime = () => setTime(a.currentTime);
    const onDuration = () => setDuration(a.duration || 0);
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onVolume = () => { setVolumeState(a.volume); setMuted(a.muted); };
    a.addEventListener('timeupdate', onTime);
    a.addEventListener('durationchange', onDuration);
    a.addEventListener('loadedmetadata', onDuration);
    a.addEventListener('play', onPlay);
    a.addEventListener('pause', onPause);
    a.addEventListener('volumechange', onVolume);
    return () => {
      a.removeEventListener('timeupdate', onTime);
      a.removeEventListener('durationchange', onDuration);
      a.removeEventListener('loadedmetadata', onDuration);
      a.removeEventListener('play', onPlay);
      a.removeEventListener('pause', onPause);
      a.removeEventListener('volumechange', onVolume);
    };
  }, [audioRef, trackKey]);

  const toggle = useCallback(() => {
    const a = audioRef.current;
    if (!a) return;
    if (a.paused) {
      userPausedRef.current = false;
      a.play().catch(() => undefined);
    } else {
      userPausedRef.current = true;
      a.pause();
    }
  }, [audioRef, userPausedRef]);

  const seek = useCallback((s: number) => {
    const a = audioRef.current;
    if (a) { a.currentTime = s; setTime(s); }
  }, [audioRef]);

  const setVolume = useCallback((v: number) => {
    const a = audioRef.current;
    if (!a) return;
    a.volume = Math.min(1, Math.max(0, v));
    a.muted = false;
  }, [audioRef]);

  const toggleMute = useCallback(() => {
    const a = audioRef.current;
    if (a) a.muted = !a.muted;
  }, [audioRef]);

  return { isPlaying, time, duration, volume, muted, toggle, seek, setVolume, toggleMute };
}
