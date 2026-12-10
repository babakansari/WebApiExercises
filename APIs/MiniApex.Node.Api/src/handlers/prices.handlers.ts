import type { Handlers } from '../generated/routes.js';

/** Handlers for the "Prices" tag. Replace the generated example responses with real logic. */
export const pricesHandlers = {
  /** GET /v1/prices/{sku} - Get the current price of a product */
  getPrice: () => ({ sku: 'DOMAIN-001', amountMinor: 1299, currency: 'USD' }),
} satisfies Partial<Handlers>;
