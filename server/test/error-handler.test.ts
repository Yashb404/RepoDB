import express from 'express';
import { pino } from 'pino';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AppError } from '../src/errors.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { requestId } from '../src/middleware/requestId.js';

// A minimal real Express app, so we can make routes throw on purpose.
function appThatThrows(err: unknown) {
  const app = express();
  app.use(requestId);
  app.get('/boom', () => {
    throw err;
  });
  app.use(errorHandler(pino({ level: 'silent' })));
  return app;
}

describe('errorHandler', () => {
  it('maps an AppError to its status, code, message and details', async () => {
    const err = new AppError('SECRET_DETECTED', 'Secrets detected', [{ rule: 'private-key', line: 3 }]);
    const res = await request(appThatThrows(err)).get('/boom');
    expect(res.status).toBe(422);
    expect(res.body.error).toMatchObject({ code: 'SECRET_DETECTED', message: 'Secrets detected', details: [{ rule: 'private-key', line: 3 }] });
  });

  it('turns unknown errors into 500 INTERNAL without leaking the message or stack', async () => {
    const res = await request(appThatThrows(new Error('db password is hunter2'))).get('/boom');
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('INTERNAL');
    expect(JSON.stringify(res.body)).not.toContain('hunter2');
    expect(JSON.stringify(res.body)).not.toContain('at ');
  });
});
