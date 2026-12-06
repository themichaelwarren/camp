/**
 * GET /api/lyrics/:docId — a lyrics Google Doc as text segments with bold/italic,
 * read as the service account.
 */
import type { CampFunction } from '../../lib/env';
import { getServiceAccountToken, SCOPE_DOCS_READONLY } from '../../lib/google';
import { json } from '../../lib/http';

interface DocTextSegment {
  text: string;
  bold?: boolean;
  italic?: boolean;
}

export const onRequestGet: CampFunction = async ({ params, env }) => {
  const docId = String(params.id);
  if (!/^[\w-]+$/.test(docId)) return json({ error: 'Invalid doc ID' }, { status: 400 });

  const token = await getServiceAccountToken(env, SCOPE_DOCS_READONLY);
  const resp = await fetch(`https://docs.googleapis.com/v1/documents/${docId}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!resp.ok) return json({ error: 'Doc not found' }, { status: resp.status });

  const doc = await resp.json() as { body?: { content?: any[] } };
  const content = doc.body?.content || [];
  const segments: DocTextSegment[] = [];
  for (let i = 0; i < content.length; i++) {
    const block = content[i];
    if (!block.paragraph) continue;
    if (i > 1) segments.push({ text: '\n' });
    for (const el of block.paragraph.elements || []) {
      const text = el.textRun?.content?.replace(/\n$/, '') || '';
      if (text) {
        segments.push({ text, bold: el.textRun.textStyle?.bold || false, italic: el.textRun.textStyle?.italic || false });
      }
    }
  }

  return json(segments, { headers: { 'Cache-Control': 'public, max-age=300' } });
};
