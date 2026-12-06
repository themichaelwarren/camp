/**
 * Server-side reads of the Camp spreadsheet, as the service account (so the sheet
 * doesn't need "anyone with the link" sharing).
 */
import type { Env } from './env';
import { getServiceAccountToken, SCOPE_SHEETS } from './google';

export const sheetsBase = (env: Env) => `https://sheets.googleapis.com/v4/spreadsheets/${env.VITE_SPREADSHEET_ID}`;

/** Read several ranges in one values:batchGet (one request against the Sheets quota). */
export async function readRanges(env: Env, ranges: string[]): Promise<string[][][]> {
  const token = await getServiceAccountToken(env, SCOPE_SHEETS);
  const qs = ranges.map(r => `ranges=${encodeURIComponent(r)}`).join('&');
  const res = await fetch(`${sheetsBase(env)}/values:batchGet?${qs}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(`Sheets batchGet failed: ${res.status} ${await res.text()}`);
  const data = await res.json() as { valueRanges?: { values?: string[][] }[] };
  return ranges.map((_, i) => data.valueRanges?.[i]?.values || []);
}

const CACHE_TTL_SECONDS = 300;

/** readRanges with a 5-minute edge-cache copy, for the public endpoints and link previews. */
export async function readRangesCached(env: Env, ranges: string[], cacheKey: string): Promise<string[][][]> {
  const cache = (caches as unknown as { default: Cache }).default;
  const key = new Request(`https://sheets-cache.internal/${cacheKey}`);
  const hit = await cache.match(key);
  if (hit) return hit.json();

  const values = await readRanges(env, ranges);
  await cache.put(key, new Response(JSON.stringify(values), { headers: { 'Cache-Control': `max-age=${CACHE_TTL_SECONDS}` } }));
  return values;
}
