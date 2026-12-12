import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand } from '@aws-sdk/lib-dynamodb';
import type { Handlers } from '../generated/routes.js';
import { HttpError } from '../lib/errors.js';

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}));

/** Handlers for the "Prices" tag. */
export const pricesHandlers = {
  /** GET /v1/prices/{sku} - Get the current price of a product */
  getPrice: async (request) => {
    const { sku } = request.params;
    const { Item } = await db.send(
      new GetCommand({ TableName: process.env.PRICES_TABLE_NAME ?? 'ProductPrices', Key: { sku } }),
    );
    if (!Item) throw new HttpError(404, `No price found for sku '${sku}'`);

    return {
      sku: Item.sku as string,
      amountMinor: Number(Item.amountMinor),
      currency: Item.currency as string,
    };
  },
} satisfies Partial<Handlers>;
