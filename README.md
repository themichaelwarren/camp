<div align="center">

# ⛺ Camp

**A collaborative songwriting toolkit built on Google Workspace**

Manage creative prompts, assignments, song submissions, and listening parties, all backed by Google Sheets, Drive, and Docs.

</div>

---

## Overview

Camp is a single-page React app for running an invite-only songwriting camp. It gives organizers and campers a shared space to propose creative prompts, receive assignments, submit song versions, collaborate on lyrics, and host listening parties. The camp's records live in one Google Sheet, read and written through a small server (a Cloudflare Worker); songs and artwork live in each camper's Google Drive. Anyone can browse songs marked Public; only invited campers can sign in.

## Features

### Prompts
Propose and vote on creative writing prompts. Each prompt supports markdown descriptions, custom tags, and an upvote system. Prompt status is automatically calculated based on assignment activity: **Unused** → **Active** → **Closed**.

### Assignments
Create assignments from one or more prompts with due dates, instructions (markdown), and optional camper assignments. Creating an assignment automatically provisions a Google Drive folder for submissions and a listening party event.

### Song Submissions
Submit songs with multiple audio versions, lyrics, artwork, and notes. Each version is timestamped so you can track a song's evolution. Lyrics can optionally link to a Google Doc for real-time collaborative editing with revision tracking.

### Audio Player
A built-in music player with queue management, drag-to-reorder, and a Jukebox mode that shuffles through all available songs. A mini player sits in the sidebar, and a full overlay shows the complete queue. Toast notifications appear when songs change while the overlay is closed.

### Listening Parties & Events
Schedule listening sessions and camp meetups, optionally with a video call link. Events can be linked to assignments and edited directly from the app; campers add them to Google Calendar, Apple Calendar or Outlook with one tap (a pre-filled Google Calendar link or an .ics download). Camp never writes to anyone's calendar.

### Inbox
A unified activity feed showing new songs, comments, reactions, prompts, and assignments in reverse chronological order. Filter by type (songs, comments, prompts, assignments) and time range (today, last 7 days, etc.). Polls for updates every 15 seconds.

### Comments & Reactions
Threaded comments on songs, prompts, and assignments with emoji reactions. Comments support markdown and are synced to Google Sheets in real time.

### Camper Profiles
A directory of all participants with profile photos, locations, and custom status fields. Each camper's profile page shows their submitted songs (filterable by prompt tags) and authored prompts.

### Tags
A flexible tagging system for organizing prompts. Tags can be created, searched, and managed through a dedicated interface. Songs inherit tags from their associated prompts for filtering.

### Themes
Light and dark, or follow the system setting. The choice is kept on the device.

---

## Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | React 19, TypeScript, Tailwind CSS 4 |
| Server | Cloudflare Worker (`worker/`) serving the app and its API |
| Data | Google Sheets (database), Google Drive (files), Google Docs (lyrics) |
| Auth | Google Identity Services; the server checks the camper is invited |
| Icons | Font Awesome 6 |
| Fonts | Jost, Space Mono |
| Build | Vite |

---

## Google Sheets Schema

Camp uses a single Google Spreadsheet as its database with the following sheets:

| Sheet | Purpose |
|-------|---------|
| `Prompts` | Creative prompts with tags, upvotes, and metadata |
| `Assignments` | Projects linking prompts to due dates and instructions |
| `Submissions` | Song entries with version history (JSON), lyrics, artwork |
| `Users` | Camper profiles, locations, status, profile photos |
| `Comments` | Threaded comments with emoji reactions (JSON) |
| `PromptUpvotes` | Tracks which users upvoted which prompts |
| `Tags` | Tag definitions and creation timestamps |
| `Events` | Listening parties and meetups (older rows keep their Calendar event IDs and attendees) |

Sheets are auto-initialized with headers on first use.

---

## Project Structure

