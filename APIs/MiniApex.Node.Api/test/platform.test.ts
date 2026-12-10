import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { meta } from '../src/generated/meta.js';

describe('platform', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp(
      loadConfig({ NODE_ENV: 'test', AUTH_DISABLED: 'true', LOG_LEVEL: 'silent' }),
    );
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
    expect(res.json()).toMatchObject({
      servers: [{ url: '/' }],
      security: [],
    });
  });

  it('serves the price without a token and without allowing cross-origin requests by default', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/v1/prices/DOMAIN-001',
      headers: { origin: 'https://other.example' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('retains the original Swagger security when authentication is enabled', async () => {
    const securedApp = await buildApp(
      loadConfig({
        NODE_ENV: 'production',
        LOG_LEVEL: 'silent',
        JWT_ISSUER: 'https://issuer.invalid',
        JWKS_URI: 'https://issuer.invalid/.well-known/jwks.json',
      }),
    );
    try {
      const res = await securedApp.inject({ method: 'GET', url: '/docs/json' });
      expect(res.json()).toMatchObject({
        servers: [{ url: 'https://api.example.com' }],
        security: [{ bearerAuth: [] }],
      });
    } finally {
      await securedApp.close();
    }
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

  it('refuses to disable authentication on a non-loopback host', () => {
    expect(() =>
      loadConfig({ NODE_ENV: 'development', AUTH_DISABLED: 'true', HOST: '0.0.0.0' }),
    ).toThrow(/loopback/);
  });

  it('defaults to loopback when authentication is disabled', () => {
    expect(loadConfig({ NODE_ENV: 'development', AUTH_DISABLED: 'true' }).HOST).toBe('127.0.0.1');
  });
});
