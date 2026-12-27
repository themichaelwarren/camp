/**
 * GET /api/drive/:id — streams a link-shared Drive file (song audio, artwork) so the
 * player can fetch it same-origin.
 *
 * GET /api/drive/:id?w=400 — a small thumbnail of an image (covers, profile photos),
 * cached at Cloudflare's edge so repeat views don't go back to Drive.
 */
import type { CampFunction } from '../lib/env';

// Only a few sizes exist, so the edge cache holds a handful of copies per image.
const THUMB_WIDTHS = [200, 400, 800, 1600];
const THUMB_CACHE_CONTROL = 'public, max-age=604800';

const thumbnail = async (fileId: string, width: number, request: Request, waitUntil: (p: Promise<unknown>) => void): Promise<Response | null> => {
  const bucket = THUMB_WIDTHS.find(w => w >= width) ?? THUMB_WIDTHS[THUMB_WIDTHS.length - 1];
  const cache = (caches as unknown as { default: Cache }).default;
  const key = new Request(`${new URL(request.url).origin}/api/drive/${fileId}?w=${bucket}`);

  const hit = await cache.match(key);
  if (hit) return hit;

  const resp = await fetch(`https://drive.google.com/thumbnail?id=${fileId}&sz=w${bucket}`, { redirect: 'follow' });
  const type = resp.headers.get('Content-Type') || '';
  if (!resp.ok || !type.startsWith('image/')) return null; // not shared, not an image: fall back to the full file

  const body = await resp.arrayBuffer();
  const out = new Response(body, { headers: { 'Content-Type': type, 'Cache-Control': THUMB_CACHE_CONTROL } });
  waitUntil(cache.put(key, out.clone()));
  return out;
};

export const onRequestGet: CampFunction = async ({ params, env, request, waitUntil }) => {
  const fileId = String(params.id);
  if (!/^[\w-]+$/.test(fileId)) return new Response('Invalid file ID', { status: 400 });

  const width = Number(new URL(request.url).searchParams.get('w'));
  if (width > 0) {
    const thumb = await thumbnail(fileId, width, request, waitUntil).catch(() => null);
    if (thumb) return thumb;
  }

  const resp = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media&key=${env.VITE_GOOGLE_API_KEY}`);
  if (!resp.ok) return new Response('File not found', { status: resp.status });

  return new Response(resp.body, {
    headers: {
      'Content-Type': resp.headers.get('Content-Type') || 'application/octet-stream',
      'Cache-Control': 'public, max-age=3600',
    },
  });
};
