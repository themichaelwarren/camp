import React from 'react';
import { CamperProfile, ViewState } from '../types';
import { DateFormat, formatDate, visibleEmail } from '../utils';
import ArtworkImage from '../components/ArtworkImage';

interface CampersPageProps {
  campers: CamperProfile[];
  onNavigate: (view: ViewState, id?: string) => void;
  viewMode: 'list' | 'cards';
  onViewModeChange: (value: 'list' | 'cards') => void;
  dateFormat: DateFormat;
}

const CampersPage: React.FC<CampersPageProps> = ({ campers, onNavigate, viewMode, onViewModeChange, dateFormat }) => {

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-2xl font-bold text-slate-800">Campers</h2>
            <span className="bg-slate-100 text-slate-600 px-3 py-1 rounded-full text-xs font-bold">{campers.length}</span>
          </div>
          <p className="text-slate-500 text-sm">Meet the artists shaping this camp.</p>
        </div>
      </div>

      {/* View toggle */}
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

      {viewMode === 'list' ? (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <table className="w-full text-left">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold tracking-widest border-b border-slate-200">
              <tr>
                <th className="px-4 sm:px-6 py-4">Camper</th>
                <th className="px-4 sm:px-6 py-4 hidden md:table-cell">Location</th>
                <th className="px-4 sm:px-6 py-4 hidden lg:table-cell">Status</th>
                <th className="px-4 sm:px-6 py-4 hidden sm:table-cell">Intake</th>
                <th className="px-4 sm:px-6 py-4 hidden sm:table-cell">Last Seen</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {campers.map((camper) => (
                <tr
                  key={camper.id || camper.email}
                  className="hover:bg-slate-50 transition-colors cursor-pointer"
                  onClick={() => onNavigate('camper-detail', camper.id || camper.email)}
                >
                  <td className="px-4 sm:px-6 py-4">
                    <div className="flex items-center gap-3">
                      {camper.pictureOverrideUrl || camper.picture ? (
                        <ArtworkImage
                          fileId={undefined}
                          fallbackUrl={camper.pictureOverrideUrl || camper.picture}
                          alt={camper.name}
                          className="w-10 h-10 rounded-full object-cover"
                          fallback={
                            <div className="w-10 h-10 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center font-bold">
                              {camper.name?.[0] || 'C'}
                            </div>
                          }
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center font-bold">
                          {camper.name?.[0] || 'C'}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-800 flex items-center min-w-0">
                          <span className="truncate">{camper.name || 'Unknown'}</span>
                          {camper.role === 'visitor' && (
                            <span className="ml-2 shrink-0 text-[10px] font-bold uppercase tracking-widest bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded-full">Visitor</span>
                          )}
                        </p>
                        <p className="text-xs text-slate-500 truncate sm:hidden">
                          {camper.intakeSemester || camper.location || visibleEmail(camper.email)}
                        </p>
                        <p className="text-xs text-slate-500 truncate hidden sm:block">{visibleEmail(camper.email)}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 sm:px-6 py-4 text-sm text-slate-600 hidden md:table-cell">{camper.location || '—'}</td>
                  <td className="px-4 sm:px-6 py-4 text-sm text-slate-600 hidden lg:table-cell">{camper.status || '—'}</td>
                  <td className="px-4 sm:px-6 py-4 text-sm text-slate-600 hidden sm:table-cell">
                    {camper.intakeSemester ? (
                      <span className="inline-flex items-center gap-1">
                        <i className="fa-solid fa-graduation-cap text-indigo-400 text-[10px]"></i>
                        {camper.intakeSemester}
                      </span>
                    ) : '—'}
                  </td>
                  <td className="px-4 sm:px-6 py-4 text-sm text-slate-500 hidden sm:table-cell">
                    {camper.lastSignedInAt ? formatDate(camper.lastSignedInAt, dateFormat) : '—'}
                  </td>
                </tr>
              ))}
              {campers.length === 0 && (
                <tr>
                  <td className="px-4 sm:px-6 py-10 text-center text-slate-400" colSpan={5}>
                    No campers found yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {campers.map((camper) => (
            <div
              key={camper.id || camper.email}
              className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm hover:shadow-md hover:border-indigo-200 transition-all cursor-pointer"
              onClick={() => onNavigate('camper-detail', camper.id || camper.email)}
            >
              <div className="flex items-center gap-4 mb-4">
                {camper.pictureOverrideUrl || camper.picture ? (
                  <ArtworkImage
                    fileId={undefined}
                    fallbackUrl={camper.pictureOverrideUrl || camper.picture}
                    alt={camper.name}
                    className="w-14 h-14 rounded-2xl object-cover"
                    fallback={
                      <div className="w-14 h-14 rounded-2xl bg-indigo-100 text-indigo-600 flex items-center justify-center text-xl font-bold">
                        {camper.name?.[0] || 'C'}
                      </div>
                    }
                  />
                ) : (
                  <div className="w-14 h-14 rounded-2xl bg-indigo-100 text-indigo-600 flex items-center justify-center text-xl font-bold">
                    {camper.name?.[0] || 'C'}
                  </div>
                )}
                <div>
                  <h3 className="text-lg font-bold text-slate-800">
                    {camper.name || 'Unknown'}
                    {camper.role === 'visitor' && (
                      <span className="ml-2 text-[10px] font-bold uppercase tracking-widest bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded-full align-middle">Visitor</span>
                    )}
                  </h3>
                  <p className="text-xs text-slate-500">{visibleEmail(camper.email)}</p>
                </div>
              </div>
              <div className="space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 uppercase text-[10px] font-bold tracking-widest">Location</span>
                  <span className="text-slate-600">{camper.location || '—'}</span>
                </div>
                <div className="flex items-start justify-between gap-4">
                  <span className="text-slate-400 uppercase text-[10px] font-bold tracking-widest shrink-0 pt-0.5">Status</span>
                  <span className="text-slate-600 text-right line-clamp-2">{camper.status || '—'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 uppercase text-[10px] font-bold tracking-widest">Intake</span>
                  <span className="text-slate-600">
                    {camper.intakeSemester ? (
                      <span className="inline-flex items-center gap-1">
                        <i className="fa-solid fa-graduation-cap text-indigo-400 text-[10px]"></i>
                        {camper.intakeSemester}
                      </span>
                    ) : '—'}
                  </span>
                </div>
              </div>
            </div>
          ))}
          {campers.length === 0 && (
            <div className="bg-white border-2 border-dashed border-slate-200 rounded-3xl p-10 text-center text-slate-400 col-span-full">
              No campers found yet.
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default CampersPage;
