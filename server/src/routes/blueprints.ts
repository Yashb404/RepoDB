import { Router } from 'express';
import { claim, create, createRevision, fork, history, patch, regenerateKey, remove, show } from '../controllers/blueprints.js';

// Express 5 passes rejected promises from async handlers to the error handler; no wrapper needed.
// There is deliberately no GET / (no listing): a slug is the only way in.
export function blueprintsRouter(): Router {
  const router = Router();
  router.post('/', create);
  router.get('/:slug', show);
  router.patch('/:slug', patch); // session owner
  router.delete('/:slug', remove); // owner (key or session)
  router.get('/:slug/revisions', history);
  router.post('/:slug/revisions', createRevision); // owner (key or session)
  router.post('/:slug/forks', fork);
  router.post('/:slug/claim', claim); // session + Bearer key
  router.post('/:slug/key', regenerateKey); // owner (key or session)
  return router;
}
