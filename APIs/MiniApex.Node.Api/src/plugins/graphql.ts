import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand } from '@aws-sdk/lib-dynamodb';
import fp from 'fastify-plugin';
import mercurius from 'mercurius';

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}));

const schema = `
  type Price {
    sku: String!
    amountMinor: Int!
    currency: String!
  }

  type Query {
    price(sku: String!): Price
  }
`;

const sampleQuery = `{
  price(sku: "DOMAIN-0031") {
    sku
    amountMinor
    currency
  }
}`;

const seedSampleQuery = `if (!localStorage.getItem('graphiql:query')) localStorage.setItem('graphiql:query', ${JSON.stringify(sampleQuery)});`;

const graphiqlCsp = [
  "default-src 'self'",
  "script-src 'self' https://unpkg.com",
  "style-src 'self' 'unsafe-inline' https://unpkg.com",
  "img-src 'self' data:",
  "font-src 'self' https: data:",
  "connect-src 'self'",
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'self'",
].join('; ');

/** GraphQL endpoint at /graphql; a missing sku resolves to null. */
export const graphqlPlugin = fp<{ graphiql: boolean }>(
  async (app, { graphiql }) => {
    // Same auth as the REST routes, applied before the GraphQL request is parsed.
    const authenticate = app.authenticate();
    app.addHook('onRequest', async function (request, reply) {
      if (request.url.split('?')[0] === '/graphql') await authenticate.call(this, request, reply);
    });

    if (graphiql) {
      // Mercurius' GraphiQL page loads React and GraphiQL from unpkg, which helmet's default CSP blocks.
      app.addHook('onRequest', (request, reply, done) => {
        if (request.url.startsWith('/graphiql')) {
          void reply.header('Content-Security-Policy', graphiqlCsp);
        }
        done();
      });

      // Mercurius has no default-query option; seed GraphiQL's stored query before it starts.
      app.addHook('onSend', (request, _reply, payload, done) => {
        done(
          null,
          request.url.split('?')[0] === '/graphiql/config.js' && typeof payload === 'string'
            ? `${payload};\n${seedSampleQuery}`
            : payload,
        );
      });
    }

    await app.register(mercurius, {
      schema,
      path: '/graphql',
      graphiql,
      resolvers: {
        Query: {
          price: async (_root: unknown, { sku }: { sku: string }) => {
            const { Item } = await db.send(
              new GetCommand({
                TableName: process.env.PRICES_TABLE_NAME ?? 'ProductPrices',
                Key: { sku },
              }),
            );
            if (!Item) return null;

            return {
              sku: Item.sku as string,
              amountMinor: Number(Item.amountMinor),
              currency: Item.currency as string,
            };
          },
        },
      },
    });
  },
  { name: 'graphql', dependencies: ['auth'] },
);
