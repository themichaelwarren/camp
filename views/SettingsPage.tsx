import React, { useEffect, useState } from 'react';
import * as googleService from '../services/googleService';
import { Submission, Comment as CommentType, Boca, CamperProfile, CamperRole } from '../types';
import { DateFormat, formatDate } from '../utils';
import ArtworkImage from '../components/ArtworkImage';


const ADMIN_USER_ID = '107401200819936745460';

interface SettingsPageProps {
  themePreference: 'light' | 'dark' | 'system';
  onThemeChange: (value: 'light' | 'dark' | 'system') => void;
  dateFormat: DateFormat;
  onDateFormatChange: (value: DateFormat) => void;
  userProfile?: { id?: string; name?: string; email?: string; picture?: string; location?: string; status?: string; pictureOverrideUrl?: string; intakeSemester?: string; role?: CamperRole } | null;
  onProfileUpdate: (updates: { location?: string; status?: string; pictureOverrideUrl?: string; intakeSemester?: string }) => void;
  rememberMe: boolean;
  onRememberMeChange: (value: boolean) => void;
  submissions?: Submission[];
  allSemesters?: string[];
  spreadsheetId?: string;
  comments?: CommentType[];
  bocas?: Boca[];
  campers?: CamperProfile[];
  onAddCamper?: (email: string, role: CamperRole, name?: string) => Promise<void>;
  onCancelInvite?: (email: string) => Promise<void>;
}

