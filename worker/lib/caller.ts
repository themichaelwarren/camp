/**
 * Who is calling: checks the Google access token a signed-in browser sends as
 * "Authorization: Bearer …". Camp is invite-only, so a caller must hold a token
 * issued to Camp's own OAuth client, for an email that is in the Users tab
 * (added by an invite, or by an earlier sign-in) or in ADMIN_EMAILS.
 */
import type { Env } from './env';
import { json } from './http';
import { readRanges } from './sheets';

interface TokenInfo {
  aud?: string;
  azp?: string;
  email?: string;
  email_verified?: string;
}

// Verified tokens, reused for 5 minutes
const verifiedTokens = new Map<string, { email: string; until: number }>();

async function emailForToken(token: string, env: Env): Promise<string | null> {
  const cached = verifiedTokens.get(token);
  if (cached && Date.now() < cached.until) return cached.email;

  const resp = await fetch(`https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(token)}`);
  if (!resp.ok) return null;
  const info = await resp.json() as TokenInfo;
  // Any Google app's token passes tokeninfo: only accept ones issued to Camp
  if (!env.VITE_GOOGLE_CLIENT_ID || (info.aud !== env.VITE_GOOGLE_CLIENT_ID && info.azp !== env.VITE_GOOGLE_CLIENT_ID)) return null;
  if (!info.email || info.email_verified !== 'true') return null;

  const email = info.email.toLowerCase();
  verifiedTokens.set(token, { email, until: Date.now() + 5 * 60 * 1000 });
  if (verifiedTokens.size > 200) {
    const now = Date.now();
    for (const [k, v] of verifiedTokens) if (now >= v.until) verifiedTokens.delete(k);
  }
  return email;
}

// Emails in the Users tab (column C), re-read at most once a minute, or sooner
// (at most every 10 s) when an unknown email arrives, so a fresh invite works at once
let members: { emails: Set<string>; readAt: number } | null = null;

async function memberEmails(env: Env, maxAgeMs: number): Promise<Set<string>> {
  if (members && Date.now() - members.readAt < maxAgeMs) return members.emails;
  const [rows] = await readRanges(env, ['Users!C2:C2000']);
  members = { emails: new Set(rows.map(r => (r[0] || '').trim().toLowerCase()).filter(Boolean)), readAt: Date.now() };
  return members.emails;
}

async function isInvited(email: string, env: Env): Promise<boolean> {
  const admins = (env.ADMIN_EMAILS || '').split(',').map(e => e.trim().toLowerCase()).filter(Boolean);
  if (admins.includes(email)) return true;
  if ((await memberEmails(env, 60_000)).has(email)) return true;
  return (await memberEmails(env, 10_000)).has(email);
}

/**
 * The caller's email, or the response to send back instead:
 * 401 for a missing, expired or foreign token, 403 not_invited for an email not on the list.
 */
export async function requireMember(request: Request, env: Env): Promise<{ email: string } | { response: Response }> {
  const auth = request.headers.get('Authorization');
  const email = auth?.startsWith('Bearer ') ? await emailForToken(auth.slice(7), env) : null;
  if (!email) return { response: json({ error: 'Unauthorized' }, { status: 401 }) };
  if (!(await isInvited(email, env))) return { response: json({ error: 'not_invited', email }, { status: 403 }) };
  return { email };
}
