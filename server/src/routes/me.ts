import { Router } from 'express';
import type { AuthConfig } from '../config.js';
import { requireSessionUser } from '../lib/auth.js';
import { clearSessionCookie } from '../lib/cookies.js';
import { parse } from '../lib/validate.js';
import { Blueprint } from '../models/blueprint.js';
import { Session } from '../models/session.js';
import { User } from '../models/user.js';
import { MeProposalsQuery } from '../schemas.js';
import { listMyActivity, listMyBlueprints, listMyProposals } from '../services/summaries.js';

export function meRouter(auth: AuthConfig | null): Router {
  const router = Router();

  router.get('/blueprints', async (_req, res) => {
    const user = requireSessionUser(res);
    res.json(await listMyBlueprints(user._id));
  });

  router.get('/proposals', async (req, res) => {
    const user = requireSessionUser(res);
    const { status } = parse(MeProposalsQuery, req.query);
    res.json(await listMyProposals(user._id, status));
  });

  router.get('/activity', async (_req, res) => {
    const user = requireSessionUser(res);
    res.json(await listMyActivity(user._id));
  });

  router.delete('/', async (_req, res) => {
    const user = requireSessionUser(res);
    await Session.deleteMany({ userId: user._id });
    await Blueprint.updateMany({ ownerUserId: user._id }, { $set: { ownerUserId: null, showAuthor: false } });
    await User.deleteOne({ _id: user._id });
    if (auth) clearSessionCookie(res, auth);
    res.status(204).end();
  });

  return router;
}
