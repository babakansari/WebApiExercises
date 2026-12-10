import type { Handlers } from '../generated/routes.js';

/** Handlers for the "Cart" tag. Replace the generated example responses with real logic. */
export const cartHandlers = {
  /** POST /v1/cart/items - Add a product to a cart */
  addCartItem: () => ({
    cartId: 'cart-123',
    sku: 'DOMAIN-001',
    quantity: 1,
    unitPrice: { sku: 'DOMAIN-001', amountMinor: 1299, currency: 'USD' },
  }),
} satisfies Partial<Handlers>;
