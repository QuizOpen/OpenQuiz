import { describe, expect, it } from 'vitest';
import { DEFAULT_REPORT_CONFIG, XP, adminStatusChange, decideContribution, releaseLock } from '../src';

const DAY = 86_400_000;

describe('Entscheidung über einen Beitrag', () => {
  const base = { authorId: 'autor', actorId: 'prüfer' };

  it('belohnt eine angenommene neue Frage und gibt sie frei', () => {
    expect(decideContribution({ ...base, kind: 'new_question', accepted: true })).toEqual({
      status: 'accepted',
      reviewerId: 'prüfer',
      counts: 'accepted',
      xp: { amount: XP.contributionAccepted, reason: 'contribution' },
      questionStatus: 'approved',
      appliesCorrection: false,
    });
  });

  it('zählt eine Ablehnung gegen die Annahmequote, ohne XP, und entfernt die Frage', () => {
    expect(decideContribution({ ...base, kind: 'new_question', accepted: false })).toMatchObject({
      status: 'rejected',
      counts: 'rejected',
      xp: null,
      questionStatus: 'removed',
    });
  });

  it('wendet eine angenommene Korrektur als neue Fassung an, ohne den Status der Frage zu setzen', () => {
    expect(decideContribution({ ...base, kind: 'correction', accepted: true })).toMatchObject({
      xp: { amount: XP.correctionAccepted, reason: 'correction' },
      questionStatus: null,
      appliesCorrection: true,
    });
    expect(decideContribution({ ...base, kind: 'correction', accepted: false }).appliesCorrection).toBe(false);
  });

  // ADR 0001: Handelt der Autor selbst (Admin), ist das keine Prüfung.
  it('trägt beim eigenen Beitrag keinen Prüfer ein, gibt kein XP und zählt nicht', () => {
    const own = { authorId: 'admin', actorId: 'admin', kind: 'new_question' as const };
    expect(decideContribution({ ...own, accepted: true })).toMatchObject({ status: 'accepted', reviewerId: null, counts: null, xp: null, questionStatus: 'approved' });
    expect(decideContribution({ ...own, accepted: false })).toMatchObject({ status: 'withdrawn', reviewerId: null, counts: null, xp: null, questionStatus: 'removed' });
  });
});

describe('Sperre aufheben', () => {
  it('gibt die Frage frei, erledigt die Meldungen und startet die Schutzfrist', () => {
    expect(releaseLock(10 * DAY)).toEqual({
      status: 'approved',
      protectedUntil: (10 + DEFAULT_REPORT_CONFIG.protectionDays) * DAY,
      reportsResetAt: 10 * DAY,
    });
  });
});

describe('Status durch einen Admin', () => {
  it('entscheidet eine offene Einreichung mit, wenn freigegeben oder entfernt wird', () => {
    expect(adminStatusChange('pending', 'approved', true)).toEqual({ kind: 'decide_submission', accepted: true });
    expect(adminStatusChange('pending', 'removed', true)).toEqual({ kind: 'decide_submission', accepted: false });
  });

  it('hebt eine Sperre auf wie im Review', () => {
    expect(adminStatusChange('locked', 'approved', false)).toEqual({ kind: 'release_lock' });
  });

  it('erlaubt „In Prüfung“ nur mit offener Einreichung', () => {
    expect(adminStatusChange('approved', 'pending', false)).toEqual({ kind: 'not_allowed' });
    expect(adminStatusChange('pending', 'pending', true)).toEqual({ kind: 'set_status', status: 'pending' });
  });

  it('setzt sonst den Status direkt', () => {
    expect(adminStatusChange('approved', 'removed', false)).toEqual({ kind: 'set_status', status: 'removed' });
    expect(adminStatusChange('approved', 'locked', false)).toEqual({ kind: 'set_status', status: 'locked' });
  });
});
