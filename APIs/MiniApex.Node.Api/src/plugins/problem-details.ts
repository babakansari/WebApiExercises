import { STATUS_CODES } from 'node:http';
import fp from 'fastify-plugin';
import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';

/** RFC 9457 problem details. */
interface ProblemDetail {
  type: string;
  title: string;
  status: number;
  detail?: string;
  instance?: string;
  traceId: string;
  errors?: { location: string; message: string }[];
}

function sendProblem(reply: FastifyReply, request: FastifyRequest, problem: ProblemDetail) {
  return reply.code(problem.status).type('application/problem+json').send(problem);
}

const pathOf = (url: string) => url.split('?')[0] ?? url;

export interface ProblemDetailsOptions {
  /** Include the real message of 500 errors in `detail` (development only; leaks internals). */
  exposeServerErrors?: boolean;
}

export const problemDetailsPlugin = fp<ProblemDetailsOptions>(
  (app, { exposeServerErrors = false }) => {
    app.setNotFoundHandler((request, reply) =>
      sendProblem(reply, request, {
        type: 'about:blank',
        title: STATUS_CODES[404] ?? 'Not Found',
        status: 404,
        detail: `Route ${request.method} ${pathOf(request.url)} not found`,
        instance: pathOf(request.url),
        traceId: request.id,
      }),
    );

    app.setErrorHandler((error: FastifyError, request, reply) => {
      const status = error.validation ? 400 : (error.statusCode ?? 500);
      if (status >= 500) {
        request.log.error({ err: error }, 'Unhandled error');
      }

      return sendProblem(reply, request, {
        type: 'about:blank',
        title: STATUS_CODES[status] ?? 'Error',
        status,
        // Never leak internals of server errors in production (deliberate 5xx such as 501/503 messages pass through).
        detail:
          status === 500 && !exposeServerErrors ? 'An unexpected error occurred.' : error.message,
        instance: pathOf(request.url),
        traceId: request.id,
        ...(error.validation && {
          errors: error.validation.map((issue) => ({
            location: `${error.validationContext ?? 'request'}${issue.instancePath}`,
            message: issue.message ?? 'is invalid',
          })),
        }),
      });
    });
  },
  { name: 'problem-details' },
);
