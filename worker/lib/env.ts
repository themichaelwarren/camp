/**
 * Environment for Camp's Worker. Runtime variables and secrets are set on the Worker in
 * the Cloudflare dashboard; the VITE_* ones are also build variables (see docs/DEPLOY.md).
 */
export interface Env {
  /** The built SPA in dist/ (wrangler.jsonc `assets`) */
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

/** What worker/index.ts hands each route handler */
export interface CampContext {
  request: Request;
  env: Env;
  /** Named path segments, e.g. `id` in /api/drive/:id */
  params: Record<string, string>;
  waitUntil: (promise: Promise<unknown>) => void;
  /** The static asset response for this request (the SPA's index.html for app routes) */
  next: () => Promise<Response>;
}

export type CampFunction = (context: CampContext) => Response | Promise<Response>;
