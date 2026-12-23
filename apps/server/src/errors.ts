import type { ContentfulStatusCode } from 'hono/utils/http-status';

/** An error that is safe to show to the person using the app. */
export class ApiError extends Error {
  constructor(
    readonly status: ContentfulStatusCode,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}
