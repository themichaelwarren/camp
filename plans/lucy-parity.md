# Lucy parity: reliability, Google app publishing, refresh

Branch: `lucy-parity`. Goal: bring Camp up to advantage-lucy's level (one-push deploys,
type-checked builds, resilient Sheets reads), publish the Google OAuth app out of Testing,
and replace the three themes with one Lucy-style look.

## Decisions (Michael, 2026-12-06)

1. **Drop Calendar writes.** Remove the `calendar.events` scope (sensitive → would need Google
   verification). Production scopes become `openid email profile drive.file` only, so publishing
   needs only brand verification. Listening parties stay as rows in the `Events` sheet and offer
   "Add to Google Calendar" (calendar.google.com/calendar/render?action=TEMPLATE…) and .ics links.
   No more auto-created Meet links or RSVP sync.
2. **Move hosting to Cloudflare Pages + Functions**, like Lucy (push to main = live). Retire the
   GitHub Pages workflow and the hand-deployed `worker/` (camp-og-worker) proxy.
3. **Replace the three themes** (default/notebook/modern) with one Lucy-style look, light + dark.

## Done (first commit on this branch)

- 7 TypeScript errors fixed; `npm run build` now runs `tsc --noEmit` first (`npm run typecheck` too).
- `marked` bundled from npm instead of imported from esm.sh at runtime; output sanitised with
  DOMPurify (comments/prompts/lyrics were rendered as raw HTML → XSS from any camper).
- Unused `services/geminiService.ts` and `@google/genai` removed; Vite no longer injects a Gemini
  key into the bundle. AI Studio leftover importmap (esm.sh React) removed from `index.html`.
- Dev deps added for the Pages move: `wrangler`, `@cloudflare/workers-types`.

## Findings that shape the remaining work

- **Auth hole — must fix before publishing.** `/api/sheets` accepts any valid Google access token
  (any account, any app) and gives full read/write on the spreadsheet via the service account.
  Sign-in self-appends to `Users` as a camper, so today the Testing-mode test-user list is the
  only gate. Once published, anyone could read/write. Plan: in the function, check tokeninfo
  `aud`/`azp` == `VITE_GOOGLE_CLIENT_ID` and that the email is already in `Users` (col C, from the
  existing invite flow) or in an `ADMIN_EMAILS` env var; else 403 `not_invited`, and show a
  friendly "ask for an invite" screen in App. Same check on `/api/send-invite` and issue create.
- ~~**Public data leaks emails.**~~ Fixed in step 5 (pseudonyms; private songs no longer sent).
- **Sheet is link-public.** Server reads (`fetchSheet`, drive proxy) and the client fallback use
  `VITE_GOOGLE_API_KEY`, which only works if the sheet is "anyone with link". Switch server reads
  to the service account; then link sharing can be turned off.
- **Tailwind from cdn.tailwindcss.com** (runtime JIT, "not for production"). Move to build-time
  Tailwind (`@tailwindcss/vite`) as part of the refresh; watch for dynamically built class names.
- No Sheets resilience: 10–15 s polling, no "last good" copy. Port Lucy's ideas
  (advantage-lucy `functions/lib/sheets.ts`, `edgeCache.ts`): one `batchGet` for public data
  (6 reads → 1), Cache API copy, week-long last-good fallback when Google refuses.

## Remaining steps

1. ~~**Functions port.**~~ Done: one file per endpoint under `functions/api/`, link previews in
   `functions/{songs,prompts,assignments}/[[path]].ts`, `/camp/*` → `/:splat` 301 in
   `public/_redirects` (old shared links), SPA fallback is Pages' default (no 404.html). Functions
   read `VITE_SPREADSHEET_ID` / `VITE_GOOGLE_API_KEY` (Pages gives dashboard vars to both), so the
   separate `SPREADSHEET_ID` secret isn't needed. Server sheet reads use the service account.
   Original notes: `worker/src/index.ts` → `functions/api/[[route]].ts` + `functions/lib/*`
   (sheets proxy, public-data, drive, lyrics, send-invite, github issues). OG-tag injection for
   `/songs/*`, `/prompts/*`, `/assignments/*` via functions that read `env.ASSETS` index.html.
   `public/_redirects`: `/* /index.html 200`; `functions/_routes.json` includes `/api/*` and the
   three detail prefixes. `vite.config.ts` `base` → `'/'` (router reads BASE_URL, so routes
   follow); fix og-image path `/camp/images/og-card.png` in index.html; drop `cp dist/index.html
   dist/404.html`; delete `worker/`. `wrangler.toml` with `pages_build_output_dir = "dist"`.
2. ~~**Auth gate**~~ Done: `functions/lib/caller.ts` `requireMember` (token `aud`/`azp` = Camp's
   client ID, verified email in `Users!C` or `ADMIN_EMAILS`, else 403 `not_invited`) on
   `/api/sheets`, `/api/send-invite`, issue POST. App shows "Camp is invite-only" and ends the
   session. Local dev still talks to Sheets directly, so the gate only applies on the deployed
   site. **Before publishing, check the `Users` tab for strangers**: everyone who ever signed in
   was self-added there and now counts as invited.
