import { Router } from 'express';
import { claim, create, createRevision, fork, history, lookup, patch, regenerateKey, remove, show } from '../controllers/blueprints.js';
import { accept, decline, detail, list, propose } from '../controllers/proposals.js';

// Express 5 passes rejected promises from async handlers to the error handler; no wrapper needed.
// There is deliberately no GET / (no listing): a slug is the only way in.
export function blueprintsRouter(): Router {
  const router = Router();
  router.post('/lookup', lookup);
  router.post('/', create);
  router.get('/:slug', show);
  router.patch('/:slug', patch); // session owner
  router.delete('/:slug', remove); // owner (key or session)
  router.get('/:slug/revisions', history);
  router.post('/:slug/revisions', createRevision); // owner (key or session)
  router.post('/:slug/forks', fork);
  router.post('/:slug/claim', claim); // session + Bearer key
  router.post('/:slug/key', regenerateKey); // owner (key or session)
  router.post('/:slug/proposals', propose); // fork owner
  router.get('/:slug/proposals', list); // parent owner or ?from=<fork> owner
  router.get('/:slug/proposals/:n', detail); // parent owner or proposal fork owner
  router.post('/:slug/proposals/:n/accept', accept); // parent owner
  router.post('/:slug/proposals/:n/decline', decline); // parent owner
  return router;
}
