# Deploying

## The website

Cloudflare Pages is linked to this GitHub repository. **Pushing to `main` deploys the live site** at camp.themichaelwarren.com. There is no manual step and no wrangler command.

```sh
npm run build        # optional local check: type check + build
git push origin main
```

- Cloudflare builds with `npm run build` and serves `dist/`. The API in `functions/` (Pages Functions) deploys with it.
- The deploy takes a minute or two. Its progress shows as the **Cloudflare Pages** check on the commit in GitHub, which links to the build log.
- The **Check** GitHub Action type checks and builds every push and pull request. It doesn't deploy anything.
- Pushing any other branch makes a preview deploy on a `*.pages.dev` address, not the live site. Signing in there only works if that address is added to the OAuth client's JavaScript origins.
- To roll back, open the project's **Deployments** page in the Cloudflare dashboard and choose **Rollback** on an earlier deploy.

## Settings and secrets

These are set in the Cloudflare dashboard (Pages project → Settings → Variables and Secrets) and, for local work, in `.env.local`, which is never committed. This list gives only the names. The values are kept in the dashboard, never in the repository.

| Name | What it is |
|---|---|
| `VITE_GOOGLE_CLIENT_ID` | OAuth client for Google sign-in. The server also checks sign-in tokens were issued to it |
| `VITE_GOOGLE_API_KEY`, `VITE_GOOGLE_APP_ID` | Drive Picker (the app ID is the Cloud project number) |
| `VITE_SPREADSHEET_ID` | The Google Sheet that holds Camp's data |
| `VITE_ASSIGNMENTS_PARENT_FOLDER_ID` | Drive folder that assignment folders are made in |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY` | Service account that reads and writes the sheet and reads lyrics docs. The sheet must be shared with it as an editor |
| `ADMIN_EMAILS` | Optional: comma-separated addresses that may sign in even if they're not in the `Users` tab |
| `RESEND_API_KEY` | Invitation emails |
| `GITHUB_PAT` | The Feedback page files GitHub issues with it |

- `VITE_` names are built into the page when Cloudflare builds it, so **after changing one, deploy again** (retry the latest deploy in the dashboard, or push). The functions read `VITE_SPREADSHEET_ID`, `VITE_GOOGLE_API_KEY` and `VITE_GOOGLE_CLIENT_ID` too.
- Other settings are read when a request comes in, and take effect on the next deploy.

## Who can sign in

Camp is invite-only. The server lets a Google account in only if its email is in the sheet's `Users` tab (column C) or in `ADMIN_EMAILS`. Anyone else sees "Camp is invite-only". To let someone in, invite them from Settings, or add their email to the `Users` tab.

## After a deploy

Do a quick check on the live site:

1. Signed out, `/songs` lists public songs, and a song link pasted into a chat app shows its title and artwork.
2. Sign in. The dashboard loads, and saving something small (a comment) shows up for another camper within a few seconds.
3. Play a song. If upload code changed, add a song from Drive and from your computer.
4. `/privacy` and `/terms` load (Google's consent screen links to them).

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

To run the functions too, build and serve `dist/` with Wrangler. It reads secrets from `.dev.vars` (never committed):

```sh
npm run build && npm run pages:dev
```
