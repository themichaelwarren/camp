import React from 'react';
import { Assignment, Boca, Collaboration, PlayableTrack, Submission } from '../types';
import { DateFormat, formatDate, getDisplayArtist, getGridStyle, getTerm, trackFromSubmission } from '../utils';
import ArtworkImage from './ArtworkImage';
import PlaylistPickerButton from './PlaylistPickerButton';

/** Everything a song card or row needs from the page around it. */
export interface SongEnv {
  assignments?: Assignment[];
  bocas: Boca[];
  collaborations: Collaboration[];
  dateFormat: DateFormat;
  favoritedIds: string[];
  playingTrackId?: string | null;
  queueingTrackId?: string | null;
  onOpen: (submissionId: string) => void;
  onPlayTrack: (track: PlayableTrack) => Promise<void>;
  onAddToQueue: (track: PlayableTrack) => Promise<void>;
  onToggleFavorite?: (submissionId: string) => void;
  playlists?: { id: string; title: string }[];
  onAddToPlaylist?: (submissionId: string, playlistId: string, versionId?: string) => void;
  onCreatePlaylist?: (title: string) => void;
}

export interface SongSection {
  key: string;
  /** Heading above the section; leave out for a single plain list */
  label?: string;
  tone?: 'default' | 'extra-credit';
  songs: Submission[];
}

interface SongCollectionProps {
  sections: SongSection[];
  env: SongEnv;
  view: 'cards' | 'list';
  gridSize?: 3 | 4 | 5;
  /** Name the assignment on each song (hide it on a page that is already about one assignment) */
  showAssignment?: boolean;
  /** Extra badges after a song's title, e.g. "Fashionably late" */
  badgesFor?: (sub: Submission) => React.ReactNode;
}

export const submissionDate = (sub: Submission): string =>
  sub.versions?.length ? sub.versions[sub.versions.length - 1].timestamp : sub.updatedAt;

const stop = (fn: () => void) => (e: React.MouseEvent) => { e.stopPropagation(); fn(); };

const bocaSticker = (n: number, small = false) => (
  <span className={`camp-sticker inline-flex items-center gap-1 font-bold ${small ? 'text-[9px] px-1.5 py-0.5' : 'text-[10px] px-2 py-1'}`} title={`${n} BOCA${n !== 1 ? 's' : ''}`}>
    <i className={`fa-solid fa-star ${small ? 'text-[7px]' : 'text-[8px]'}`}></i>
    {small ? n : `${n} BOCA${n !== 1 ? 's' : ''}`}
  </span>
);

const ecBadge = (
  <span className="bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded-full text-[9px] font-bold flex-shrink-0" title="Extra credit">EC</span>
);

