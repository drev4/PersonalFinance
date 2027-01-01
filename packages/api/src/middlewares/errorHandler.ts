import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import { ZodError } from 'zod';
import env from '../config/env.js';

/** Raised by the CORS origin check so it maps to 403 instead of a generic 500. */
export class CorsError extends Error {
  readonly statusCode = 403;

  constructor(origin: string) {
    super(`Origin ${origin} is not allowed by CORS policy`);
    this.name = 'CorsError';
  }
}

/** Malformed ids reach the driver (BSONError) or Mongoose (CastError) as plain errors. */
function isInvalidIdError(error: Error): boolean {
  return error.name === 'BSONError' || error.name === 'CastError';
}

export function errorHandler(
  error: FastifyError | ZodError | Error,
  request: FastifyRequest,
  reply: FastifyReply,
): FastifyReply {
  if (error instanceof ZodError) {
    return reply.status(400).send({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed',
        details: error.issues,
      },
    });
  }

  if (isInvalidIdError(error)) {
    return reply.status(400).send({
      error: { code: 'INVALID_ID', message: 'The provided identifier is not valid' },
    });
  }

  if ('statusCode' in error && typeof error.statusCode === 'number') {
    return reply.status(error.statusCode).send({
      error: {
        code: error.statusCode === 429 ? 'RATE_LIMIT_EXCEEDED' : 'REQUEST_ERROR',
        message: error.message,
      },
    });
  }

  request.log.error(error);
  return reply.status(500).send({
    error: {
      code: 'INTERNAL_ERROR',
      message: env.NODE_ENV === 'production' ? 'An unexpected error occurred' : error.message,
    },
  });
}
