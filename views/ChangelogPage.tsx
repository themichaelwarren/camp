import React, { useEffect } from 'react';
import ReleaseList from '../components/ReleaseList';
import { useWhatsNew } from '../components/releases';

const ChangelogPage: React.FC = () => {
  const { markSeen } = useWhatsNew();
  useEffect(() => { markSeen(); }, [markSeen]);
  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-800">What's New</h2>
        <p className="text-slate-500 text-sm mt-1">Recent updates to Camp. Something not working? Use the Feedback button at the top of any page.</p>
      </div>
      <ReleaseList />
    </div>
  );
};

export default ChangelogPage;
