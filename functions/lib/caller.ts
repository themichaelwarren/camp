/**
 * Checks the Google access token a signed-in browser sends as "Authorization: Bearer …".
 */
const verifiedTokens = new Map<string, number>();

export async function verifyCallerToken(authHeader: string | null): Promise<boolean> {
  if (!authHeader?.startsWith('Bearer ')) return false;
  const token = authHeader.slice(7);

  // Reuse a verification for 5 minutes
  const cached = verifiedTokens.get(token);
  if (cached && Date.now() < cached) return true;

  const resp = await fetch(`https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(token)}`);
  if (!resp.ok) return false;

  verifiedTokens.set(token, Date.now() + 5 * 60 * 1000);
  if (verifiedTokens.size > 100) {
    const now = Date.now();
    for (const [k, v] of verifiedTokens) if (now >= v) verifiedTokens.delete(k);
  }
  return true;
}
