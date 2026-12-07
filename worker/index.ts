/**
 * Camp's Worker. Static files in dist/ are served by Cloudflare directly; only the paths
 * in wrangler.jsonc `assets.run_worker_first` reach this code:
 * - /api/*: the API below (CORS on every response, JSON 500 on unexpected errors)
 * - /songs/*, /prompts/*, /assignments/*: the SPA with link-preview tags for that item
 */
import type { CampFunction, Env } from './lib/env';
import { CORS_HEADERS, json } from './lib/http';
import { handleDetailPage } from './lib/og';
import * as drive from './api/drive';
import * as githubIssues from './api/github-issues';
import * as lyrics from './api/lyrics';
import * as publicData from './api/public-data';
import * as sendInvite from './api/send-invite';
import * as sheets from './api/sheets';

type Route = { method: string; pattern: URLPattern; handler: CampFunction };

const route = (method: string, pathname: string, handler: CampFunction): Route =>
  ({ method, pattern: new URLPattern({ pathname }), handler });

const API: Route[] = [
  route('POST', '/api/sheets', sheets.onRequestPost),
  route('GET', '/api/public-data', publicData.onRequestGet),
  route('GET', '/api/drive/:id', drive.onRequestGet),
  route('GET', '/api/lyrics/:id', lyrics.onRequestGet),
  route('POST', '/api/send-invite', sendInvite.onRequestPost),
  route('GET', '/api/github/issues', githubIssues.onRequestGet),
  route('POST', '/api/github/issues', githubIssues.onRequestPost),
];

const DETAIL_PAGE = new URLPattern({ pathname: '/:segment(songs|prompts|assignments)/:slug' });

async function handleApi(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  if (request.method === 'OPTIONS') return new Response(null, { headers: CORS_HEADERS });

  let res: Response;
  try {
    const matches = API.filter(r => r.pattern.test(request.url));
    const match = matches.find(r => r.method === request.method);
    if (match) {
      const params = (match.pattern.exec(request.url)?.pathname.groups ?? {}) as Record<string, string>;
      res = await match.handler({
        request, env, params,
        waitUntil: p => ctx.waitUntil(p),
        next: () => env.ASSETS.fetch(request),
      });
    } else {
      res = matches.length
        ? json({ error: 'Method not allowed' }, { status: 405 })
        : json({ error: 'Not found' }, { status: 404 });
    }
  } catch (err) {
    console.error(`${request.method} ${new URL(request.url).pathname} failed`, err);
    res = json({ error: 'Server error' }, { status: 500 });
  }

  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(CORS_HEADERS)) headers.set(k, v);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) return handleApi(request, env, ctx);

    if ((request.method === 'GET' || request.method === 'HEAD') && DETAIL_PAGE.test(url)) {
      return handleDetailPage({
        request, env, params: {},
        waitUntil: p => ctx.waitUntil(p),
        // App routes aren't files, so ask for the SPA shell itself
        next: () => env.ASSETS.fetch(new Request(new URL('/', url), request)),
      });
    }

    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
