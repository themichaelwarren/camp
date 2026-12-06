/**
 * Link previews: for /songs/:slug, /prompts/:slug and /assignments/:slug, serve the SPA's
 * index.html with that item's title, description and artwork in the meta tags.
 */
import type { CampFunction, Env } from './env';
import { esc } from './http';
import { readRangesCached } from './sheets';

interface OgMeta {
  title: string;
  description: string;
  image?: string;
  url: string;
}

const SUBMISSIONS = 'Submissions!A2:S1000';
const ASSIGNMENTS = 'Assignments!A2:N1000';
const PROMPTS = 'Prompts!A2:J1000';

// Slugs end in the last 6 characters of the row id (see makeSlug in router.ts)
const findByShortId = (rows: string[][], shortId: string) => rows.find(r => r[0]?.endsWith(shortId)) || null;

async function getOgMeta(env: Env, segment: string, shortId: string, url: string, waitUntil: (p: Promise<unknown>) => void): Promise<OgMeta | null> {
  if (segment === 'songs') {
    const [submissions, assignments] = await readRangesCached(env, [SUBMISSIONS, ASSIGNMENTS], waitUntil, 300);
    const row = findByShortId(submissions, shortId);
    if (!row || row[13]) return null; // missing or deleted

    const camperName = row[3] || 'Anonymous';
    // row[11] is artworkFileId; legacy rows kept it in row[10]
    const isLegacy = row[10] && !Number.isFinite(parseInt(row[10], 10));
    const artworkFileId = isLegacy ? row[10] : row[11] || '';
    const assignmentTitle = assignments.find(r => r[0] === row[1])?.[2] || '';
    return {
      title: row[4] || 'Untitled Song',
      description: `A song by ${camperName}${assignmentTitle ? ` · ${assignmentTitle}` : ''}`,
      image: artworkFileId ? `https://drive.google.com/thumbnail?id=${artworkFileId}&sz=w600` : undefined,
      url,
    };
  }

  if (segment === 'prompts') {
    const [prompts] = await readRangesCached(env, [PROMPTS], waitUntil, 300);
    const row = findByShortId(prompts, shortId);
    if (!row || row[8]) return null;
    return { title: row[1] || 'Untitled Prompt', description: (row[2] || '').slice(0, 200), url };
  }

  if (segment === 'assignments') {
    const [assignments] = await readRangesCached(env, [ASSIGNMENTS], waitUntil, 300);
    const row = findByShortId(assignments, shortId);
    if (!row || row[10]) return null;
    return { title: row[2] || 'Untitled Assignment', description: (row[6] || '').slice(0, 200), url };
  }

  return null;
}

function injectOgTags(html: string, meta: OgMeta): string {
  const title = esc(meta.title);
  const description = esc(meta.description);
  html = html
    .replace(/<title>[^<]*<\/title>/, `<title>${title} · Camp</title>`)
    .replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${title}">`)
    .replace(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${description}">`)
    .replace(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${esc(meta.url)}">`)
    .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${description}">`)
    .replace(/<meta name="twitter:title" content="[^"]*">/, `<meta name="twitter:title" content="${title}">`)
    .replace(/<meta name="twitter:description" content="[^"]*">/, `<meta name="twitter:description" content="${description}">`);
  if (meta.image) {
    const image = esc(meta.image);
    html = html
      .replace(/<meta property="og:image" content="[^"]*">/, `<meta property="og:image" content="${image}">`)
      .replace(/<meta name="twitter:image" content="[^"]*">/, `<meta name="twitter:image" content="${image}">`);
  }
  return html;
}

// Not named onRequest*: files under functions/ that export those become routes themselves
export const handleDetailPage: CampFunction = async ({ request, env, next, waitUntil }) => {
  const res = await next();
  if (!(res.headers.get('Content-Type') || '').includes('text/html')) return res;

  const url = new URL(request.url);
  const [segment, slug] = url.pathname.split('/').filter(Boolean);
  if (!slug) return res;

  try {
    const meta = await getOgMeta(env, segment, slug.slice(-6), url.toString(), waitUntil);
    if (!meta) return res;
    const headers = new Headers(res.headers);
    headers.delete('Content-Length');
    return new Response(injectOgTags(await res.text(), meta), { status: res.status, headers });
  } catch (err) {
    // A preview is a nicety: on any failure serve the page as it is
    console.error('Link preview failed', err);
    return res;
  }
};
