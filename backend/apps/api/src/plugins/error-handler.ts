import type { ApiErrorBody } from '@gkm/shared';
import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import {
  hasZodFastifySchemaValidationErrors,
  isResponseSerializationError,
} from 'fastify-type-provider-zod';
import { ZodError } from 'zod';
import { AppError } from '../lib/errors.js';

const PAYLOAD_TOO_LARGE_CODES: ReadonlySet<string> = new Set([
  'FST_REQ_FILE_TOO_LARGE',
  'FST_PARTS_LIMIT',
  'FST_FILES_LIMIT',
  'FST_FIELDS_LIMIT',
  'FST_ERR_CTP_BODY_TOO_LARGE',
]);

const MALFORMED_PAYLOAD_CODES: ReadonlySet<string> = new Set([
  'FST_INVALID_MULTIPART_CONTENT_TYPE',
  'FST_INVALID_JSON_FIELD_ERROR',
  'FST_PROTO_VIOLATION',
  'FST_MP_PREMATURE_CLOSE',
  'FST_ERR_CTP_INVALID_JSON',
  'FST_ERR_CTP_EMPTY_JSON_BODY',
]);

function buildErrorBody(
  request: FastifyRequest,
  code: ApiErrorBody['error']['code'],
  message: string,
  details?: unknown,
): ApiErrorBody {
  return {
    error: {
      code,
      message,
      ...(details !== undefined ? { details } : {}),
      requestId: request.id,
    },
  };
}

export function sendNotFoundError(
  request: FastifyRequest,
  reply: FastifyReply,
  message = 'Route not found',
): FastifyReply {
  return reply.code(404).send(buildErrorBody(request, 'NOT_FOUND', message));
}

export function createErrorHandler() {
  return function errorHandler(
    error: unknown,
    request: FastifyRequest,
    reply: FastifyReply,
  ): FastifyReply {
    if (error instanceof AppError) {
      if (error.headers) {
        for (const [key, value] of Object.entries(error.headers)) {
          reply.header(key, value);
        }
      }
      return reply
        .code(error.statusCode)
        .send(buildErrorBody(request, error.code, error.message, error.details));
    }

    if (error instanceof ZodError) {
      return reply.code(400).send(
        buildErrorBody(request, 'VALIDATION_ERROR', 'Validation failed', {
          issues: error.issues.map((issue) => ({
            path: issue.path.join('.'),
            code: issue.code,
            message: issue.message,
          })),
        }),
      );
    }

    const fastErr = (typeof error === 'object' && error !== null
      ? error
      : {}) as Partial<FastifyError> & {
      validationContext?: string;
      validation?: Array<{
        instancePath?: string;
        keyword?: string;
        message?: string;
      }>;
    };

    if (
      hasZodFastifySchemaValidationErrors(error) ||
      (fastErr.code === 'FST_ERR_VALIDATION' && Array.isArray(fastErr.validation))
    ) {
      const issues = (fastErr.validation ?? []).map((item) => ({
        path: String(item.instancePath ?? '')
          .replace(/^\//, '')
          .replace(/\//g, '.'),
        code: item.keyword ?? 'validation_error',
        message: item.message ?? 'Invalid value',
      }));
      return reply.code(400).send(
        buildErrorBody(request, 'VALIDATION_ERROR', 'Request validation failed', {
          context: fastErr.validationContext,
          issues,
        }),
      );
    }

    if (
      typeof error === 'object' &&
      error !== null &&
      isResponseSerializationError(error)
    ) {
      request.log.error({ err: error }, 'Response serialization failed');
      return reply
        .code(500)
        .send(buildErrorBody(request, 'INTERNAL', 'Internal server error'));
    }

    if (fastErr.statusCode === 429) {
      if (!reply.getHeader('retry-after')) {
        reply.header('Retry-After', '60');
      }
      return reply
        .code(429)
        .send(
          buildErrorBody(
            request,
            'RATE_LIMITED',
            fastErr.message || 'Rate limit exceeded',
          ),
        );
    }

    if (
      fastErr.statusCode === 413 ||
      (typeof fastErr.code === 'string' && PAYLOAD_TOO_LARGE_CODES.has(fastErr.code))
    ) {
      return reply
        .code(413)
        .send(
          buildErrorBody(
            request,
            'PAYLOAD_TOO_LARGE',
            'Payload exceeds maximum allowed size',
          ),
        );
    }

    if (
      fastErr.statusCode === 400 ||
      (typeof fastErr.code === 'string' && MALFORMED_PAYLOAD_CODES.has(fastErr.code))
    ) {
      return reply
        .code(400)
        .send(
          buildErrorBody(
            request,
            'VALIDATION_ERROR',
            fastErr.message || 'Malformed request payload',
          ),
        );
    }

    request.log.error({ err: error }, 'Unhandled error');
    return reply
      .code(500)
      .send(buildErrorBody(request, 'INTERNAL', 'Internal server error'));
  };
}
