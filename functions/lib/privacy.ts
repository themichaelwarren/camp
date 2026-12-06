/**
 * Hides campers' email addresses from signed-out visitors. The app joins people by
 * email (song → camper, BOCA → giver, …), so each address becomes the same stable
 * pseudonym everywhere in the response, and those joins keep working. The client
 * never shows a pseudonym (see isHiddenEmail in utils.ts).
 */
import type { Env } from './env';

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
export const HIDDEN_EMAIL_DOMAIN = 'hidden.invalid';

// Display-name columns, by table, that some older rows filled with an email address
type NameColumns = Record<string, number[]>;

async function pseudonymFor(email: string, key: CryptoKey): Promise<string> {
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(email.toLowerCase()));
  const hex = [...new Uint8Array(mac)].slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('');
  return `${hex}@${HIDDEN_EMAIL_DOMAIN}`;
}

/**
 * Replace every email address in these tables with its pseudonym. Keyed with a server
 * secret, so a pseudonym can't be checked against a guessed address.
 */
export async function maskEmails<T extends Record<string, string[][]>>(tables: T, nameColumns: NameColumns, env: Env): Promise<T> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(`camp-public-email:${env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY}`),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );

  const found = new Set<string>();
  for (const rows of Object.values(tables)) {
    for (const row of rows) for (const cell of row) for (const m of String(cell ?? '').matchAll(EMAIL)) found.add(m[0].toLowerCase());
  }
  const pseudonyms = new Map<string, string>();
  await Promise.all([...found].map(async e => pseudonyms.set(e, await pseudonymFor(e, key))));

  const masked = {} as Record<string, string[][]>;
  for (const [name, rows] of Object.entries(tables)) {
    const names = new Set(nameColumns[name] || []);
    masked[name] = rows.map(row => row.map((cell, i) => {
      const text = String(cell ?? '');
      if (names.has(i) && new RegExp(`^${EMAIL.source}$`, 'i').test(text.trim())) return 'Camper';
      return text.replace(EMAIL, m => pseudonyms.get(m.toLowerCase())!);
    }));
  }
  return masked as T;
}
