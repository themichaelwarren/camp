/**
 * GET /api/drive/:id — streams a link-shared Drive file (song audio, artwork) so the
 * player can fetch it same-origin.
 */
import type { CampFunction } from '../../lib/env';

export const onRequestGet: CampFunction = async ({ params, env }) => {
  const fileId = String(params.id);
  if (!/^[\w-]+$/.test(fileId)) return new Response('Invalid file ID', { status: 400 });

  const resp = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media&key=${env.VITE_GOOGLE_API_KEY}`);
  if (!resp.ok) return new Response('File not found', { status: resp.status });

  return new Response(resp.body, {
    headers: {
      'Content-Type': resp.headers.get('Content-Type') || 'application/octet-stream',
      'Cache-Control': 'public, max-age=3600',
    },
  });
};
