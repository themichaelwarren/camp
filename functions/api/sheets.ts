/**
 * POST /api/sheets — the signed-in app's read/write proxy to the Camp spreadsheet,
 * run as the service account. Body: { action, range?, ranges?, values?, requests?, data? }.
 */
import type { CampFunction } from '../lib/env';
import { verifyCallerToken } from '../lib/caller';
import { getServiceAccountToken, SCOPE_SHEETS } from '../lib/google';
import { json } from '../lib/http';
import { sheetsBase } from '../lib/sheets';

interface SheetsProxyRequest {
  action: 'metadata' | 'get' | 'batchGet' | 'update' | 'append' | 'batchUpdate' | 'batchValueUpdate';
  range?: string;
  ranges?: string[];
  values?: unknown[][];
  requests?: unknown[];
  data?: unknown[];
  valueInputOption?: string;
}

export const onRequestPost: CampFunction = async ({ request, env }) => {
  if (!(await verifyCallerToken(request.headers.get('Authorization')))) {
    return json({ error: 'Unauthorized' }, { status: 401 });
  }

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
    case 'batchGet':
      url = `${base}/values:batchGet?${body.ranges!.map(r => `ranges=${encodeURIComponent(r)}`).join('&')}`;
      break;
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
  return new Response(await resp.text(), { status: resp.status, headers: { 'Content-Type': 'application/json' } });
};
