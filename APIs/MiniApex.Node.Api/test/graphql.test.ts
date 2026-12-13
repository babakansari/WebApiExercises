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

const query = 'query ($sku: String!) { price(sku: $sku) { sku amountMinor currency } }';

describe('POST /graphql', () => {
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

    const res = await app.inject({
      method: 'POST',
      url: '/graphql',
      payload: { query, variables: { sku: 'ABC-1' } },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      data: { price: { sku: 'ABC-1', amountMinor: 250, currency: 'EUR' } },
    });
    expect(send.mock.calls[0]?.[0]).toMatchObject({ input: { Key: { sku: 'ABC-1' } } });
  });

  it('returns null when the sku does not exist', async () => {
    send.mockResolvedValueOnce({});

    const res = await app.inject({
      method: 'POST',
      url: '/graphql',
      payload: { query, variables: { sku: 'MISSING' } },
    });

    expect(res.json()).toEqual({ data: { price: null } });
  });
});
