import { renderMessage, type Language, type Message, type MessageParams } from './messages';

/**
 * Jeder Fehlercode, den der Server an Clients gibt, mit seinem HTTP-Status.
 * Ein neuer Code ohne Status ist ein Typfehler in der Fehlerklasse, die ihn wirft.
 */
export const ERROR_STATUS = {
  invalid_email: 400,
  invalid_nickname: 400,
  invalid_club_name: 400,
  nickname_taken: 409,
  invalid_avatar: 400,
  avatar_locked: 403,
  rate_limited: 429,
  invalid_token: 400,
  invalid_code: 400,
  expired: 410,
  unauthenticated: 401,
  not_found: 404,
  forbidden: 403,
  invalid_state: 409,
  update_required: 409,
  limit_reached: 429,
  blocked: 403,
  not_enough_questions: 409,
  self_join: 400,
  rule_violation: 400,
  invalid_input: 400,
  not_seen: 403,
  payload_too_large: 413,
} as const;

export type ErrorCode = keyof typeof ERROR_STATUS;

/**
 * Fehler, den ein Spieler sehen darf: ein Code für Programme und eine Meldung aus dem Katalog.
 * `message` ist die deutsche Fassung (Logs, Tests); `messageIn` liefert die Sprache des Clients.
 */
export class DomainError<C extends ErrorCode = ErrorCode> extends Error {
  readonly params: MessageParams;

  constructor(
    public readonly code: C,
    public readonly key: Message,
    params: MessageParams = {},
  ) {
    super(renderMessage(key, 'de', params));
    this.params = params;
    this.name = 'DomainError';
  }

  messageIn(language: Language): string {
    return renderMessage(this.key, language, this.params);
  }

  get httpStatus(): number {
    return ERROR_STATUS[this.code];
  }
}
