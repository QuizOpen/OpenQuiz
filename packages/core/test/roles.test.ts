import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ROLE_THRESHOLDS,
  acceptanceRate,
  can,
  canReviewSubmission,
  computeRole,
  type Profile,
} from '../src';

const DAY = 86_400_000;
const NOW = 100 * DAY;

const profile = (overrides: Partial<Profile> = {}): Profile => ({
  isGuest: false,
  isAdmin: false,
  isReviewer: false,
  createdAt: NOW - 30 * DAY,
  gamesPlayed: 0,
  acceptedContributions: 0,
  rejectedContributions: 0,
  ...overrides,
});

describe('computeRole', () => {
  it('startet als Spieler', () => {
    expect(computeRole(profile(), NOW)).toBe('player');
  });

  it('schaltet Autor ab 15 Partien und 7 Tagen Kontoalter frei', () => {
    expect(computeRole(profile({ gamesPlayed: 15 }), NOW)).toBe('author');
    expect(computeRole(profile({ gamesPlayed: 14 }), NOW)).toBe('player');
    expect(computeRole(profile({ gamesPlayed: 50, createdAt: NOW - 6 * DAY }), NOW)).toBe('player');
    expect(computeRole(profile({ gamesPlayed: 50, createdAt: NOW - 7 * DAY }), NOW)).toBe('author');
  });

  it('schaltet Reviewer ab 20 angenommenen Beiträgen und 80 % Quote frei', () => {
    const base = { gamesPlayed: 20 };
    expect(computeRole(profile({ ...base, acceptedContributions: 20 }), NOW)).toBe('reviewer');
    expect(computeRole(profile({ ...base, acceptedContributions: 19 }), NOW)).toBe('author');
    // 20 angenommen, 6 abgelehnt = 76,9 % -> zu niedrig.
    expect(
      computeRole(profile({ ...base, acceptedContributions: 20, rejectedContributions: 6 }), NOW),
    ).toBe('author');
    // 20 angenommen, 5 abgelehnt = 80 % -> genau auf der Schwelle.
    expect(
      computeRole(profile({ ...base, acceptedContributions: 20, rejectedContributions: 5 }), NOW),
    ).toBe('reviewer');
  });

  it('verlangt für Reviewer auch die Autor-Voraussetzungen', () => {
    expect(computeRole(profile({ gamesPlayed: 1, acceptedContributions: 100 }), NOW)).toBe('player');
  });

  it('lässt Gäste immer Spieler bleiben, auch bei vielen Partien', () => {
    expect(computeRole(profile({ isGuest: true, gamesPlayed: 500, acceptedContributions: 99 }), NOW)).toBe('player');
    expect(computeRole(profile({ isGuest: true, isAdmin: true }), NOW)).toBe('player');
  });

  it('macht Ernannte ohne jede Voraussetzung zum Reviewer, aber keine Gäste', () => {
    expect(computeRole(profile({ isReviewer: true }), NOW)).toBe('reviewer');
    expect(computeRole(profile({ isReviewer: true, isAdmin: true }), NOW)).toBe('admin');
    expect(computeRole(profile({ isReviewer: true, isGuest: true }), NOW)).toBe('player');
  });

  it('vergibt Admin nur über das Flag', () => {
    expect(computeRole(profile({ isAdmin: true }), NOW)).toBe('admin');
  });

  it('akzeptiert eigene Schwellen', () => {
    const custom = {
      author: { minGames: 1, minAccountAgeDays: 0 },
      reviewer: { minAcceptedContributions: 1, minAcceptanceRate: 0.5 },
    };
    expect(computeRole(profile({ gamesPlayed: 1, acceptedContributions: 1 }), NOW, custom)).toBe('reviewer');
    expect(DEFAULT_ROLE_THRESHOLDS.author.minGames).toBe(15);
  });
});

describe('acceptanceRate', () => {
  it('ist 0 ohne entschiedene Beiträge', () => {
    expect(acceptanceRate({ acceptedContributions: 0, rejectedContributions: 0 })).toBe(0);
  });
});

describe('Berechtigungen', () => {
  it('trennt die vier Stufen sauber', () => {
    expect(can('player', 'report_question')).toBe(true);
    expect(can('player', 'submit_question')).toBe(false);
    expect(can('author', 'submit_question')).toBe(true);
    expect(can('author', 'review_submission')).toBe(false);
    expect(can('reviewer', 'review_submission')).toBe(true);
    expect(can('reviewer', 'delete_question')).toBe(false);
    expect(can('admin', 'delete_question')).toBe(true);
    expect(can('admin', 'manage_users')).toBe(true);
    expect(can('reviewer', 'manage_users')).toBe(false);
  });

  it('verbietet dem Autor die Freigabe der eigenen Einreichung', () => {
    expect(canReviewSubmission('reviewer', 'u1', 'u1')).toBe(false);
    expect(canReviewSubmission('reviewer', 'u1', 'u2')).toBe(true);
    expect(canReviewSubmission('admin', 'u1', 'u1')).toBe(false);
    expect(canReviewSubmission('author', 'u1', 'u2')).toBe(false);
  });
});
