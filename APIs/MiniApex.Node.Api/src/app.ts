import { fileURLToPath } from 'node:url';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import Fastify, { type FastifyInstance } from 'fastify';
import { loadConfig, type Config } from './config.js';
import { meta } from './generated/meta.js';
import { registerRoutes, schemas } from './generated/routes.js';
import { handlers } from './handlers/index.js';
import { authPlugin } from './plugins/auth.js';
import { graphqlPlugin } from './plugins/graphql.js';
import { problemDetailsPlugin } from './plugins/problem-details.js';

const specPath = fileURLToPath(new URL('../openapi/openapi.yaml', import.meta.url));

export async function buildApp(config: Config = loadConfig()): Promise<FastifyInstance> {
  const app = Fastify({
    logger: {
      level: config.LOG_LEVEL,
      redact: ['req.headers.authorization', 'req.headers.cookie'],
    },
    requestIdHeader: 'x-request-id',
    trustProxy: config.TRUST_PROXY,
    bodyLimit: 1024 * 1024,
    ajv: { customOptions: { coerceTypes: 'array', removeAdditional: true, useDefaults: true } },
  });

  await app.register(helmet);
  const origins = config.CORS_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  if (origins.length > 0) {
    await app.register(cors, { origin: origins.includes('*') ? true : origins });
  }
  await app.register(rateLimit, { max: config.RATE_LIMIT_MAX, timeWindow: '1 minute' });
  await app.register(problemDetailsPlugin, {
    exposeServerErrors: config.NODE_ENV === 'development',
  });
  await app.register(authPlugin, { config });
  await app.register(graphqlPlugin, { graphiql: config.DOCS_ENABLED });

  // Keep the published contract unchanged; adapt the local UI to the running server.
  if (config.DOCS_ENABLED) {
    await app.register(swagger, { mode: 'static', specification: { path: specPath, baseDir: '' } });
    await app.register(swaggerUi, {
      routePrefix: '/docs',
      ...(config.AUTH_DISABLED
        ? {
            transformSpecification: (specification) => ({
              ...specification,
              servers: [{ url: '/' }],
              security: [],
            }),
          }
        : {}),
    });
  }

  // Probes live outside the versioned API prefix and are not rate limited.
  app.get('/health', { config: { rateLimit: false }, logLevel: 'warn' }, () => ({ status: 'ok' }));

  for (const schema of schemas) app.addSchema(schema);
  await app.register(
    (api) => {
      registerRoutes(api, handlers);
      return Promise.resolve();
    },
    { prefix: meta.routePrefix },
  );

  return app;
}
