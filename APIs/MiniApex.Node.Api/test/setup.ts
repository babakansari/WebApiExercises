import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { beforeEach, vi } from 'vitest';

// Tests never reach AWS: every DynamoDB call is stubbed with a known price.
beforeEach(() => {
  vi.spyOn(DynamoDBDocumentClient.prototype, 'send').mockResolvedValue({
    Item: { sku: 'DOMAIN-001', amountMinor: 1299, currency: 'USD' },
  } as never);
});
