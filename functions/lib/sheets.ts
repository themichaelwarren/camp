/**
 * Server-side reads of the Camp spreadsheet, as the service account (so the sheet
 * doesn't need "anyone with the link" sharing).
 *
 * Every read counts against one quota (the service account's ~60 reads a minute),
 * however many campers are online, so shared reads are cached at the edge:
 * - a short copy, shared by everyone, dropped as soon as anyone saves;
 * - a last good copy kept for a week, served when Google refuses (quota, outage),
 *   so the app shows slightly old data instead of an error.
 * Cache API copies are per data centre; a save elsewhere shows within the short TTL.
 */
import type { Env } from './env';
import { getServiceAccountToken, SCOPE_SHEETS } from './google';

export const sheetsBase = (env: Env) => `https://sheets.googleapis.com/v4/spreadsheets/${env.VITE_SPREADSHEET_ID}`;

/** Read several ranges in one values:batchGet (one request against the quota). */
export async function readRanges(env: Env, ranges: string[]): Promise<string[][][]> {
  const token = await getServiceAccountToken(env, SCOPE_SHEETS);
  const res = await fetch(batchGetUrl(env, ranges), { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new SheetsError(res.status, await res.text());
  const data = await res.json() as { valueRanges?: { values?: string[][] }[] };
  return ranges.map((_, i) => data.valueRanges?.[i]?.values || []);
}

export const batchGetUrl = (env: Env, ranges: string[]) =>
  `${sheetsBase(env)}/values:batchGet?${ranges.map(r => `ranges=${encodeURIComponent(r)}`).join('&')}`;

export class SheetsError extends Error {
  constructor(public status: number, body: string) {
    super(`Sheets API error ${status}: ${body.slice(0, 300)}`);
  }
}

/** Google said "not now" rather than "bad request": worth serving the last good copy. */
const isTransient = (status: number) => status === 429 || status >= 500;

const STALE_TTL_SECONDS = 7 * 24 * 3600;
const cache = () => (caches as unknown as { default: Cache }).default;
const cacheUrl = (path: string) => new Request(`https://sheets-cache.internal/${path}`);

// Bumped by every save, so short copies from before the save are never used again
async function generation(): Promise<string> {
  const hit = await cache().match(cacheUrl('generation'));
  return hit ? hit.text() : '0';
}

export async function markSheetChanged(): Promise<void> {
  await cache().put(cacheUrl('generation'), new Response(String(Date.now()), { headers: { 'Cache-Control': `max-age=${STALE_TTL_SECONDS}` } }));
}

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Run `read` (which returns a JSON body) through the shared cache: a fresh short copy if
 * there is one, else read Google and keep both copies; on a transient failure, the last
 * good copy. `stale` says whether the body came from the last good copy.
 */
export async function cachedRead(
  key: string,
  ttlSeconds: number,
  read: () => Promise<string>,
  waitUntil: (p: Promise<unknown>) => void,
): Promise<{ body: string; stale: boolean }> {
  const id = await sha256(key);
  const freshKey = cacheUrl(`fresh/${await generation()}/${id}`);
  const lastGoodKey = cacheUrl(`last-good/${id}`);

  const hit = await cache().match(freshKey);
  if (hit) return { body: await hit.text(), stale: false };

  try {
    const body = await read();
    waitUntil(cache().put(freshKey, new Response(body, { headers: { 'Cache-Control': `max-age=${ttlSeconds}` } })));
    waitUntil(cache().put(lastGoodKey, new Response(body, { headers: { 'Cache-Control': `max-age=${STALE_TTL_SECONDS}` } })));
    return { body, stale: false };
  } catch (err) {
    // A bad request stays an error; quota, outage and network failures fall back
    if (err instanceof SheetsError && !isTransient(err.status)) throw err;
    const lastGood = await cache().match(lastGoodKey);
    if (!lastGood) throw err;
    console.warn('Serving last good sheet copy:', err);
    return { body: await lastGood.text(), stale: true };
  }
}

/** readRanges through the shared cache, for the public endpoints and link previews. */
export async function readRangesCached(
  env: Env,
  ranges: string[],
  waitUntil: (p: Promise<unknown>) => void,
  ttlSeconds = 60,
): Promise<string[][][]> {
  const { body } = await cachedRead(`ranges:${ranges.join('|')}`, ttlSeconds, async () => JSON.stringify(await readRanges(env, ranges)), waitUntil);
  return JSON.parse(body);
}
