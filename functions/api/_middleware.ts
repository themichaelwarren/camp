import type { CampFunction } from '../lib/env';
import { CORS_HEADERS, json } from '../lib/http';

// CORS preflight, CORS headers on every /api response, and JSON for unexpected errors
export const onRequest: CampFunction = async ({ request, next }) => {
  if (request.method === 'OPTIONS') return new Response(null, { headers: CORS_HEADERS });

  let res: Response;
  try {
    res = await next();
  } catch (err) {
    console.error(`${request.method} ${new URL(request.url).pathname} failed`, err);
    res = json({ error: 'Server error' }, { status: 500 });
  }
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(CORS_HEADERS)) headers.set(k, v);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
};
