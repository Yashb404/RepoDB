import { RULES } from '@repodb/scanner';
import { Router } from 'express';
import { connectDb, pingDb } from '../db.js';

export function healthRouter(mongoUri: string): Router {
  const router = Router();

  router.get('/', async (_req, res) => {
    // scannerRules proves the shared workspace package is bundled into this deployment.
    const scannerRules = RULES.length;
    try {
      await connectDb(mongoUri);
      await pingDb();
      res.json({ status: 'ok', db: 'up', scannerRules });
    } catch {
      res.status(503).json({ status: 'degraded', db: 'down', scannerRules });
    }
  });

  return router;
}