const SongCard: React.FC<{ sub: Submission; env: SongEnv; showAssignment: boolean; badges?: React.ReactNode }> = ({ sub, env, showAssignment, badges }) => {
  const track = trackFromSubmission(sub, env.collaborations);
  const bocaCount = env.bocas.filter(b => b.submissionId === sub.id).length;
  const isFav = env.favoritedIds.includes(sub.id);
  const assignmentTitle = env.assignments?.find(a => a.id === sub.assignmentId)?.title || 'Independent work';
  const playing = !!track && env.playingTrackId === track.versionId;
  const queueing = !!track && env.queueingTrackId === track.versionId;

  return (
    <div onClick={() => env.onOpen(sub.id)} className="group cursor-pointer min-w-0">
      <div className="relative aspect-square rounded-xl overflow-hidden bg-slate-100 ring-1 ring-black/5 shadow-sm group-hover:shadow-lg group-hover:-translate-y-0.5 transition-all duration-200">
        <ArtworkImage
          fileId={sub.artworkFileId}
          fallbackUrl={sub.artworkUrl}
          alt={`${sub.title} artwork`}
          className="w-full h-full object-cover"
          containerClassName="w-full h-full flex items-center justify-center"
          fallback={<i className="fa-solid fa-compact-disc text-4xl text-indigo-300"></i>}
        />
        {env.onToggleFavorite && (
          <button
            onClick={stop(() => env.onToggleFavorite!(sub.id))}
            className={`absolute top-2 left-2 w-8 h-8 rounded-full flex items-center justify-center transition-all ${isFav ? 'bg-red-500 text-white shadow-md' : 'bg-black/35 text-white/80 pointer-coarse:opacity-100 opacity-0 group-hover:opacity-100 hover:bg-black/55'}`}
            title={isFav ? 'Remove from favorites' : 'Add to favorites'}
          >
            <i className={`${isFav ? 'fa-solid' : 'fa-regular'} fa-heart text-sm`}></i>
          </button>
        )}
        {bocaCount > 0 && <div className="absolute top-2 right-2">{bocaSticker(bocaCount)}</div>}
        {track && (
          <div className="absolute right-2 bottom-2 flex items-center gap-1.5 opacity-0 translate-y-1 pointer-coarse:opacity-100 pointer-coarse:translate-y-0 group-hover:opacity-100 group-hover:translate-y-0 focus-within:opacity-100 transition-all duration-200">
            <button onClick={stop(() => env.onAddToQueue(track))} disabled={queueing} className="w-8 h-8 rounded-full bg-white/95 text-slate-600 flex items-center justify-center shadow-md hover:bg-white transition disabled:opacity-60" title="Add to queue">
              <i className={`fa-solid ${queueing ? 'fa-spinner fa-spin' : 'fa-list'} text-xs`}></i>
            </button>
            {env.onAddToPlaylist && env.playlists && (
              <div onClick={e => e.stopPropagation()}>
                <PlaylistPickerButton submissionId={sub.id} playlists={env.playlists} onAddToPlaylist={env.onAddToPlaylist} onCreatePlaylist={env.onCreatePlaylist} className="w-8 h-8 rounded-full bg-white/95 text-slate-600 shadow-md hover:bg-white" />
              </div>
            )}
            <button onClick={stop(() => env.onPlayTrack(track))} disabled={playing} className="w-11 h-11 rounded-full bg-indigo-600 text-white flex items-center justify-center shadow-lg hover:bg-indigo-700 hover:scale-105 transition disabled:opacity-70" title="Play">
              <i className={`fa-solid ${playing ? 'fa-spinner fa-spin' : 'fa-play'} text-sm ${playing ? '' : 'ml-0.5'}`}></i>
            </button>
          </div>
        )}
      </div>
      <div className="pt-2.5 px-0.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <h4 className="font-bold text-slate-800 leading-tight truncate group-hover:text-indigo-600 transition-colors">{sub.title}</h4>
          {sub.isExtraCredit && ecBadge}
          {badges}
        </div>
        <p className="text-xs text-slate-500 truncate mt-0.5">{getDisplayArtist(sub, env.collaborations)}</p>
        <p className="text-[11px] text-slate-400 truncate mt-0.5">
          {showAssignment ? `${assignmentTitle} · ` : ''}{getTerm(submissionDate(sub))}
        </p>
      </div>
    </div>
  );
};

