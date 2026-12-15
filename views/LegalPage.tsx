import React from 'react';

// Camp's own sending address (functions/api/send-invite.ts); replies reach the organizer
const CONTACT_EMAIL = 'camp@themichaelwarren.com';
const UPDATED = '2026-12-15';

interface LegalPageProps {
  page: 'privacy' | 'terms';
  onBack: () => void;
}

/**
 * Privacy policy and terms, readable signed out. Google's OAuth consent screen links
 * to /privacy and /terms, so these must keep describing the sign-in scopes accurately
 * (googleService.ts SCOPES: openid email profile drive.file). Update them if those change.
 * scripts/prerender-legal.mjs renders this component into dist/privacy.html and dist/terms.html at
 * build time, so the text is in the page for crawlers; keep it free of browser-only code.
 */
const LegalPage: React.FC<LegalPageProps> = ({ page, onBack }) => (
  <div className="min-h-screen bg-slate-50 px-4 py-10 sm:py-16">
    <article className="max-w-2xl mx-auto bg-white rounded-3xl border border-slate-200 shadow-sm p-6 sm:p-10 text-slate-700 leading-relaxed space-y-4 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-slate-900 [&_h2]:pt-4 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:space-y-1 [&_a]:text-indigo-600 [&_a]:underline">
      <button onClick={onBack} className="text-sm font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-2 !no-underline">
        <i className="fa-solid fa-arrow-left text-xs"></i>
        Back to Camp
      </button>
      {page === 'privacy' ? <Privacy /> : <Terms />}
      <p className="text-sm text-slate-500 pt-6 border-t border-slate-100">
        Questions? Write to <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
        {' '}See also the {page === 'privacy' ? <a href="/terms">terms of use</a> : <a href="/privacy">privacy policy</a>}.
      </p>
    </article>
  </div>
);

const Header: React.FC<{ title: string }> = ({ title }) => (
  <header>
    <h1 className="text-3xl font-black text-slate-900 tracking-tight">{title}</h1>
    <p className="text-sm text-slate-500 mt-1">Last updated {UPDATED}</p>
  </header>
);

const Privacy: React.FC = () => (
  <>
    <Header title="Privacy" />
    <p>
      Camp is a small, invite-only songwriting camp run by Michael Warren at camp.themichaelwarren.com.
      It has no ads and no analytics, and nobody's information is sold or shared beyond what's described here.
    </p>

    <h2>Visiting without signing in</h2>
    <p>
      Anyone can see songs their writers have marked <strong>Public</strong>, the camp's assignments, and campers'
      names, profile photos, locations and status lines. Campers' email addresses are never shown to visitors.
      Songs marked Private or Shared aren't sent to visitors at all.
    </p>
    <p>
      Camp doesn't use tracking cookies. Your browser keeps your display preferences (theme, list or card view, date
      format) on your device, and, while a tab is open, the sign-in token Google gives Camp.
    </p>

    <h2>Signing in with Google</h2>
    <p>Only invited campers can sign in. Signing in gives Camp:</p>
    <ul>
      <li>
        <strong>Your name, email address and profile photo</strong>, to check you're on the invite list and to show
        other campers who posted what.
      </li>
      <li>
        <strong>Access only to Google Drive files Camp creates for you or that you pick</strong>
        {' '}(<code>drive.file</code>): the song audio, artwork and lyrics docs you add. Camp can't see any other files in your Drive.
      </li>
    </ul>
    <p>
      Files you add are saved in <strong>your own Google Drive</strong> and set to "anyone with the link can view", so other
      campers can play them. You can delete them from your Drive at any time; the song then stops playing in Camp.
    </p>
    <p>
      Camp's use of information received from Google APIs adheres to the{' '}
      <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noopener noreferrer">
        Google API Services User Data Policy
      </a>, including the Limited Use requirements.
    </p>

    <h2>What the camp keeps</h2>
    <p>
      The camp's records are kept in one Google Sheet owned by the organizer: your profile, songs and their visibility,
      comments, reactions, BOCAs, favorites, playlists and notifications. Camp's server reads and writes it on your behalf.
      Signed-in campers can see each other's email addresses.
    </p>
    <p>Who sees a song depends on the visibility its writer picks:</p>
    <ul>
      <li><strong>Private</strong>: you and your collaborators.</li>
      <li><strong>Shared</strong>: everyone signed in to Camp.</li>
      <li><strong>Public</strong>: anyone, including link previews when the song's link is posted in a chat app.</li>
    </ul>

    <h2>Services Camp relies on</h2>
    <ul>
      <li><strong>Google</strong>: sign-in, Sheets, Drive and Docs.</li>
      <li><strong>Cloudflare</strong>: hosting the site and its server.</li>
      <li>
        <strong>Resend</strong>: sending invitation emails (the invitee's name and email address). The invitation's reply-to
        address is the camper who sent it, so replies reach them.
      </li>
      <li>
        <strong>GitHub</strong>: the Feedback page files reports as issues in Camp's public code repository, with your name
        on them, so anyone can read them.
      </li>
    </ul>

    <h2>Removing your information</h2>
    <p>
      Ask the organizer and your profile, songs and comments will be removed from the camp's records. Files in your Drive
      are yours to delete. You can also remove Camp's access at any time from your Google Account's{' '}
      <a href="https://myaccount.google.com/connections" target="_blank" rel="noopener noreferrer">third-party connections</a>.
    </p>
  </>
);

const Terms: React.FC = () => (
  <>
    <Header title="Terms of use" />
    <p>
      Camp is a private tool for an invite-only songwriting camp, run by Michael Warren as a hobby, not a business.
      By signing in you agree to these terms.
    </p>

    <h2>Your account</h2>
    <p>
      Camp is for invited campers. Sign in with the Google account you were invited with, and don't share access with others.
    </p>

    <h2>Your songs</h2>
    <p>
      What you write and record stays yours. By adding it to Camp you let other campers listen to it, comment on it and add
      it to playlists, to the extent of the visibility you choose (Private, Shared or Public). You can change a song's
      visibility or delete it whenever you like.
    </p>
    <p>Only post work you have the right to share, and credit your collaborators.</p>

    <h2>Being a good camper</h2>
    <p>
      Be kind in comments and feedback. The organizer may remove content or access that goes against the spirit of the camp.
    </p>

    <h2>No guarantees</h2>
    <p>
      Camp is provided as is. It may change, be unavailable, or lose data, so keep your own copies of anything important
      (your audio files already live in your own Google Drive).
    </p>

    <h2>Changes</h2>
    <p>These terms may be updated; the date above shows when they last changed.</p>
  </>
);

export default LegalPage;