3. ~~**Sheets resilience**~~ Done: `functions/lib/sheets.ts` `cachedRead`: short shared copy
   (proxy `batchGet` 10 s, public data 60 s, link previews 300 s) invalidated by any save
   (`markSheetChanged` generation key), plus a week-long last-good copy served on 429/5xx/network
   failure (`X-Camp-Stale: 1` on proxied polls). `get`/`metadata` stay uncached because the app
   reads with them right before row-position writes. Cache API is per data centre and may not cache
   on `*.pages.dev`, so test caching on the custom domain.
4. ~~**Calendar removal.**~~ Done: Calendar API calls and scope removed; events are sheet rows
   only, with an editable "Video call link" (`meetLink`) and Add to Google Calendar / .ics
   (`components/AddToCalendar.tsx`, `utils.ts`). Also fixed: the event edit forms showed UTC
   times as local (each save shifted the event by the time-zone offset). Original notes: googleService.ts ~1964–2215 (create/update/delete/fetch/sync), SCOPES
   lines 14–16; UI in EventsPage, AssignmentDetail (13 refs), App.tsx (11), Dashboard,
   AssignmentsPage (auto-creates the listening-party event), Layout, AboutPage. Keep the
   `calendarEventId` column for old rows; just stop calling Calendar.
5. ~~**Privacy + Terms pages**~~ Done: `views/LegalPage.tsx` at `/privacy`, `/terms`, readable signed
   out, linked from sign-in, not-invited screen and footer. **Confirm the contact address**
   (`CONTACT_EMAIL`, set to `camp@themichaelwarren.com`, the invite sender) actually receives mail.
   Also fixed both privacy findings instead of disclosing them: `/api/public-data` now sends only
   Public, non-deleted songs (it sent every row, private ones included, and the browser hid them)
   and replaces emails with keyed pseudonyms (`functions/lib/privacy.ts`). Original notes:, reachable signed out (`/privacy`, `/terms`), linked from the sign-in
   screen and footer. Model on advantage-lucy `src/pages/Privacy.tsx`. Must describe Drive
   (`drive.file`) use, the Sheet, Resend invite email, and the email visibility above.
6. ~~**Refresh.**~~ Done: `styles/app.css`, built by `@tailwindcss/vite` (the Tailwind CDN script
   and ~1000 lines of `[data-skin]` CSS in index.html are gone). Tokens on `:root`, redefined under
   `[data-theme="dark"]`; Tailwind's slate/indigo/white variables are remapped to them, so existing
   class names pick up the look without touching every view. Dark mode inverts light hue tints
   (`bg-*-50..300`, `text-*-700..950`). Jost + Space Mono (labels in mono). Settings keeps
   light/dark/system. `animate-in`/`fade-in` classes were never generated (no plugin, before or
   after); add `tw-animate-css` if those entrances are wanted. Original notes: Lucy tokens
   (advantage-lucy `src/styles/redesign.css`): warm paper `#f6f3ec`, surface `#fffdf9`, ink
   `#1d1b16`, muted `#6b665b`, border `#ddd6c8`, one accent, radius 10/18/32 px, pill buttons.
7. ~~**CI + docs.**~~ Done: `.github/workflows/check.yml` (npm ci + build, which type checks app
   and functions) on every push/PR replaces the GitHub Pages deploy; `docs/DEPLOY.md`; README
   setup/architecture refreshed. **Merging to `main` stops the GitHub Pages deploy**, so set up the
   Cloudflare Pages project (owner steps below) before merging.

8. **Worker instead of Pages** (2026-12-07, Michael: Cloudflare now steers new projects to
   Workers). `functions/` became `worker/`: `worker/index.ts` routes `/api/*` (CORS, JSON errors,
   404/405) and the link-preview paths to the same handlers; `wrangler.jsonc` serves `dist/` as
   static assets with SPA fallback and runs the Worker first only for `/api/*`, `/songs/*`,
   `/prompts/*`, `/assignments/*`. `public/_redirects` still handles `/camp/*`. Deploys by Workers
   Builds; VITE_* go in build variables, and the three the server reads also in runtime variables.

## Owner steps (dashboards — can't be done from the repo)

- Cloudflare: create the `camp` Worker from this repo with Workers Builds (docs/DEPLOY.md), set
  vars/secrets (`VITE_GOOGLE_CLIENT_ID`, `VITE_GOOGLE_API_KEY`, `VITE_GOOGLE_APP_ID`,
  `VITE_SPREADSHEET_ID`, `VITE_ASSIGNMENTS_PARENT_FOLDER_ID`,
  `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY`, `GITHUB_PAT`,
  `RESEND_API_KEY`, `ADMIN_EMAILS`), move `camp.themichaelwarren.com` from the worker route to
  the Worker as a custom domain.
- Google Cloud: remove `calendar.events` from the consent screen; add homepage, privacy and terms
  URLs; verify the domain; add the `camp.<subdomain>.workers.dev` origin to the OAuth client's JS origins; Publish app.
- After cut-over: turn off the sheet's link sharing; delete the camp-og-worker.
