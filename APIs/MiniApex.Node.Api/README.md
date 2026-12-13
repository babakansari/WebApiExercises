# MiniApex.Node.Api

Fastify 5 + TypeScript API generated from the contract in [`openapi/openapi.yaml`](./openapi/openapi.yaml).

## Quick start

```bash
npm run dev          # watch mode, http://localhost:3000 (docs at /docs, probe at /health)
npm run check        # typecheck + lint + tests
npm run build && npm start
```

Configuration comes from environment variables (see [`.env.example`](./.env.example); `.env` is loaded automatically).
With the development defaults, open `http://localhost:3000/docs`. Swagger calls the same
server without a token, so cross-origin requests are unnecessary. Set `CORS_ORIGINS` only
if a separate development frontend needs access.

## Contract-first workflow

1. Edit `openapi/openapi.yaml`.
2. Run `npm run generate`.
3. Implement the handlers in `src/handlers/<tag>.handlers.ts`.

| Path                             | Owner     | Purpose                                                                        |
| -------------------------------- | --------- | ------------------------------------------------------------------------------ |
| `openapi/openapi.yaml`           | you       | The API contract; also served at `/docs`                                       |
| `src/generated/`                 | generator | Types (`openapi-typescript`), JSON Schemas, typed routes                       |
| `src/handlers/<tag>.handlers.ts` | you       | Business logic; created once with the OAS example responses, never overwritten |
| `src/handlers/index.ts`          | generator | Wires the tag modules; compile error if an operation has no handler            |
| `test/generated/`                | generator | Contract tests for every operation                                             |
| `src/plugins/`, `src/app.ts`     | you       | Security headers, CORS, rate limiting, RFC 9457 errors, JWT auth, Swagger UI   |

Requests are validated against the contract (params, query, headers, body) and responses are serialized through
their schemas, so undeclared fields never leak. Errors use `application/problem+json` (RFC 9457).

## GraphQL

`POST /graphql` exposes a `price(sku: String!)` query backed by the same DynamoDB table as `GET /v1/prices/{sku}`,
with the same bearer authentication. When `DOCS_ENABLED=true`, the GraphiQL explorer is served at `/graphiql`.

## Authentication

Operations secured in the contract require an OAuth 2.0 / OIDC bearer JWT, validated with `jose` against `JWKS_URI`,
`JWT_ISSUER` and optional `JWT_AUDIENCE`. For local work set `AUTH_DISABLED=true` and bind
`HOST` to `127.0.0.1`, `::1`, or `localhost`. Disabling authentication is refused in production
or when binding to a non-loopback host. The original OpenAPI contract still requires bearer authentication.

## Docker

```bash
docker build -t mini-apex-api .
docker run --rm -p 3000:3000 -e JWKS_URI=... -e JWT_ISSUER=... mini-apex-api
```
