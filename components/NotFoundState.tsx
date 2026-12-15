import React from 'react';

interface NotFoundStateProps {
  /** "song", "assignment", "prompt" */
  what: string;
  backLabel: string;
  onBack: () => void;
  /** Shown to signed-out visitors, who may simply not be allowed to see it. */
  onSignIn?: () => void;
}

const NotFoundState: React.FC<NotFoundStateProps> = ({ what, backLabel, onBack, onSignIn }) => (
  <div className="max-w-md mx-auto text-center py-20">
    <div className="w-16 h-16 mx-auto rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center text-2xl mb-5">
      <i className="fa-solid fa-compass"></i>
    </div>
    <h2 className="text-2xl font-bold text-slate-800">We can't find that {what}</h2>
    <p className="text-sm text-slate-500 mt-2 leading-relaxed">
      It may be private, or it may have been removed.{onSignIn ? ' If you are a camper, sign in and try again.' : ''}
    </p>
    <div className="flex items-center justify-center gap-2 mt-6 flex-wrap">
      {onSignIn && (
        <button onClick={onSignIn} className="h-10 px-5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm transition-colors">Sign in</button>
      )}
      <button onClick={onBack} className="h-10 px-5 rounded-full border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 font-bold text-sm transition-colors">{backLabel}</button>
    </div>
  </div>
);

export default NotFoundState;
