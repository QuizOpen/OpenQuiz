import { DomainError } from '../errors';
import type { Message, MessageParams } from '../messages';

export type AuthErrorCode =
  | 'invalid_email'
  | 'invalid_nickname'
  | 'nickname_taken'
  | 'invalid_avatar'
  | 'avatar_locked'
  | 'rate_limited'
  | 'invalid_token'
  | 'invalid_code'
  | 'expired'
  | 'invalid_state'
  | 'unauthenticated';

export class AuthError extends DomainError<AuthErrorCode> {
  constructor(code: AuthErrorCode, message: Message, params?: MessageParams) {
    super(code, message, params);
    this.name = 'AuthError';
  }
}

/** Erkennt eine Verletzung einer UNIQUE-Bedingung (pg: 23505, PGlite: gleicher Code). */
export function isUniqueViolation(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: string }).code === '23505';
}
