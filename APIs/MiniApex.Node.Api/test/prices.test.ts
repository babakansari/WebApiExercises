import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import type { FastifyInstance } from 'fastify';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from 'vitest';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';

describe('GET /v1/prices/{sku}', () => {
  let app: FastifyInstance;
  let send: MockInstance;

  beforeAll(async () => {
    app = await buildApp(
      loadConfig({ NODE_ENV: 'test', AUTH_DISABLED: 'true', LOG_LEVEL: 'silent' }),
    );
  });
  beforeEach(() => {
    send = vi.spyOn(DynamoDBDocumentClient.prototype, 'send');
  });
  afterAll(() => app.close());

  it('returns the price stored in DynamoDB', async () => {
    send.mockResolvedValueOnce({
      Item: { sku: 'ABC-1', amountMinor: 250, currency: 'EUR', extra: 'ignored' },
    });

    const res = await app.inject({ method: 'GET', url: '/v1/prices/ABC-1' });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ sku: 'ABC-1', amountMinor: 250, currency: 'EUR' });
    expect(send.mock.calls[0]?.[0]).toMatchObject({ input: { Key: { sku: 'ABC-1' } } });
  });

  it('returns 404 when the sku does not exist', async () => {
    send.mockResolvedValueOnce({});

    const res = await app.inject({ method: 'GET', url: '/v1/prices/MISSING' });

    expect(res.statusCode).toBe(404);
    expect(res.headers['content-type']).toContain('application/problem+json');
  });
});