const SongRow: React.FC<{ sub: Submission; env: SongEnv; showAssignment: boolean; badges?: React.ReactNode }> = ({ sub, env, showAssignment, badges }) => {
  const track = trackFromSubmission(sub, env.collaborations);
  const bocaCount = env.bocas.filter(b => b.submissionId === sub.id).length;
  const isFav = env.favoritedIds.includes(sub.id);
  const assignmentTitle = env.assignments?.find(a => a.id === sub.assignmentId)?.title || 'Independent work';
  const playing = !!track && env.playingTrackId === track.versionId;
  const queueing = !!track && env.queueingTrackId === track.versionId;
  const act = 'w-8 h-8 rounded-full flex items-center justify-center transition-colors';

  return (
    <div onClick={() => env.onOpen(sub.id)} className="group flex items-center gap-3 px-3 py-2 cursor-pointer hover:bg-slate-50 transition-colors">
      <div className="relative w-11 h-11 rounded-md overflow-hidden bg-slate-100 flex-shrink-0 ring-1 ring-black/5">
        <ArtworkImage
          fileId={sub.artworkFileId}
          fallbackUrl={sub.artworkUrl}
          alt={`${sub.title} artwork`}
          className="w-full h-full object-cover"
          containerClassName="w-full h-full flex items-center justify-center"
          fallback={<i className="fa-solid fa-compact-disc text-indigo-300"></i>}
        />
        {track && (
          <button
            onClick={stop(() => env.onPlayTrack(track))}
            disabled={playing}
            className="absolute inset-0 bg-black/45 text-white flex items-center justify-center opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
            title="Play"
          >
            <i className={`fa-solid ${playing ? 'fa-spinner fa-spin' : 'fa-play'} text-xs`}></i>
          </button>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 min-w-0">
          <p className="text-sm font-semibold text-slate-800 truncate group-hover:text-indigo-600 transition-colors">{sub.title}</p>
          {bocaCount > 0 && bocaSticker(bocaCount, true)}
          {sub.isExtraCredit && ecBadge}
          {badges}
        </div>
        <p className="text-xs text-slate-500 truncate">{getDisplayArtist(sub, env.collaborations)}</p>
      </div>
      {showAssignment && <p className="hidden md:block w-44 lg:w-56 text-xs text-slate-500 truncate">{assignmentTitle}</p>}
      <div className="hidden sm:block w-28 text-right flex-shrink-0">
        <p className="text-xs text-slate-500">{formatDate(submissionDate(sub), env.dateFormat)}</p>
        <p className="text-[10px] text-slate-400">{getTerm(submissionDate(sub))}</p>
      </div>
      <div className="flex items-center gap-1 flex-shrink-0">
        {env.onToggleFavorite && (
          <button onClick={stop(() => env.onToggleFavorite!(sub.id))} className={`${act} ${isFav ? 'text-red-500' : 'text-slate-300 hover:text-red-400 sm:opacity-0 sm:group-hover:opacity-100'}`} title={isFav ? 'Remove from favorites' : 'Add to favorites'}>
            <i className={`${isFav ? 'fa-solid' : 'fa-regular'} fa-heart text-xs`}></i>
          </button>
        )}
        {track && (
          <>
            <button onClick={stop(() => env.onAddToQueue(track))} disabled={queueing} className={`${act} text-slate-400 hover:bg-slate-100 hover:text-slate-700 hidden sm:flex sm:opacity-0 sm:group-hover:opacity-100`} title="Add to queue">
              <i className={`fa-solid ${queueing ? 'fa-spinner fa-spin' : 'fa-list'} text-xs`}></i>
            </button>
            {env.onAddToPlaylist && env.playlists && (
              <div onClick={e => e.stopPropagation()} className="hidden sm:block sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100">
                <PlaylistPickerButton submissionId={sub.id} playlists={env.playlists} onAddToPlaylist={env.onAddToPlaylist} onCreatePlaylist={env.onCreatePlaylist} />
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

/** A list of songs as cover cards or compact rows, in one or more labeled sections. */
const SongCollection: React.FC<SongCollectionProps> = ({ sections, env, view, gridSize = 4 as 3 | 4 | 5, showAssignment = true, badgesFor }) => (
  <div className="space-y-6">
    {sections.map(section => (
      <section key={section.key}>
        {section.label && (
          <div className="flex items-center gap-2 mb-3">
            <h4 className={`text-xs font-bold uppercase tracking-widest ${section.tone === 'extra-credit' ? 'text-amber-700' : 'text-slate-400'}`}>{section.label}</h4>
            <span className="text-[10px] font-bold text-slate-400">{section.songs.length}</span>
            <span className="flex-1 h-px bg-slate-200"></span>
          </div>
        )}
        {view === 'cards' ? (
          <div className="grid gap-x-4 gap-y-6" style={getGridStyle(gridSize)}>
            {section.songs.map(sub => <SongCard key={sub.id} sub={sub} env={env} showAssignment={showAssignment} badges={badgesFor?.(sub)} />)}
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden divide-y divide-slate-100">
            {section.songs.map(sub => <SongRow key={sub.id} sub={sub} env={env} showAssignment={showAssignment} badges={badgesFor?.(sub)} />)}
          </div>
        )}
      </section>
    ))}
  </div>
);

export default SongCollection;
