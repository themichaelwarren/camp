import React from 'react';
import { Event } from '../types';
import { downloadIcs, googleCalendarUrl } from '../utils';

interface AddToCalendarProps {
  event: Event;
  /** 'dark' for use on the Dashboard's dark event card */
  tone?: 'light' | 'dark';
}

/** "Add to Google Calendar" and ".ics" buttons; clicks don't reach a clickable parent card. */
const AddToCalendar: React.FC<AddToCalendarProps> = ({ event, tone = 'light' }) => {
  const pill = tone === 'dark'
    ? 'bg-white/10 text-white border border-white/20 hover:bg-white/20'
    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50';
  const base = `inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-[10px] font-bold uppercase tracking-widest transition-colors ${pill}`;

  return (
    <div className="inline-flex items-center gap-1.5" onClick={e => e.stopPropagation()}>
      <a href={googleCalendarUrl(event)} target="_blank" rel="noopener noreferrer" className={base} title="Add to Google Calendar">
        <i className="fa-brands fa-google"></i>
        Calendar
      </a>
      <button type="button" onClick={() => downloadIcs(event)} className={base} title="Download for Apple Calendar, Outlook and others">
        <i className="fa-solid fa-download"></i>
        .ics
      </button>
    </div>
  );
};

export default AddToCalendar;
