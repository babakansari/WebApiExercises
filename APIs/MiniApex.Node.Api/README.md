# MiniApex.Node.Api

Fastify 5 + TypeScript API generated from the contract in [`openapi/openapi.yaml`](./openapi/openapi.yaml).
It exposes the same price data through two interfaces, backed by one DynamoDB table:

| Interface | Endpoint               | Notes                                                |
| --------- | ---------------------- | ---------------------------------------------------- |
| REST      | `GET /v1/prices/{sku}` | Contract-first; documented in Swagger UI at `/docs`  |
| REST      | `POST /v1/cart/items`  | Currently returns a fixed example response (stub)    |
| GraphQL   | `POST /graphql`        | `price(sku)` query; GraphiQL explorer at `/graphiql` |
| Probe     | `GET /health`          | Not authenticated or rate limited                    |

## Prerequisites

- Node.js 22 or newer (see [`.nvmrc`](./.nvmrc); `nvm use` picks it up) and npm.
- For real price data: an AWS account with the DynamoDB table from [`infra/`](./infra/README.md), and AWS
  credentials available locally (for example an `AWS_PROFILE`). The table needs `dynamodb:GetItem` access.
  Without AWS access the server still starts, but price lookups fail.
- Docker, only if you want to run the container image.

## Run it locally

```bash
npm install
cp .env.example .env     # development defaults: auth disabled, bound to 127.0.0.1, port 3000
npm run dev              # watch mode on http://localhost:3000
```

Then open:

| URL                              | What                                       |
| -------------------------------- | ------------------------------------------ |
| `http://localhost:3000/docs`     | Swagger UI for the REST API ("Try it out") |
| `http://localhost:3000/graphiql` | GraphiQL explorer for the GraphQL API      |
| `http://localhost:3000/health`   | Liveness probe, returns `{"status":"ok"}`  |

Other scripts:

```bash
npm run check            # typecheck + lint + tests (tests stub DynamoDB, no AWS needed)
npm test                 # tests only
npm run build && npm start   # compiled production-style run (reads .env if present)
npm run generate         # regenerate types, routes and contract tests from the OpenAPI file
```

## Configuration

Configuration comes from environment variables; `.env` is loaded automatically. See
[`.env.example`](./.env.example) for a starting point.

| Variable                    | Default          | Purpose                                                                           |
| --------------------------- | ---------------- | --------------------------------------------------------------------------------- |
| `NODE_ENV`                  | `development`    | `development`, `test` or `production`                                             |
| `HOST` / `PORT`             | `0.0.0.0` / 3000 | Bind address and port (`HOST` defaults to `127.0.0.1` when `AUTH_DISABLED=true`)  |
| `LOG_LEVEL`                 | `info`           | `fatal` … `trace`, or `silent`                                                    |
| `DOCS_ENABLED`              | `true`           | Serves Swagger UI (`/docs`) and GraphiQL (`/graphiql`); set `false` in production |
| `RATE_LIMIT_MAX`            | `300`            | Requests per minute per client                                                    |
| `CORS_ORIGINS`              | empty (off)      | Comma-separated allowed origins, or `*`. Only needed for a separate frontend      |
| `TRUST_PROXY`               | `false`          | Set `true` behind a trusted reverse proxy                                         |
| `AUTH_DISABLED`             | `false`          | Skips JWT validation; loopback only, never in production                          |
| `JWKS_URI`, `JWT_ISSUER`    | none             | Required unless `AUTH_DISABLED=true`                                              |
| `JWT_AUDIENCE`              | none             | Optional audience check                                                           |
| `PRICES_TABLE_NAME`         | `ProductPrices`  | DynamoDB table read by `getPrice` and the GraphQL `price` query                   |
| `AWS_REGION`, `AWS_PROFILE` | SDK defaults     | Region and credentials profile used by the AWS SDK                                |

## Prepare the DynamoDB table

The table (`ProductPrices`, partition key `sku` of type string) is defined in [`infra/`](./infra/README.md).
`./provision.sh` there deploys it to AWS and creates billable resources, so read that README first.

Once the table exists, add a price to query. Use the same profile and region as in your `.env`:

```bash
aws dynamodb put-item \
  --table-name ProductPrices \
  --item '{"sku":{"S":"DOMAIN-001"},"amountMinor":{"N":"1299"},"currency":{"S":"USD"}}'
```

Prices are stored in minor units (`1299` = 12.99 USD). Items need `sku`, `amountMinor` and `currency`.

## Use the REST API

With `AUTH_DISABLED=true` no token is needed:

```bash
curl -s http://localhost:3000/v1/prices/DOMAIN-001
# {"sku":"DOMAIN-001","amountMinor":1299,"currency":"USD"}

curl -s -X POST http://localhost:3000/v1/cart/items \
  -H 'content-type: application/json' \
  -H 'Idempotency-Key: 7ce4930e-2d13-4057-a0d0-41ca422be640' \
  -d '{"cartId":"cart-123","sku":"DOMAIN-001","quantity":1}'
```

