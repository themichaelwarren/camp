/**
 * POST /api/sheets — the signed-in app's read/write proxy to the Camp spreadsheet,
 * run as the service account. Body: { action, range?, ranges?, values?, requests?, data? }.
 *
 * batchGet (the app's 30-second poll) goes through the shared cache (lib/sheets.ts), so
 * the poll costs the same quota however many campers are online. get and metadata stay
 * uncached: the app reads with them right before writing, using row positions.
 */
import type { CampFunction } from '../lib/env';
import { requireMember } from '../lib/caller';
import { getServiceAccountToken, SCOPE_SHEETS } from '../lib/google';
import { json } from '../lib/http';
import { batchGetUrl, cachedRead, markSheetChanged, sheetsBase, SheetsError } from '../lib/sheets';

interface SheetsProxyRequest {
  action: 'metadata' | 'get' | 'batchGet' | 'update' | 'append' | 'batchUpdate' | 'batchValueUpdate';
  range?: string;
  ranges?: string[];
  values?: unknown[][];
  requests?: unknown[];
  data?: unknown[];
  valueInputOption?: string;
}

export const onRequestPost: CampFunction = async ({ request, env, waitUntil }) => {
  const caller = await requireMember(request, env);
  if ('response' in caller) return caller.response;

  const body = await request.json() as SheetsProxyRequest;
  const saToken = await getServiceAccountToken(env, SCOPE_SHEETS);
  const base = sheetsBase(env);
  const headers = { Authorization: `Bearer ${saToken}`, 'Content-Type': 'application/json' };
  const valueInputOption = body.valueInputOption || 'USER_ENTERED';

  let url: string;
  let init: RequestInit = { headers };
  switch (body.action) {
    case 'metadata':
      url = base;
      break;
    case 'get':
      url = `${base}/values/${encodeURIComponent(body.range!)}`;
      break;
    case 'batchGet': {
      const batchUrl = batchGetUrl(env, body.ranges!);
      try {
        const { body: text, stale } = await cachedRead(`batchGet:${body.ranges!.join('|')}`, 10, async () => {
          const resp = await fetch(batchUrl, { headers });
          const text = await resp.text();
          if (!resp.ok) throw new SheetsError(resp.status, text);
          return text;
        }, waitUntil);
        return new Response(text, { headers: { 'Content-Type': 'application/json', ...(stale ? { 'X-Camp-Stale': '1' } : {}) } });
      } catch (err) {
        if (err instanceof SheetsError) return json({ error: { message: err.message } }, { status: err.status });
        throw err;
      }
    }
    case 'update':
      url = `${base}/values/${encodeURIComponent(body.range!)}?valueInputOption=${valueInputOption}`;
      init = { method: 'PUT', headers, body: JSON.stringify({ values: body.values }) };
      break;
    case 'append':
      url = `${base}/values/${encodeURIComponent(body.range!)}:append?valueInputOption=${valueInputOption}`;
      init = { method: 'POST', headers, body: JSON.stringify({ values: body.values }) };
      break;
    case 'batchUpdate':
      url = `${base}:batchUpdate`;
      init = { method: 'POST', headers, body: JSON.stringify({ requests: body.requests }) };
      break;
    case 'batchValueUpdate':
      url = `${base}/values:batchUpdate`;
      init = { method: 'POST', headers, body: JSON.stringify({ valueInputOption, data: body.data }) };
      break;
    default:
      return json({ error: `Unknown action: ${(body as { action?: string }).action}` }, { status: 400 });
  }

  const resp = await fetch(url, init);
  if (resp.ok && init.method) await markSheetChanged();
  return new Response(await resp.text(), { status: resp.status, headers: { 'Content-Type': 'application/json' } });
};
