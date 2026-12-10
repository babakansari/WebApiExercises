import type { FastifyReply, FastifyRequest } from 'fastify';
import type { operations } from '../generated/api-types.js';

type Op<O extends keyof operations> = operations[O];
type OrUnknown<T> = [T] extends [never] ? unknown : T extends object ? T : unknown;

type Responses<O extends keyof operations> = Op<O>['responses'];
type SuccessCode = 200 | 201 | 202 | 203 | 204 | 205 | 206 | 207 | 208 | 226;
type SuccessKeys<O extends keyof operations> = Extract<keyof Responses<O>, SuccessCode>;

export type PathParams<O extends keyof operations> = OrUnknown<
  NonNullable<Op<O>['parameters']['path']>
>;
export type QueryParams<O extends keyof operations> = OrUnknown<
  NonNullable<Op<O>['parameters']['query']>
>;
export type HeaderParams<O extends keyof operations> = OrUnknown<
  NonNullable<Op<O>['parameters']['header']>
>;
export type RequestBody<O extends keyof operations> = [NonNullable<Op<O>['requestBody']>] extends [
  never,
]
  ? unknown
  : NonNullable<Op<O>['requestBody']> extends { content: { 'application/json': infer B } }
    ? B
    : unknown;

export type ResponseBody<O extends keyof operations> = [SuccessKeys<O>] extends [never]
  ? unknown
  : {
      [K in SuccessKeys<O>]: Responses<O>[K] extends { content: { 'application/json': infer B } }
        ? B
        : void;
    }[SuccessKeys<O>];

export interface RouteOf<O extends keyof operations> {
  Params: PathParams<O>;
  Querystring: QueryParams<O>;
  Headers: HeaderParams<O>;
  Body: RequestBody<O>;
}

/** Handler contract of one OpenAPI operation: typed request in, typed success body out. */
export type RouteHandler<O extends keyof operations> = (
  request: FastifyRequest<RouteOf<O>>,
  reply: FastifyReply,
) => Promise<ResponseBody<O>> | ResponseBody<O>;