- An unknown SKU returns `404`; invalid input returns `400`. Errors use `application/problem+json` (RFC 9457).
- `POST /v1/cart/items` is not implemented yet and returns a fixed example item.
- With authentication enabled, add `-H "Authorization: Bearer $TOKEN"`.
- Swagger UI at `/docs` offers the same calls from the browser.

## Use the GraphQL API

Schema:

```graphql
type Price {
  sku: String!
  amountMinor: Int!
  currency: String!
}

type Query {
  price(sku: String!): Price
}
```

**GraphiQL (browser).** Open `http://localhost:3000/graphiql`. A sample `price` query is preloaded; press the play
button or `Ctrl+Enter`. The sample is only set on the first visit; GraphiQL then keeps your last query in the
browser's local storage. GraphiQL loads its scripts from `unpkg.com`, so it needs internet access. When
authentication is enabled, add `{"Authorization": "Bearer <token>"}` in the **Headers** tab.

**curl.**

```bash
curl -s http://localhost:3000/graphql \
  -H 'content-type: application/json' \
  -d '{"query":"{ price(sku: \"DOMAIN-001\") { sku amountMinor currency } }"}'
# {"data":{"price":{"sku":"DOMAIN-001","amountMinor":1299,"currency":"USD"}}}
```

With variables:

```bash
curl -s http://localhost:3000/graphql \
  -H 'content-type: application/json' \
  -d '{"query":"query ($sku: String!) { price(sku: $sku) { amountMinor currency } }","variables":{"sku":"DOMAIN-001"}}'
```

Differences from the REST route: an unknown SKU returns `{"data":{"price":null}}` with HTTP 200 instead of
`404`, and you choose which fields to return. `/graphql` uses the same bearer authentication and rate limit as the
REST routes. It is not part of `openapi.yaml`.

## Authentication

Operations secured in the contract require an OAuth 2.0 / OIDC bearer JWT, validated with `jose` against `JWKS_URI`,
`JWT_ISSUER` and optional `JWT_AUDIENCE`. `/graphql` is protected the same way. For local work set
`AUTH_DISABLED=true` and bind `HOST` to `127.0.0.1`, `::1`, or `localhost`. Disabling authentication is refused in
production or when binding to a non-loopback host. The original OpenAPI contract still requires bearer authentication.

## Troubleshooting

| Symptom                                                   | Likely cause                                                                                                                                       |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Invalid configuration: ... JWKS_URI and JWT_ISSUER`      | `.env` is missing; copy `.env.example`, or set `AUTH_DISABLED=true` for local use                                                                  |
| `500` from `/v1/prices/{sku}` or a GraphQL `errors` entry | No AWS credentials or region, wrong `PRICES_TABLE_NAME`, or no `dynamodb:GetItem` permission. In development the response `detail` shows the cause |
| `404` / `price: null` for a SKU                           | The item is not in the table (SKUs are case-sensitive)                                                                                             |
| `/graphiql` page is blank                                 | No internet access to `unpkg.com`, or `DOCS_ENABLED=false`                                                                                         |
| `GET /graphql` in a browser says "Unknown query"          | Expected: GraphQL queries are sent with `POST`; use `/graphiql`                                                                                    |
| `401` responses                                           | Authentication is enabled; send a valid bearer token or set `AUTH_DISABLED=true` locally                                                           |

## Contract-first workflow

1. Edit `openapi/openapi.yaml`.
2. Run `npm run generate`.
3. Implement the handlers in `src/handlers/<tag>.handlers.ts`.

| Path                             | Owner     | Purpose                                                                               |
| -------------------------------- | --------- | ------------------------------------------------------------------------------------- |
| `openapi/openapi.yaml`           | you       | The API contract; also served at `/docs`                                              |
| `src/generated/`                 | generator | Types (`openapi-typescript`), JSON Schemas, typed routes                              |
| `src/handlers/<tag>.handlers.ts` | you       | Business logic; created once with the OAS example responses, never overwritten        |
| `src/handlers/index.ts`          | generator | Wires the tag modules; compile error if an operation has no handler                   |
| `test/generated/`                | generator | Contract tests for every operation                                                    |
| `src/plugins/`, `src/app.ts`     | you       | Security headers, CORS, rate limiting, RFC 9457 errors, JWT auth, Swagger UI, GraphQL |

Requests are validated against the contract (params, query, headers, body) and responses are serialized through
their schemas, so undeclared fields never leak. The GraphQL schema is hand-written in
`src/plugins/graphql.ts` and is not generated from the contract.

## Docker

The image runs with `NODE_ENV=production`, so authentication cannot be disabled and AWS credentials must be
supplied to the container.

```bash
docker build -t mini-apex-api .
docker run --rm -p 3000:3000 \
  -e JWKS_URI=... -e JWT_ISSUER=... \
  -e AWS_REGION=us-east-2 -e AWS_PROFILE=miniapex-dev \
  -v ~/.aws:/home/node/.aws:ro \
  mini-apex-api
```

Swagger UI and GraphiQL are also enabled in the container unless you pass `-e DOCS_ENABLED=false`.
