import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { meta } from '../src/generated/meta.js';

describe('platform', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp(loadConfig({ NODE_ENV: 'test', AUTH_DISABLED: 'true', LOG_LEVEL: 'silent' }));
  });
  afterAll(() => app.close());

  it('reports health', async () => {
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok' });
  });

  it('answers unknown routes with an RFC 9457 problem', async () => {
    const res = await app.inject({ method: 'GET', url: `${meta.routePrefix}/__does-not-exist__` });
    expect(res.statusCode).toBe(404);
    expect(res.headers['content-type']).toContain('application/problem+json');
    expect(res.json()).toMatchObject({ status: 404, title: 'Not Found' });
  });

  it('serves the OpenAPI contract', async () => {
    const res = await app.inject({ method: 'GET', url: '/docs/json' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toHaveProperty('openapi');
  });
});

describe('configuration', () => {
  it('refuses to disable authentication in production', () => {
    expect(() => loadConfig({ NODE_ENV: 'production', AUTH_DISABLED: 'true' })).toThrow(
      /AUTH_DISABLED/,
    );
  });

  it('requires JWKS settings when authentication is enabled', () => {
    expect(() => loadConfig({ NODE_ENV: 'production' })).toThrow(/JWKS_URI/);
  });
});
