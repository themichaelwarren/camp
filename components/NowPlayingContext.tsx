import { createContext, useContext } from 'react';

/**
 * What the shared player is doing right now, for any page that has its own play buttons
 * (the song page's Play button, its cover and its versions). Layout owns the audio element
 * and provides this; reading it keeps those buttons in step with the bar, the panel and
 * the full-screen player.
 */
export interface NowPlaying {
  /** Drive file id of the loaded version, if any */
  versionId?: string;
  submissionId?: string;
  /** Audio is actually playing (false when paused) */
  isPlaying: boolean;
  /** The track is chosen but its audio is still downloading */
  isLoading: boolean;
  /** Pause or resume the loaded track */
  toggle: () => void;
}

const NowPlayingContext = createContext<NowPlaying>({ isPlaying: false, isLoading: false, toggle: () => undefined });

export const NowPlayingProvider = NowPlayingContext.Provider;
export const useNowPlaying = () => useContext(NowPlayingContext);
