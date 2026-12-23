import { describe, expect, it } from 'vitest';
import { claudePrompt } from '../src/lib/review-export';

type Question = Parameters<typeof claudePrompt>[1][number];

const question: Question = {
  questionId: 'q1',
  categoryId: 'musik',
  language: 'de',
  content: { text: 'Wer sang „Purple Rain“?', answers: ['Kravitz', 'Bowie', 'Michael', 'Prince'], correctIndex: 3, source: 'Eigene', image: null, estimate: null, values: null },
  locked: false,
  reports: [{ reason: 'outdated', count: 1 }],
  reportCount: 1,
  comments: [],
  reporters: [{ nickname: 'Anna', isGuest: true, gamesPlayed: 1, reason: 'outdated', weight: 0, reportedAt: '2026-12-13T10:00:00Z', comment: null }],
  weight: 0,
  pendingCorrections: 0,
  ownCorrectionPending: false,
  stats: null,
};

const data = (text: string) => JSON.parse(text.split('```json\n')[1]!.split('\n```')[0]!);

describe('claudePrompt', () => {
  it('setzt den Auftrag vor die Fragen mit markierter Antwort und Meldegründen', () => {
    const text = claudePrompt('Prüfe das.', [question]);
    expect(text.startsWith('Prüfe das.\n\n```json\n')).toBe(true);
    expect(data(text)).toEqual([
      {
        questionId: 'q1',
        category: 'musik',
        language: 'de',
        question: 'Wer sang „Purple Rain“?',
        answers: { A: 'Kravitz', B: 'Bowie', C: 'Michael', D: 'Prince' },
        markedCorrect: 'D',
        source: 'Eigene',
        locked: false,
        reports: { outdated: 1 },
      },
    ]);
  });

  it('nimmt die Kommentare der Meldungen mit', () => {
    const commented = { ...question, comments: [{ reason: 'outdated' as const, text: 'Richtig ist B.' }] };
    expect(data(claudePrompt('x', [commented]))[0].comments).toEqual([{ reason: 'outdated', text: 'Richtig ist B.' }]);
  });

  it('nennt bei Reihenfolge-Fragen die richtige Folge mit Werten statt einer markierten Antwort', () => {
    const ordering = { ...question, content: { ...question.content, correctIndex: 0, values: ['1958', '1958', '1959', '1960'] } };
    const [entry] = data(claudePrompt('x', [ordering]));
    expect(entry.entriesInCorrectOrder[0]).toEqual({ entry: 'Kravitz', value: '1958' });
    expect(entry).not.toHaveProperty('markedCorrect');
    expect(entry).not.toHaveProperty('answers');
  });

  it('gibt nichts über die Melder weiter', () => {
    expect(claudePrompt('x', [question])).not.toContain('Anna');
  });
});

describe('claudePrompt bei Bildfragen', () => {
  it('nennt Bild und Alternativtext, weil der Text allein nichts sagt', () => {
    const image = {
      file: `${'ab'.repeat(16)}.webp`,
      alt: 'Drei senkrechte Streifen',
      width: 4,
      height: 3,
      focus: null,
      credit: { author: null, license: 'PD', licenseUrl: null, title: null, sourceUrl: null, modified: false },
    };
    const [entry] = data(claudePrompt('Prüfe das.', [{ ...question, content: { ...question.content, image } }]));
    expect(entry).toMatchObject({ image: `/images/${image.file}`, imageAlt: image.alt });
  });
});
