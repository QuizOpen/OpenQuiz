export type AuthErrorCode =
  | 'invalid_email'
  | 'invalid_nickname'
  | 'nickname_taken'
  | 'rate_limited'
  | 'invalid_token'
  | 'invalid_code'
  | 'expired'
  | 'unauthenticated';

export class AuthError extends Error {
  constructor(
    public readonly code: AuthErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'AuthError';
  }
}

/** Erkennt eine Verletzung einer UNIQUE-Bedingung (pg: 23505, PGlite: gleicher Code). */
export function isUniqueViolation(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: string }).code === '23505';
}
