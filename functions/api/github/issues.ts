/**
 * /api/github/issues — the Feedback page's list of issues (GET) and new reports (POST)
 * on themichaelwarren/camp.
 */
import type { CampFunction, Env } from '../../lib/env';
import { verifyCallerToken } from '../../lib/caller';
import { json } from '../../lib/http';

const REPO_ISSUES = 'https://api.github.com/repos/themichaelwarren/camp/issues';

const githubHeaders = (env: Env) => ({
  Authorization: `Bearer ${env.GITHUB_PAT}`,
  Accept: 'application/vnd.github.v3+json',
  'User-Agent': 'camp-pages',
});

export const onRequestGet: CampFunction = async ({ env }) => {
  const [openRes, closedRes] = await Promise.all([
    fetch(`${REPO_ISSUES}?state=open&per_page=100`, { headers: githubHeaders(env) }),
    fetch(`${REPO_ISSUES}?state=closed&per_page=100`, { headers: githubHeaders(env) }),
  ]);
  if (!openRes.ok || !closedRes.ok) return json({ error: 'Failed to fetch issues' }, { status: 502 });

  const [open, closed] = await Promise.all([openRes.json() as Promise<any[]>, closedRes.json() as Promise<any[]>]);
  const issues = [...open, ...closed].filter(i => !i.pull_request);
  return json(issues, { headers: { 'Cache-Control': 'public, max-age=60' } });
};

export const onRequestPost: CampFunction = async ({ request, env }) => {
  if (!(await verifyCallerToken(request.headers.get('Authorization')))) {
    return json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json() as { title: string; body: string; labels: string[]; submittedBy: string };
  if (!body.title?.trim()) return json({ error: 'Title is required' }, { status: 400 });

  const issueBody = body.body
    ? `${body.body}\n\n---\n*Submitted by: ${body.submittedBy}*`
    : `*Submitted by: ${body.submittedBy}*`;

  const resp = await fetch(REPO_ISSUES, {
    method: 'POST',
    headers: { ...githubHeaders(env), 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: body.title, body: issueBody, labels: body.labels || [] }),
  });
  if (!resp.ok) return json({ error: 'GitHub API error', details: await resp.text() }, { status: resp.status });

  const issue = await resp.json() as { number: number; html_url: string };
  return json({ number: issue.number, html_url: issue.html_url });
};
