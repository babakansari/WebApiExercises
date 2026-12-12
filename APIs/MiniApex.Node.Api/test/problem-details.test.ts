import Fastify from 'fastify';
import { describe, expect, it } from 'vitest';
import { HttpError } from '../src/lib/errors.js';
import { problemDetailsPlugin } from '../src/plugins/problem-details.js';

async function build(exposeServerErrors: boolean) {
  const app = Fastify({ logger: false });
  await app.register(problemDetailsPlugin, { exposeServerErrors });
  app.get('/boom', () => {
    throw new HttpError(500, 'database exploded');
  });
  app.get('/missing', () => {
    throw new HttpError(404, 'No such thing');
  });
  return app;
}

describe('problem details for server errors', () => {
  it('hides the message of 500 errors by default', async () => {
    const res = await (await build(false)).inject({ method: 'GET', url: '/boom' });
    expect(res.statusCode).toBe(500);
    expect(res.headers['content-type']).toContain('application/problem+json');
    expect(res.json()).toMatchObject({ status: 500, detail: 'An unexpected error occurred.' });
  });

  it('exposes the message of 500 errors when enabled', async () => {
    const res = await (await build(true)).inject({ method: 'GET', url: '/boom' });
    expect(res.json()).toMatchObject({ status: 500, detail: 'database exploded' });
  });

  it('always returns the message of client errors', async () => {
    const res = await (await build(false)).inject({ method: 'GET', url: '/missing' });
    expect(res.json()).toMatchObject({ status: 404, detail: 'No such thing' });
  });
});
