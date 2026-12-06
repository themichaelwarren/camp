/**
 * GET /api/public-data — what signed-out visitors see: assignments, songs, campers,
 * collaborators, BOCAs and status updates, read in one batch through the shared cache.
 */
import type { CampFunction } from '../lib/env';
import { json } from '../lib/http';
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
  const [assignments, submissions, campers, collaborators, bocas, statusUpdates] = await readRangesCached(env, RANGES, waitUntil);
  return json(
    { assignments, submissions, campers, collaborators, bocas, statusUpdates },
    { headers: { 'Cache-Control': 'public, max-age=120' } }
  );
};