const SettingsPage: React.FC<SettingsPageProps> = ({ themePreference, onThemeChange, dateFormat, onDateFormatChange, userProfile, onProfileUpdate, rememberMe, onRememberMeChange, submissions = [], allSemesters = [], spreadsheetId, comments = [], bocas = [], campers = [], onAddCamper, onCancelInvite }) => {
  const [location, setLocation] = useState(userProfile?.location || '');
  const [status, setStatus] = useState(userProfile?.status || '');
  const [intakeSemester, setIntakeSemester] = useState(userProfile?.intakeSemester || '');
  const [profileFile, setProfileFile] = useState<File | null>(null);
  const [driveProfilePhoto, setDriveProfilePhoto] = useState<{ id: string; name: string; url: string } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [shareProgress, setShareProgress] = useState<string | null>(null);
  const [convertProgress, setConvertProgress] = useState<string | null>(null);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<CamperRole>('camper');
  const [inviteStatus, setInviteStatus] = useState<'idle' | 'sending' | 'success' | 'error'>('idle');
  const [inviteError, setInviteError] = useState('');
  const [cancellingEmail, setCancellingEmail] = useState<string | null>(null);
  const isAdmin = userProfile?.id === ADMIN_USER_ID;
  const isVisitor = userProfile?.role === 'visitor';

  useEffect(() => {
    setLocation(userProfile?.location || '');
    setStatus(userProfile?.status || '');
    setIntakeSemester(userProfile?.intakeSemester || '');
  }, [userProfile?.location, userProfile?.status, userProfile?.intakeSemester]);

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      let pictureOverrideUrl = userProfile?.pictureOverrideUrl || '';
      if (driveProfilePhoto) {
        pictureOverrideUrl = driveProfilePhoto.url;
        googleService.shareFilePublicly(driveProfilePhoto.id).catch(() => {});
      } else if (profileFile) {
        const uploaded = await googleService.uploadProfilePhoto(profileFile);
        pictureOverrideUrl = uploaded.webViewLink;
      }
      await Promise.resolve(onProfileUpdate({
        location: location.trim(),
        status: status.trim(),
        pictureOverrideUrl: pictureOverrideUrl || undefined,
        intakeSemester: intakeSemester || undefined
      }));
      setProfileFile(null);
      setDriveProfilePhoto(null);
      setToast('Profile updated.');
      window.setTimeout(() => setToast(null), 2500);
    } catch (error) {
      console.error('Failed to upload profile photo', error);
      alert('Profile photo upload failed. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (file.size > 5 * 1024 * 1024) {
        alert('Profile photo must be 5MB or smaller.');
        return;
      }
      setProfileFile(file);
      setDriveProfilePhoto(null);
    }
  };

  const handlePickPhotoFromDrive = async () => {
    const files = await googleService.openDrivePicker({
      mimeTypes: 'image/jpeg,image/png,image/gif,image/webp',
      multiSelect: false,
      title: 'Select a profile photo',
    });
    if (files.length > 0) {
      setDriveProfilePhoto({ id: files[0].id, name: files[0].name, url: files[0].url });
      setProfileFile(null);
    }
  };
  return (
    <div className="max-w-3xl mx-auto space-y-8">
      {toast && (
        <div className="fixed top-6 right-6 z-50 bg-slate-900 text-white px-4 py-3 rounded-2xl shadow-lg text-sm font-semibold">
          {toast}
        </div>
      )}
      <div className="bg-white border border-slate-200 rounded-3xl p-8 shadow-sm">
        <h2 className="text-2xl font-bold text-slate-800">Settings</h2>
        <p className="text-slate-500 text-sm mt-2">Personalize your camp workspace.</p>
      </div>

      {isVisitor && (
        <section className="bg-amber-50 border border-amber-200 rounded-3xl p-6 flex items-start gap-4">
          <i className="fa-solid fa-id-badge text-amber-500 text-xl mt-0.5"></i>
          <div>
            <h3 className="text-sm font-bold text-amber-800">Visitor Pass</h3>
            <p className="text-xs text-amber-600 mt-1">You're browsing Camp as a visitor. You can explore all songs, assignments, and camper profiles, and leave comments and reactions.</p>
          </div>
        </section>
      )}

      <section className="bg-white border border-slate-200 rounded-3xl p-8">
        <h3 className="text-lg font-bold text-slate-800">Profile</h3>
        <p className="text-slate-500 text-sm mt-1">Update your public profile details.</p>
        <form onSubmit={handleProfileSave} className="mt-6 space-y-4">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-indigo-100 text-indigo-600 flex items-center justify-center overflow-hidden border border-indigo-100">
              {userProfile?.pictureOverrideUrl || userProfile?.picture ? (
                <ArtworkImage
                  fileId={undefined}
                  fallbackUrl={userProfile?.pictureOverrideUrl || userProfile?.picture}
                  alt={userProfile?.name || 'Profile'}
                  className="w-full h-full object-cover"
                  fallback={<i className="fa-solid fa-user"></i>}
                />
              ) : (
                <i className="fa-solid fa-user"></i>
              )}
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-800">{userProfile?.name || 'Unknown Camper'}</p>
              <p className="text-xs text-slate-500">{userProfile?.email || 'No email on file'}</p>
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Profile Photo (optional)</label>
            {driveProfilePhoto ? (
              <div className="flex items-center gap-2 p-2 bg-green-50 border border-green-200 rounded-xl">
                <i className="fa-brands fa-google-drive text-green-600"></i>
                <span className="text-sm text-green-700 font-medium truncate flex-1">{driveProfilePhoto.name}</span>
                <button title="Remove photo" type="button" onClick={() => setDriveProfilePhoto(null)} className="text-slate-400 hover:text-slate-600 text-xs">
                  <i className="fa-solid fa-xmark"></i>
                </button>
              </div>
            ) : (
              <input
                type="file"
                accept="image/*"
                className="w-full text-base text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-slate-100 file:text-slate-600 hover:file:bg-slate-200"
                onChange={handlePhotoChange}
              />
            )}
            <button
              type="button"
              onClick={handlePickPhotoFromDrive}
              className="mt-1.5 text-xs text-indigo-600 hover:text-indigo-800 font-semibold flex items-center gap-1"
            >
              <i className="fa-brands fa-google-drive text-[10px]"></i>
              Choose from Google Drive
            </button>
            <p className="text-[10px] text-slate-400 mt-1">Overrides your Google profile photo. Max size 5MB.</p>
          </div>
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Location</label>
              <input
                type="text"
                className="w-full px-4 py-2 rounded-xl border border-slate-200 text-base focus:ring-2 focus:ring-indigo-500"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="City, Country"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Current Status</label>
              <textarea
                className="w-full px-4 py-2 rounded-xl border border-slate-200 text-base focus:ring-2 focus:ring-indigo-500 resize-none"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                placeholder="Writing, recording, experimenting..."
                rows={2}
              />
            </div>
            {isAdmin && (
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Intake Semester</label>
                <select
                  className="w-full px-4 py-2 rounded-xl border border-slate-200 text-base focus:ring-2 focus:ring-indigo-500"
                  value={intakeSemester}
                  onChange={(e) => setIntakeSemester(e.target.value)}
                >
                  <option value="">Not set</option>
                  {allSemesters.map(s => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
            )}
          </div>
          <button
            type="submit"
            disabled={isSaving}
            className="w-full bg-indigo-600 text-white py-3 rounded-xl font-bold hover:bg-indigo-700 transition-all flex items-center justify-center gap-2"
          >
            {isSaving ? (
              <>
                <i className="fa-solid fa-spinner fa-spin"></i>
                Saving Profile...
              </>
            ) : (
              <>
                <i className="fa-solid fa-check"></i>
                Save Profile
              </>
            )}
          </button>
        </form>
      </section>

      <section className="bg-white border border-slate-200 rounded-3xl p-8">
        <h3 className="text-lg font-bold text-slate-800">Login</h3>
        <p className="text-slate-500 text-sm mt-1">Control how this device remembers your session.</p>
        <div className="mt-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex-1">
            <p className="text-sm font-semibold text-slate-800">Remember this device</p>
            <p className="text-xs text-slate-500">Attempts a silent sign-in on reload and uses your last email as a hint.</p>
          </div>
          <button
            type="button"
            onClick={() => onRememberMeChange(!rememberMe)}
            className={`w-14 h-8 rounded-full flex items-center px-1 transition-colors flex-shrink-0 ${
              rememberMe ? 'bg-indigo-600' : 'bg-slate-200'
            }`}
            aria-pressed={rememberMe}
          >
            <span
              className={`w-6 h-6 rounded-full bg-white shadow-sm transform transition-transform ${
                rememberMe ? 'translate-x-6' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-3xl p-8">
        <h3 className="text-lg font-bold text-slate-800">Appearance</h3>
        <p className="text-slate-500 text-sm mt-1">Choose how Koi Camp looks on this device.</p>
        <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4">
          {(['light', 'dark', 'system'] as const).map((mode) => (
            <label
              key={mode}
              className={`border rounded-2xl p-4 cursor-pointer transition-all ${
                themePreference === mode ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 hover:border-indigo-200'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-slate-800 capitalize">{mode}</span>
                <input
                  type="radio"
                  name="theme"
                  value={mode}
                  checked={themePreference === mode}
                  onChange={() => onThemeChange(mode)}
                />
              </div>
              <p className="text-xs text-slate-500 mt-2">
                {mode === 'light' && 'Always use the light theme.'}
                {mode === 'dark' && 'Always use the dark theme.'}
                {mode === 'system' && 'Match your system appearance.'}
              </p>
            </label>
          ))}
        </div>
        <div className="mt-8">
          <h4 className="text-sm font-bold text-slate-800 mb-1">Date Format</h4>
          <p className="text-slate-500 text-xs mb-4">Choose how dates are displayed throughout the app.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {([
              { value: 'system' as DateFormat, label: 'System Default', example: formatDate(new Date(), 'system') },
              { value: 'yyyy-mm-dd' as DateFormat, label: 'ISO', example: formatDate(new Date(), 'yyyy-mm-dd') },
              { value: 'mm/dd/yyyy' as DateFormat, label: 'US', example: formatDate(new Date(), 'mm/dd/yyyy') },
              { value: 'dd/mm/yyyy' as DateFormat, label: 'International', example: formatDate(new Date(), 'dd/mm/yyyy') },
              { value: 'short' as DateFormat, label: 'Readable', example: formatDate(new Date(), 'short') },
            ]).map((opt) => (
              <label
                key={opt.value}
                className={`border rounded-2xl p-4 cursor-pointer transition-all ${
                  dateFormat === opt.value ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 hover:border-indigo-200'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-800">{opt.label}</span>
                  <input
                    type="radio"
                    name="dateFormat"
                    value={opt.value}
                    checked={dateFormat === opt.value}
                    onChange={() => onDateFormatChange(opt.value)}
                  />
                </div>
                <p className="text-xs text-slate-500 mt-2 font-mono">{opt.example}</p>
              </label>
            ))}
          </div>
        </div>
      </section>

      {isAdmin && submissions.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-3xl p-8">
          <h3 className="text-lg font-bold text-slate-800">Admin Tools</h3>
          <p className="text-slate-500 text-sm mt-1">One-time maintenance actions.</p>
          <div className="mt-6">
            <button
              type="button"
              disabled={!!shareProgress}
              onClick={async () => {
                const fileIds = new Set<string>();
                for (const sub of submissions) {
                  for (const v of sub.versions || []) {
                    if (v.id) fileIds.add(v.id);
                  }
                  if (sub.artworkFileId) fileIds.add(sub.artworkFileId);
                }
                const ids = Array.from(fileIds);
                setShareProgress(`Sharing 0/${ids.length} files...`);
                let done = 0;
                let failed = 0;
                for (const id of ids) {
                  try {
                    await googleService.shareFilePublicly(id);
                  } catch {
                    failed++;
                  }
                  done++;
                  setShareProgress(`Sharing ${done}/${ids.length} files...${failed ? ` (${failed} failed)` : ''}`);
                }
                setShareProgress(`Done! ${done - failed}/${ids.length} shared.${failed ? ` ${failed} failed.` : ''}`);
                setTimeout(() => setShareProgress(null), 5000);
              }}
              className="w-full bg-amber-500 text-white py-3 rounded-xl font-bold hover:bg-amber-600 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {shareProgress ? (
                <>
                  <i className="fa-solid fa-spinner fa-spin"></i>
                  {shareProgress}
                </>
              ) : (
                <>
                  <i className="fa-solid fa-share-nodes"></i>
                  Share All Songs Publicly
                </>
              )}
            </button>
            <p className="text-[10px] text-slate-400 mt-2">Sets "anyone with the link can view" on every audio file and artwork. Run this once to fix songs uploaded before public sharing was enabled.</p>
          </div>
          {spreadsheetId && (
            <div className="mt-4">
              <button
                type="button"
                disabled={!!shareProgress}
                onClick={async () => {
                  setShareProgress('Backfilling notifications...');
                  try {
                    const count = await googleService.backfillNotifications(spreadsheetId, {
                      comments, bocas, submissions, campers
                    });
                    setShareProgress(`Done! Created ${count} notifications (marked as read).`);
                  } catch (err) {
                    console.error('Backfill failed', err);
                    setShareProgress('Failed to backfill notifications.');
                  }
                  setTimeout(() => setShareProgress(null), 5000);
                }}
                className="w-full bg-indigo-500 text-white py-3 rounded-xl font-bold hover:bg-indigo-600 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {shareProgress ? (
                  <>
                    <i className="fa-solid fa-spinner fa-spin"></i>
                    {shareProgress}
                  </>
                ) : (
                  <>
                    <i className="fa-solid fa-bell"></i>
                    Backfill Notifications from History
                  </>
                )}
              </button>
              <p className="text-[10px] text-slate-400 mt-2">Creates notification entries from existing comments, replies, reactions, and BOCAs. All are marked as read. Warning: running again will create duplicates.</p>
            </div>
          )}
          {spreadsheetId && (
            <div className="mt-4">
              <button
                type="button"
                disabled={!!convertProgress || !!shareProgress}
                onClick={async () => {
                  const withLyrics = submissions.filter(s => s.lyricsDocUrl);
                  if (withLyrics.length === 0) {
                    setConvertProgress('No submissions with lyrics docs found.');
                    setTimeout(() => setConvertProgress(null), 4000);
                    return;
                  }
                  setConvertProgress(`Scanning ${withLyrics.length} lyrics docs...`);
                  let converted = 0;
                  let scanned = 0;
                  let failed = 0;
                  for (const sub of withLyrics) {
                    const fileId = googleService.extractFileIdFromUrl(sub.lyricsDocUrl!);
                    if (!fileId) { scanned++; continue; }
                    try {
                      const newUrl = await googleService.convertWordFileToGoogleDoc(fileId);
                      if (newUrl) {
                        const updated = { ...sub, lyricsDocUrl: newUrl };
                        await googleService.updateSubmissionRow(spreadsheetId, updated);
                        converted++;
                      }
                    } catch {
                      failed++;
                    }
                    scanned++;
                    setConvertProgress(`Scanning ${scanned}/${withLyrics.length}...${converted ? ` Converted ${converted}.` : ''}`);
                  }
                  setConvertProgress(converted > 0
                    ? `Done! Converted ${converted} Word file${converted !== 1 ? 's' : ''} to Google Docs.${failed ? ` ${failed} failed.` : ''}`
                    : `Done — no Word files found.${failed ? ` ${failed} failed.` : ''}`
                  );
                  setTimeout(() => setConvertProgress(null), 6000);
                }}
                className="w-full bg-blue-500 text-white py-3 rounded-xl font-bold hover:bg-blue-600 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {convertProgress ? (
                  <>
                    <i className={`fa-solid ${convertProgress.startsWith('Done') || convertProgress.startsWith('No ') ? 'fa-check' : 'fa-spinner fa-spin'}`}></i>
                    {convertProgress}
                  </>
                ) : (
                  <>
                    <i className="fa-solid fa-file-word"></i>
                    Convert Word Lyrics to Google Docs
                  </>
                )}
              </button>
              <p className="text-[10px] text-slate-400 mt-2">Scans all lyrics docs and converts any .docx Word files to native Google Docs so lyrics display in the player. Safe to run multiple times.</p>
            </div>
          )}
        </section>
      )}

      {isAdmin && onAddCamper && (
        <section className="bg-white border border-slate-200 rounded-3xl p-8">
          <h3 className="text-lg font-bold text-slate-800">Manage Campers</h3>
          <p className="text-slate-500 text-sm mt-1">Invite new campers or send visitor passes.</p>

          <form
            className="mt-6 space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              const email = inviteEmail.trim().toLowerCase();
              if (!email) return;
              if (campers.some(c => c.email.toLowerCase() === email)) {
                setInviteError('A user with this email already exists.');
                setInviteStatus('error');
                return;
              }
              setInviteStatus('sending');
              setInviteError('');
              try {
                await onAddCamper(email, inviteRole, inviteName.trim() || undefined);
                setInviteStatus('success');
                setInviteEmail('');
                setInviteName('');
                setInviteRole('camper');
                setTimeout(() => setInviteStatus('idle'), 3000);
              } catch (err: any) {
                setInviteError(err?.message || 'Failed to send invite.');
                setInviteStatus('error');
              }
            }}
          >
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Email Address</label>
              <input
                type="email"
                required
                className="w-full px-4 py-2 rounded-xl border border-slate-200 text-base focus:ring-2 focus:ring-indigo-500"
                value={inviteEmail}
                onChange={(e) => { setInviteEmail(e.target.value); setInviteStatus('idle'); setInviteError(''); }}
                placeholder="camper@gmail.com"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Name (optional)</label>
              <input
                type="text"
                className="w-full px-4 py-2 rounded-xl border border-slate-200 text-base focus:ring-2 focus:ring-indigo-500"
                value={inviteName}
                onChange={(e) => setInviteName(e.target.value)}
                placeholder="Their name"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Access Level</label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setInviteRole('camper')}
                  className={`flex-1 py-2.5 rounded-xl font-bold text-sm transition-all border ${
                    inviteRole === 'camper'
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-indigo-200'
                  }`}
                >
                  <i className="fa-solid fa-campground mr-1.5"></i>
                  Full Camper
                </button>
                <button
                  type="button"
                  onClick={() => setInviteRole('visitor')}
                  className={`flex-1 py-2.5 rounded-xl font-bold text-sm transition-all border ${
                    inviteRole === 'visitor'
                      ? 'bg-amber-500 text-white border-amber-500'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-amber-200'
                  }`}
                >
                  <i className="fa-solid fa-id-badge mr-1.5"></i>
                  Visitor Pass
                </button>
              </div>
              <p className="text-[10px] text-slate-400 mt-1.5">
                {inviteRole === 'camper'
                  ? 'Full access: submit songs, create prompts, give BOCAs, and more.'
                  : 'Read-only access with commenting. Can browse everything but cannot submit songs or create content.'}
              </p>
            </div>
            {inviteError && (
              <p className="text-sm text-red-600 font-medium">{inviteError}</p>
            )}
            <button
              type="submit"
              disabled={inviteStatus === 'sending'}
              className={`w-full py-3 rounded-xl font-bold transition-all flex items-center justify-center gap-2 ${
                inviteStatus === 'success'
                  ? 'bg-green-500 text-white'
                  : 'bg-indigo-600 text-white hover:bg-indigo-700'
              } disabled:opacity-50`}
            >
              {inviteStatus === 'sending' ? (
                <><i className="fa-solid fa-spinner fa-spin"></i> Sending Invite...</>
              ) : inviteStatus === 'success' ? (
                <><i className="fa-solid fa-check"></i> Invite Sent!</>
              ) : (
                <><i className="fa-solid fa-paper-plane"></i> Send Invite</>
              )}
            </button>
          </form>

          {/* Pending invites */}
          {(() => {
            const pending = campers.filter(c => !c.lastSignedInAt && c.email);
            if (pending.length === 0) return null;
            return (
              <div className="mt-8">
                <h4 className="text-sm font-bold text-slate-800 mb-3">Pending Invites</h4>
                <div className="space-y-2">
                  {pending.map(c => (
                    <div key={c.email} className="flex items-center justify-between p-3 bg-slate-50 rounded-xl">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-full bg-slate-200 flex items-center justify-center flex-shrink-0">
                          <i className="fa-solid fa-envelope text-slate-400 text-xs"></i>
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-700 truncate">{c.name || c.email}</p>
                          {c.name && <p className="text-xs text-slate-400 truncate">{c.email}</p>}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        <span className={`text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full ${
                          c.role === 'visitor' ? 'bg-amber-100 text-amber-700' : 'bg-indigo-100 text-indigo-700'
                        }`}>
                          {c.role === 'visitor' ? 'Visitor' : 'Camper'}
                        </span>
                        <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Pending</span>
                        {onCancelInvite && (
                          <button
                            onClick={async () => {
                              if (!confirm(`Cancel invite for ${c.name || c.email}?`)) return;
                              setCancellingEmail(c.email);
                              try {
                                await onCancelInvite(c.email);
                              } catch (err) {
                                console.error('Failed to cancel invite', err);
                              } finally {
                                setCancellingEmail(null);
                              }
                            }}
                            disabled={cancellingEmail === c.email}
                            className="text-slate-400 hover:text-red-500 transition-colors disabled:opacity-50"
                            title="Cancel invite"
                          >
                            <i className={`fa-solid ${cancellingEmail === c.email ? 'fa-spinner fa-spin' : 'fa-xmark'} text-xs`}></i>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}
        </section>
      )}
    </div>
  );
};

export default SettingsPage;
