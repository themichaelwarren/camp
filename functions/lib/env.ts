/**
 * Environment for Camp's Pages Functions. Set in the Cloudflare Pages dashboard;
 * Pages hands the same variables to the build (VITE_*) and to these functions.
 */
export interface Env {
  /** Pages' static asset server (the built SPA) */
  ASSETS: Fetcher;
  VITE_SPREADSHEET_ID: string;
  VITE_GOOGLE_API_KEY: string;
  VITE_GOOGLE_CLIENT_ID: string;
  GOOGLE_SERVICE_ACCOUNT_EMAIL: string;
  GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: string;
  GITHUB_PAT?: string;
  RESEND_API_KEY?: string;
  /** Comma-separated emails always allowed in, even before they're in the Users tab */
  ADMIN_EMAILS?: string;
}

export type CampFunction = PagesFunction<Env>;
