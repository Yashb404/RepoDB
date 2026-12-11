import type { MyBlueprint } from '@repodb/contract';
import { Router } from 'express';
import type { AuthConfig } from '../config.js';
import { requireSessionUser } from '../lib/auth.js';
import { clearSessionCookie } from '../lib/cookies.js';
import { notExpired } from '../lib/mongo.js';
import { Blueprint } from '../models/blueprint.js';
import { Session } from '../models/session.js';
import { User } from '../models/user.js';

export function meRouter(auth: AuthConfig | null): Router {
  const router = Router();

  router.get('/blueprints', async (_req, res) => {
    const user = requireSessionUser(res);
    const docs = await Blueprint.find({ ownerUserId: user._id, ...notExpired() })
      .sort({ createdAt: -1 })
      .limit(100)
      .select('slug title latestRev forkCount forkedFrom showAuthor expiresAt createdAt -_id')
      .lean();

    res.json(
      docs.map(
        (b): MyBlueprint => ({
          slug: b.slug,
          title: b.title,
          latestRev: b.latestRev,
          forkCount: b.forkCount,
          forkedFrom: b.forkedFrom ?? null,
          showAuthor: Boolean(b.showAuthor),
          expiresAt: b.expiresAt.toISOString(),
          createdAt: b.createdAt.toISOString(),
        }),
      ),
    );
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
