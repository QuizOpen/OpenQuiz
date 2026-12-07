import { describe, expect, it } from 'vitest';
import { GAME_RULE_MESSAGES } from '@openquiz/core';
import { DomainError, GameError, QuestionError, catalogEntries, renderMessage } from '../src';

// Dass jede geworfene Meldung im Katalog steht, prüft der Typ `Message` beim Kompilieren.
describe('Meldungskatalog', () => {
  const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

  it('hat für jede Meldung eine englische Fassung mit denselben Platzhaltern', () => {
    for (const { de, en } of catalogEntries()) {
      expect(en.trim(), de).not.toBe('');
      expect(en, de).not.toBe(de);
      expect(placeholders(en), de).toEqual(placeholders(de));
    }
  });

  it('enthält alle Regelmeldungen aus core', () => {
    const keys = new Set<string>(catalogEntries().map((e) => e.de));
    expect(GAME_RULE_MESSAGES.filter((m) => !keys.has(m))).toEqual([]);
  });

  it('setzt Werte in beiden Sprachen ein', () => {
    const key = 'Du kannst höchstens {limit} Partien gleichzeitig spielen.' as const;
    expect(renderMessage(key, 'de', { limit: 20 })).toBe('Du kannst höchstens 20 Partien gleichzeitig spielen.');
    expect(renderMessage(key, 'en', { limit: 20 })).toBe('You can play at most 20 games at once.');
  });
});

describe('Fehler mit Meldung', () => {
  it('tragen Code, deutsche Meldung, Übersetzung und HTTP-Status', () => {
    const err = new QuestionError('limit_reached', 'Du hast schon {limit} Beiträge in Prüfung. Bitte warte, bis einige bearbeitet sind.', { limit: 3 });
    expect(err).toBeInstanceOf(DomainError);
    expect(err.message).toBe('Du hast schon 3 Beiträge in Prüfung. Bitte warte, bis einige bearbeitet sind.');
    expect(err.messageIn('en')).toBe('You already have 3 contributions in review. Please wait until some have been processed.');
    expect(err.httpStatus).toBe(429);
    expect(new GameError('not_found', 'Partie nicht gefunden').httpStatus).toBe(404);
  });
});
