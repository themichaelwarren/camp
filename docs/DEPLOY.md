# Deploying

## The website

Camp is one Cloudflare Worker, `camp`, linked to this GitHub repository with Workers Builds. **Pushing to `main` deploys the live site** at camp.themichaelwarren.com. There is no manual step.

```sh
npm run build        # optional local check: type check + build
git push origin main
```

- Cloudflare runs `npm run build`, then `npx wrangler deploy`. That uploads `dist/` (the app) and `worker/index.ts` (the API and link previews) together; `wrangler.jsonc` says which paths run the Worker.
- The deploy takes a minute or two. Its progress shows as a **Workers Builds** check on the commit in GitHub, which links to the build log.
- The **Check** GitHub Action type checks and builds every push and pull request. It doesn't deploy anything.
- Pushing any other branch uploads a preview version with its own `*.workers.dev` address, not the live site. Signing in there only works if that address is added to the OAuth client's JavaScript origins.
- To roll back, open the Worker's **Deployments** tab in the Cloudflare dashboard and choose **Rollback** on an earlier version.

### Setting up the Worker (once)

1. Workers & Pages → **Create** → **Import a repository** → pick this repository.
2. Project name **`camp`** (it must match `name` in `wrangler.jsonc`). Build command `npm run build`, deploy command `npx wrangler deploy`, non-production branch deploy command `npx wrangler versions upload`.
3. Add the settings below, then retry the build.
4. Settings → **Domains & Routes** → **Add** → **Custom domain** → `camp.themichaelwarren.com`. Cloudflare creates the DNS record; an existing record or Worker route for that name has to be removed first.

## Settings and secrets

These are set on the Worker in the Cloudflare dashboard and, for local work, in `.env.local` and `.dev.vars`, which are never committed. This list gives only the names. The values are kept in the dashboard, never in the repository.

| Name | What it is | Build | Runtime |
|---|---|:-:|:-:|
| `VITE_GOOGLE_CLIENT_ID` | OAuth client for Google sign-in. The server also checks sign-in tokens were issued to it | ✓ | ✓ |
| `VITE_GOOGLE_API_KEY` | Drive Picker, and streaming public Drive files through `/api/drive` | ✓ | ✓ |
| `VITE_SPREADSHEET_ID` | The Google Sheet that holds Camp's data | ✓ | ✓ |
| `VITE_GOOGLE_APP_ID` | Drive Picker (the Cloud project number) | ✓ | |
| `VITE_ASSIGNMENTS_PARENT_FOLDER_ID` | Drive folder that assignment folders are made in | ✓ | |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY` | Service account that reads and writes the sheet and reads lyrics docs. The sheet must be shared with it as an editor | | secret |
| `ADMIN_EMAILS` | Optional: comma-separated addresses that may sign in even if they're not in the `Users` tab | | ✓ |
| `RESEND_API_KEY` | Invitation emails | | secret |
| `GITHUB_PAT` | The Feedback page files GitHub issues with it | | secret |

- **Build** settings go under Settings → Build → **Variables and secrets**. They're built into the page, so **after changing one, deploy again** (retry the latest build, or push).
- **Runtime** settings go under Settings → **Variables and Secrets**. Use the Secret type where the table says so. They take effect on the next deploy. `wrangler.jsonc` sets `keep_vars`, so deploys keep them.
- The first three are needed in both places, with the same values.

## Who can sign in

Camp is invite-only. The server lets a Google account in only if its email is in the sheet's `Users` tab (column C) or in `ADMIN_EMAILS`. Anyone else sees "Camp is invite-only". To let someone in, invite them from Settings, or add their email to the `Users` tab.

## After a deploy

Do a quick check on the live site:

1. Signed out, `/songs` lists public songs, and a song link pasted into a chat app shows its title and artwork.
2. Sign in. The dashboard loads, and saving something small (a comment) shows up for another camper within a few seconds.
3. Play a song. If upload code changed, add a song from Drive and from your computer.
4. `/privacy` and `/terms` load (Google's consent screen links to them), and `curl https://camp.themichaelwarren.com/privacy` shows the policy text. The build writes those pages as static HTML (`scripts/prerender-legal.mjs`) so reviewers and crawlers without JavaScript can read them.

## If the site shows no data

Open `/api/public-data` on the live site.

- **"… are not set"**: `GOOGLE_SERVICE_ACCOUNT_EMAIL` or `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY` is missing in Cloudflare.
- **"token exchange failed"** (often with "Invalid JWT Signature"): the key in Cloudflare doesn't match the service account, for example after a new key was made. Paste the current key from the JSON file into Cloudflare and deploy again.
- **403 from Sheets**: the sheet isn't shared with the service account's email.

If Google is briefly failing or rate limiting, the server serves the last good copy of the data for up to a week, so the site keeps working read-only.

## Running locally

```sh
npm install
npm run dev          # http://localhost:4444, uses .env.local
```

Locally the app talks to Google Sheets directly with your own sign-in (it asks for the extra `spreadsheets` permission), so the invite check doesn't apply. Signed-out pages read public data from the live site.

To run the Worker too, build and serve it with Wrangler. It reads runtime settings from `.dev.vars` (never committed):

```sh
npm run build && npm run worker:dev
```

The Cache API does nothing on `*.workers.dev` and in local runs, so shared reads and the last-good fallback only work on the custom domain.
