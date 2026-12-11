import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { newOwnerToken } from '../src/lib/capabilities.js';
import { Blueprint } from '../src/models/blueprint.js';
import { Revision } from '../src/models/revision.js';
import { bearer, createViaApi, SQL, testApp } from './helpers/api.js';
import { clearDb, startDb, stopDb } from './helpers/db.js';

let app: ReturnType<typeof testApp>;
beforeAll(async () => {
  app = testApp(await startDb());
  await Blueprint.syncIndexes();
  await Revision.syncIndexes();
});
afterAll(stopDb);
beforeEach(clearDb);

const fork = (slug: string, body: object = {}) => request(app).post(`/api/blueprints/${slug}/forks`).send(body);
const del = (slug: string, headers: Record<string, string>) => request(app).delete(`/api/blueprints/${slug}`).set(headers);

describe('POST /api/blueprints/:slug/forks', () => {
  it('copies the latest revision into a new blueprint with its own token and records the origin', async () => {
    const parent = await createViaApi(app, { title: 'Parent' });
    const res = await fork(parent.slug);
    expect(res.status).toBe(201);
    expect(res.body.slug).not.toBe(parent.slug);
    expect(res.body.ownerToken).not.toBe(parent.ownerToken);

    const child = await request(app).get(`/api/blueprints/${res.body.slug}`);
    expect(child.body).toMatchObject({ title: 'Parent', rev: 1, forkedFrom: { slug: parent.slug, rev: 1 }, ...SQL });
    const parentView = await request(app).get(`/api/blueprints/${parent.slug}`);
    expect(parentView.body.forkCount).toBe(1);
  });

  it('forks a specific revision', async () => {
    const parent = await createViaApi(app);
    await request(app)
      .post(`/api/blueprints/${parent.slug}/revisions`)
      .set(bearer(parent.ownerToken))
      .send({ ...SQL, querySql: 'SELECT 2;' });
    const res = await fork(parent.slug, { rev: 1 });
    const child = await request(app).get(`/api/blueprints/${res.body.slug}`);
    expect(child.body).toMatchObject({ querySql: SQL.querySql, forkedFrom: { slug: parent.slug, rev: 1 } });
  });

  it('a fork token cannot write to the parent', async () => {
    const parent = await createViaApi(app);
    const child = await fork(parent.slug);
    const res = await request(app)
      .post(`/api/blueprints/${parent.slug}/revisions`)
      .set(bearer(child.body.ownerToken))
      .send(SQL);
    expect(res.status).toBe(403);
  });

  it.each([
    ['an unknown blueprint', 'AAAAAAAAAAAAAAAAAAAAA', {}, 404],
    ['a revision that does not exist', null, { rev: 9 }, 404],
    ['an operator object as rev', null, { rev: { $gt: 0 } }, 400],
    ['an unknown field', null, { title: 'x' }, 400],
  ])('rejects forking %s', async (_label, slugOverride, body, status) => {
    const parent = await createViaApi(app);
    const res = await fork(slugOverride ?? parent.slug, body);
    expect(res.status).toBe(status);
    expect(await Blueprint.countDocuments()).toBe(1);
  });

  it('the fork survives deletion of its parent', async () => {
    const parent = await createViaApi(app);
    const child = await fork(parent.slug);
    expect((await del(parent.slug, bearer(parent.ownerToken))).status).toBe(204);
    const res = await request(app).get(`/api/blueprints/${child.body.slug}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ...SQL, forkedFrom: { slug: parent.slug, rev: 1 } });
  });
});

describe('DELETE /api/blueprints/:slug', () => {
  it('hard-deletes the blueprint and every revision', async () => {
    const { slug, ownerToken } = await createViaApi(app);
    await request(app).post(`/api/blueprints/${slug}/revisions`).set(bearer(ownerToken)).send(SQL);
    const bp = await Blueprint.findOne({ slug }).orFail();

    const res = await del(slug, bearer(ownerToken));
    expect(res.status).toBe(204);
    expect(await Blueprint.countDocuments({ _id: bp._id })).toBe(0);
    expect(await Revision.countDocuments({ blueprintId: bp._id })).toBe(0); // no orphans
    expect((await request(app).get(`/api/blueprints/${slug}`)).status).toBe(404);
    expect((await request(app).get(`/api/blueprints/${slug}?rev=1`)).status).toBe(404);
    expect((await del(slug, bearer(ownerToken))).status).toBe(404);
  });

  it('refuses without a token (401) or with the wrong one (403), and keeps the data', async () => {
    const { slug } = await createViaApi(app);
    expect((await del(slug, {})).status).toBe(401);
    expect((await del(slug, bearer(newOwnerToken()))).status).toBe(403);
    expect(await Blueprint.countDocuments({ slug })).toBe(1);
  });
});

describe('no listing', () => {
  it.each([['/api/blueprints'], ['/api/blueprints/'], ['/api/blueprints/recent'], ['/api/revisions']])('GET %s is 404', async (path) => {
    await createViaApi(app);
    expect((await request(app).get(path)).status).toBe(404);
  });
});
