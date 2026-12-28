import { useCallback, useEffect, useState } from 'react';

/**
 * What's new in Camp, newest first. Write these for campers, not developers: one release per
 * thing worth telling people about. Add one with every change people will notice (the Feedback
 * panel's "What's new" tab, the What's New page and the update dot all read this list).
 * `fixes` are GitHub issue numbers this release fixed; their reports then say "Fixed in …".
 */
export interface Release {
  id: string;        // YYYY-MM-DD, plus -b, -c if there is more than one that day
  date: string;      // YYYY-MM-DD
  title: string;
  notes: string[];
  fixes?: number[];
}

export const RELEASES: Release[] = [
  {
    id: '2026-12-28-b',
    date: '2026-12-28',
    title: 'Comment on lyrics, and watch comments appear as the song plays',
    notes: [
      'On a song page, select some lyrics and tap Comment to leave a note on exactly that line. Commented lyrics are highlighted for everyone, and tapping one shows what people said.',
      'You can pin a comment to a moment in the song. Its time shows on the comment, and tapping the time plays the song from there.',
      'While a song plays, pinned comments pop up at the moment they were written, so you can replay how people reacted as they listened. There is a switch to turn this off.',
    ],
    fixes: [18],
  },
  {
    id: '2026-12-28',
    date: '2026-12-28',
    title: 'Take back a heart, lyrics shared with everyone, and a phone fix',
    notes: [
      'You can now take back a heart on a prompt: tap the heart again and it goes away, on the prompts list, the cards and the prompt page.',
      'Lyrics docs are now shared with the whole camp as soon as they are made, instead of staying private to the author. If you wrote one earlier, opening your own song once shares it.',
      'Fixed: on a phone, an assignment page could scroll sideways when the listening party had a long Zoom or Meet link.',
    ],
    fixes: [16, 17, 19],
  },
  {
    id: '2026-12-27-b',
    date: '2026-12-27',
    title: 'Long song titles scroll in every player',
    notes: [
      'In the side player and the full-screen player, a song title that is too long now slides back and forth on one line, like in the mini player, instead of wrapping or being cut off.',
    ],
  },
  {
    id: '2026-12-27',
    date: '2026-12-27',
    title: 'Faster covers, and a smoother artwork upload',
    notes: [
      'Cover art now loads much faster, and stays loaded when you come back to a page.',
      'Changing a song\'s artwork shows your picture right away with an upload progress count, then a "Artwork updated" message. No more reloading to see it.',
      'On phones and tablets, the Play, queue and favorite buttons on song cards are always visible now, instead of only when you hover.',
    ],
  },
  {
    id: '2026-12-26',
    date: '2026-12-26',
    title: 'Play and Pause match everywhere on a song page',
    notes: [
      'On a song page, the Play button and the play icon on the cover now turn into Pause while that song is playing, and they pause and resume the song, just like the player.',
      'The version list does the same for each version, and shows whether it is playing or paused.',
      'Fixed: pressing Play on a song page did nothing after you had played that song once and then moved on to another one.',
    ],
  },
  {
    id: '2026-12-16-b',
    date: '2026-12-16',
    title: 'No more zoom when you type on iPhone',
    notes: [
      'Tapping a text box, like the BOCA reason, search or a comment, no longer zooms the page in on iPhone.',
    ],
  },
  {
    id: '2026-12-16',
    date: '2026-12-16',
    title: 'A better player on your phone',
    notes: [
      'The full-screen player is rebuilt for phones: the cover, seek bar and buttons all fit on one screen, with the lyrics and your queue just below.',
      'Every button is bigger and easier to tap, the song title in the mini player slides when it is too long, and tapping the mini player opens the full player.',
      'Reorder your queue by dragging the handle on the left of a song, and remove a song with the X. Pull the top of the player down to close it.',
      'Turn your phone sideways and the player splits into two columns: the song on the left, the lyrics or queue on the right.',
    ],
  },
  {
    id: '2026-12-15-d',
    date: '2026-12-15',
    title: 'Update your status from anywhere',
    notes: [
      'Tell camp what you are up to without opening your camper page: choose Update status in the menu at the bottom of the sidebar, or press / (or Cmd+K) and pick Update my status. You can reuse an old status or clear it.',
    ],
  },
  {
    id: '2026-12-15-c',
    date: '2026-12-15',
    title: 'Semesters now follow the seasons',
    notes: [
      'Winter is December to February, Spring is March to May, Summer is June to August, and Fall is September to November. December now counts toward the coming winter, so this December is part of Winter 2027.',
      'Assignments and songs moved to the semester that matches their dates, so a few have a new home on the Semesters page.',
      'A semester now counts everyone who has joined by then, not only people who uploaded a song that term.',
    ],
  },
  {
    id: '2026-12-15-b',
    date: '2026-12-15',
    title: 'Search and keyboard shortcuts',
    notes: [
      'Search everything: press / or Cmd+K (Ctrl+K on Windows). It finds songs, lyrics, About text, comments, campers, assignments, prompts, events and playlists, and shows the line it matched. Press Enter to open a result, or Cmd+Enter to play a song.',
      'Press ? to see every shortcut. Go anywhere with G then a letter (G S for songs, G A for assignments). Use [ to hide the sidebar.',
      'Player keys: Space or K to play and pause, left and right arrows to skip 15 seconds, Shift with the arrows for previous, next and volume, X to mute, F for full screen.',
      'The mini player in the sidebar now matches the player panel, with a seek bar and a sliding title.',
    ],
  },
  {
    id: '2026-12-15',
    date: '2026-12-15',
    title: 'A new look for Camp',
    notes: [
      'A player panel beside the page, with full controls, your queue and lyrics. Minimize it to the sidebar. Shortcuts: Space plays and pauses, N is next, P is previous, M toggles the panel.',
      'Songs, assignments, campers and song pages are redesigned. A song page has tabs for lyrics, about, versions and comments.',
      'Softer colors, rounder shapes, and season colors on assignments.',
      'This Feedback panel: tell us about the screen you are on, point at the exact part of the page, and see what is new here.',
      'Fixed: reloading a song page could show a blank page. A private or removed song now says so.',
    ],
  },
  {
    id: '2026-12-07',
    date: '2026-12-07',
    title: 'Camp has a new home',
    notes: [
      'Camp now lives at camp.themichaelwarren.com. Old links keep working.',
      'Camp is invite-only, and private songs are only visible to members.',
      'Privacy and terms pages, linked from the footer.',
      'Replies to an invitation email go to the person who invited you.',
    ],
  },
];

const KEY = 'camp-whatsnew-seen';
const read = (): string | null => { try { return window.localStorage.getItem(KEY); } catch { return null; } };

/** Whether the newest release has not been looked at in this browser yet. */
export function useWhatsNew() {
  const latest = RELEASES[0]?.id ?? null;
  const [seen, setSeen] = useState<string | null>(read);

  useEffect(() => {
    const on = () => setSeen(read());
    window.addEventListener('camp-whatsnew', on);
    window.addEventListener('storage', on);
    return () => { window.removeEventListener('camp-whatsnew', on); window.removeEventListener('storage', on); };
  }, []);

  const markSeen = useCallback(() => {
    if (!latest) return;
    try { window.localStorage.setItem(KEY, latest); } catch { /* storage off */ }
    window.dispatchEvent(new Event('camp-whatsnew'));
  }, [latest]);

  return { unseen: !!latest && seen !== latest, markSeen };
}

/** The release that fixed a GitHub issue, if one says so. */
export const releaseFixing = (issueNumber: number): Release | undefined =>
  RELEASES.find(r => r.fixes?.includes(issueNumber));
