/**
 * GET /api/public-data — what signed-out visitors see: assignments, songs, campers,
 * collaborators, BOCAs and status updates, read in one batch through the shared cache.
 * Only public songs are included, and email addresses are replaced with pseudonyms
 * (lib/privacy.ts).
 */
import type { CampFunction } from '../lib/env';
import { json } from '../lib/http';
import { maskEmails } from '../lib/privacy';
import { readRangesCached } from '../lib/sheets';

const RANGES = [
  'Assignments!A2:N1000',
  'Submissions!A2:S1000',
  'Users!A2:K1000',
  'Collaborators!A2:F5000',
  'BOCAs!A2:E5000',
  'StatusUpdates!A2:E5000',
];

export const onRequestGet: CampFunction = async ({ env, waitUntil }) => {
  const [assignments, allSubmissions, campers, allCollaborators, allBocas, statusUpdates] = await readRangesCached(env, RANGES, waitUntil);

  // Only songs marked public (Submissions Q) and not deleted (N), and the rows that hang off them;
  // private and camp-only ("shared") songs never leave the server for signed-out visitors
  const submissions = allSubmissions.filter(r => r[16] === 'public' && !r[13]);
  const publicIds = new Set(submissions.map(r => r[0]));
  const collaborators = allCollaborators.filter(r => publicIds.has(r[1]));
  const bocas = allBocas.filter(r => publicIds.has(r[2]));

  const data = await maskEmails(
    { assignments, submissions, campers, collaborators, bocas, statusUpdates },
    // Name columns (Users B, Submissions D, Collaborators D, StatusUpdates C) show "Camper" instead
    { campers: [1], submissions: [3], collaborators: [3], statusUpdates: [2] },
    env,
  );
  return json(
    data,
    { headers: { 'Cache-Control': 'public, max-age=120' } }
  );
};
