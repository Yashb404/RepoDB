import { Router } from 'express';
import { create, createRevision, fork, history, remove, show } from '../controllers/blueprints.js';

// Express 5 passes rejected promises from async handlers to the error handler; no wrapper needed.
// There is deliberately no GET / (no listing): a slug is the only way in.
export function blueprintsRouter(): Router {
  const router = Router();
  router.post('/', create);
  router.get('/:slug', show);
  router.delete('/:slug', remove); // owner
  router.get('/:slug/revisions', history);
  router.post('/:slug/revisions', createRevision); // owner
  router.post('/:slug/forks', fork);
  return router;
}
