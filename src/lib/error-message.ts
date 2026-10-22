import { CombinedGraphQLErrors, ServerError } from '@apollo/client/errors';

// NestJS puts the HTTP exception it threw under `extensions.originalError` - its `message` is the
// human-readable one (class-validator sends an array of them) and `statusCode` the real status.
interface NestOriginalError {
  message?: string | string[];
  statusCode?: number;
}

function originalError(error: CombinedGraphQLErrors): NestOriginalError | undefined {
  return error.errors[0]?.extensions?.originalError as NestOriginalError | undefined;
}

export function errorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (CombinedGraphQLErrors.is(error)) {
    const message = originalError(error)?.message ?? error.errors[0]?.message;
    if (message) {
      return Array.isArray(message) ? message.join(', ') : message;
    }
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return fallback;
}

export function errorStatus(error: unknown): number | undefined {
  if (CombinedGraphQLErrors.is(error)) {
    const original = originalError(error);
    if (original?.statusCode) {
      return original.statusCode;
    }

    if (error.errors.some((graphQLError) => graphQLError.extensions?.code === 'UNAUTHENTICATED')) {
      return 401;
    }

    return undefined;
  }

  if (ServerError.is(error)) {
    return error.statusCode;
  }

  return undefined;
}

export function isUnauthorized(error: unknown): boolean {
  return errorStatus(error) === 401;
}
