import { createRemoteJWKSet, errors as joseErrors, jwtVerify, type JWTPayload } from 'jose';
import fp from 'fastify-plugin';
import type { onRequestAsyncHookHandler } from 'fastify';
import type { Config } from '../config.js';
import { HttpError } from '../lib/errors.js';

declare module 'fastify' {
  interface FastifyInstance {
    /** Returns an onRequest hook (runs before validation) that requires a valid bearer token (and, optionally, scopes). */
    authenticate: (requiredScopes?: readonly string[]) => onRequestAsyncHookHandler;
  }
  interface FastifyRequest {
    auth?: JWTPayload;
  }
}

const unauthorized = (message: string) =>
  new HttpError(401, message);

export const authPlugin = fp<{ config: Config }>(
  (app, { config }) => {
    const jwks =
      !config.AUTH_DISABLED && config.JWKS_URI
        ? createRemoteJWKSet(new URL(config.JWKS_URI))
        : undefined;

    app.decorateRequest('auth', undefined);
    app.decorate(
      'authenticate',
      (requiredScopes: readonly string[] = []): onRequestAsyncHookHandler =>
        async (request, reply) => {
          if (config.AUTH_DISABLED || !jwks) return;

          const [scheme, token] = (request.headers.authorization ?? '').split(' ');
          if (scheme?.toLowerCase() !== 'bearer' || !token) {
            void reply.header('WWW-Authenticate', 'Bearer');
            throw unauthorized('Missing or malformed bearer token');
          }

          let payload: JWTPayload;
          try {
            ({ payload } = await jwtVerify(token, jwks, {
              issuer: config.JWT_ISSUER,
              audience: config.JWT_AUDIENCE,
            }));
          } catch (error) {
            void reply.header('WWW-Authenticate', 'Bearer error="invalid_token"');
            if (error instanceof joseErrors.JOSEError) throw unauthorized('Invalid access token');
            throw new HttpError(503, 'Unable to validate access token', { cause: error });
          }

          const granted = new Set(
            typeof payload.scope === 'string' ? payload.scope.split(' ') : [],
          );
          if (requiredScopes.some((scope) => !granted.has(scope))) {
            throw new HttpError(403, 'Insufficient scope');
          }
          request.auth = payload;
        },
    );
  },
  { name: 'auth' },
);
