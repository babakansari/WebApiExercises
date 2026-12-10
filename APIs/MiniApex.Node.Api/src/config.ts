import { z } from 'zod';

const bool = z.enum(['true', 'false']).transform((value) => value === 'true');

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    HOST: z.string().default('0.0.0.0'),
    PORT: z.coerce.number().int().min(0).max(65535).default(3000),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    TRUST_PROXY: bool.default(false),
    CORS_ORIGINS: z.string().default(''),
    RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),
    DOCS_ENABLED: bool.default(true),
    AUTH_DISABLED: bool.default(false),
    JWT_ISSUER: z.string().optional(),
    JWT_AUDIENCE: z.string().optional(),
    JWKS_URI: z.url().optional(),
  })
  .superRefine((env, ctx) => {
    if (env.AUTH_DISABLED) {
      if (env.NODE_ENV === 'production') {
        ctx.addIssue({
          code: 'custom',
          path: ['AUTH_DISABLED'],
          message: 'AUTH_DISABLED must not be true in production',
        });
      }
      if (!['localhost', '127.0.0.1', '::1'].includes(env.HOST)) {
        ctx.addIssue({
          code: 'custom',
          path: ['HOST'],
          message: 'HOST must be a loopback address when AUTH_DISABLED=true',
        });
      }
      return;
    }
    if (!env.JWKS_URI || !env.JWT_ISSUER) {
      ctx.addIssue({
        code: 'custom',
        path: ['JWKS_URI'],
        message: 'JWKS_URI and JWT_ISSUER are required unless AUTH_DISABLED=true',
      });
    }
  });

export type Config = z.infer<typeof schema>;

// Empty strings (e.g. "JWT_ISSUER=" in .env) count as unset.
export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  const cleaned = Object.fromEntries(Object.entries(env).filter(([, value]) => value !== ''));
  if (cleaned.AUTH_DISABLED === 'true' && !cleaned.HOST) cleaned.HOST = '127.0.0.1';
  const result = schema.safeParse(cleaned);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid configuration:\n${details}`);
  }
  return result.data;
}
