export class HttpError extends Error {
  readonly statusCode: number;

  constructor(statusCode: number, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'HttpError';
    this.statusCode = statusCode;
  }
}

export const notImplemented = (operationId: string): HttpError =>
  new HttpError(501, `Operation '${operationId}' is not implemented yet`);