```
camp/
├── App.tsx                    # Root component, routing, and centralized state
├── types.ts                   # TypeScript interfaces and enums
├── utils.ts                   # Shared utility functions
├── router.ts                  # URL ↔ view mapping
├── index.html                 # Entry point, fonts
├── styles/app.css             # Tailwind entry: colour tokens, light/dark
│
├── views/
│   ├── Dashboard.tsx          # Home — stats, recent activity, deadlines
│   ├── InboxPage.tsx          # Activity feed with filters
│   ├── PromptsPage.tsx        # Browse, create, and vote on prompts
│   ├── PromptDetail.tsx       # Single prompt with related songs
│   ├── AssignmentsPage.tsx    # Browse and create assignments
│   ├── AssignmentDetail.tsx   # Single assignment with submissions
│   ├── SubmissionsPage.tsx    # Browse all songs, jukebox mode
│   ├── SongDetail.tsx         # Single song with versions and lyrics
│   ├── EventsPage.tsx         # Calendar events and listening parties
│   ├── CampersPage.tsx        # Participant directory
│   ├── CamperDetail.tsx       # Individual camper profile
│   ├── SettingsPage.tsx       # Theme, profile, invitations
│   ├── LegalPage.tsx          # /privacy and /terms
│   └── …                      # BOCAs, playlists, semesters, favorites, feedback
│
├── components/
│   ├── Layout.tsx             # Collapsible sidebar, header, mini player
│   ├── NowPlayingOverlay.tsx  # Full-screen player with queue
│   ├── CommentsSection.tsx    # Comment threads
│   ├── Comment.tsx            # Single comment with reactions
│   ├── CommentForm.tsx        # New comment / reply form
│   ├── ReactionPicker.tsx     # Emoji reaction selector
│   ├── SubmitSongModal.tsx    # Song upload form
│   ├── MarkdownEditor.tsx     # Write/preview markdown editor
│   ├── MarkdownPreview.tsx    # Markdown renderer
│   ├── TagInput.tsx           # Multi-select tag input
│   ├── TagManager.tsx         # Tag CRUD interface
│   ├── PromptSelector.tsx     # Single prompt picker
│   ├── MultiPromptSelector.tsx# Multi-prompt picker for assignments
│   ├── AddToCalendar.tsx      # Google Calendar link and .ics download
│   └── ArtworkImage.tsx       # Image display with Drive fallback
│
├── services/
│   └── googleService.ts       # Google sign-in, Drive, Picker; Sheets via /api/sheets
│
└── worker/                    # Cloudflare Worker (the server)
    ├── index.ts               # routes /api/* and link previews; dist/ serves the rest
    ├── api/                   # /api/sheets proxy, public-data, drive, lyrics, invites, feedback
    └── lib/                   # service-account auth, invite check, caching, link previews, email masking
```

---

## Getting Started

### Prerequisites

- Node.js 20+
- A Google Cloud project with the Sheets, Drive, Docs and Picker APIs enabled
- An OAuth 2.0 Client ID (Web application) with `http://localhost:4444` as a JavaScript origin
- The camp's Google Sheet

### Setup

```bash
npm install
```

Create `.env.local` with the `VITE_` settings listed in [docs/DEPLOY.md](docs/DEPLOY.md), then:

```bash
npm run dev        # http://localhost:4444
```

Locally the app talks to Google Sheets directly with your own sign-in, so your account needs access to the sheet.

### Build and deploy

```bash
npm run build      # type check (app and Worker), then build to dist/
```

Pushing to `main` deploys the Cloudflare Worker. See [docs/DEPLOY.md](docs/DEPLOY.md) for settings, rollback and checks after a deploy.

---

## How It Works

1. **Sign-in**: campers sign in with Google. The app asks only for basic profile and `drive.file` (files Camp creates or you pick). The server lets the request through only if the email is in the sheet's `Users` tab.
2. **Data**: the server reads and writes the sheet with a service account. Reads are shared briefly between campers, and if Google fails or rate limits, the last good copy is served. A 10-second poll keeps the app current while the tab is visible.
3. **Visitors**: signed out, `/api/public-data` returns only Public songs, with email addresses replaced by pseudonyms.
4. **Files**: audio, artwork and profile photos are uploaded to the camper's own Google Drive and streamed from there.
5. **Lyrics**: lyrics docs are created in Google Docs and linked from songs, for collaborative editing with revision history.

---

## License

MIT
