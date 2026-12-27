import { describe, expect, it } from 'vitest';
import { claudePrompt } from '../src/lib/review-export';

type Open = Parameters<typeof claudePrompt>[1];
type Question = Open['reportedQuestions'][number];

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

const prompt = (instruction: string, reportedQuestions: Question[], contributions: Open['contributions'] = []) =>
  claudePrompt(instruction, { contributions, reportedQuestions });

describe('claudePrompt', () => {
  it('setzt den Auftrag vor die Fragen mit markierter Antwort und Meldegründen', () => {
    const text = prompt('Prüfe das.', [question]);
    expect(text.startsWith('Prüfe das.\n\n```json\n')).toBe(true);
    expect(data(text)).toEqual([
      {
        type: 'reported',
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
    expect(data(prompt('x', [commented]))[0].comments).toEqual([{ reason: 'outdated', text: 'Richtig ist B.' }]);
  });

  it('nennt bei Reihenfolge-Fragen die richtige Folge mit Werten statt einer markierten Antwort', () => {
    const ordering = { ...question, content: { ...question.content, correctIndex: 0, values: ['1958', '1958', '1959', '1960'] } };
    const [entry] = data(prompt('x', [ordering]));
    expect(entry.entriesInCorrectOrder[0]).toEqual({ entry: 'Kravitz', value: '1958' });
    expect(entry).not.toHaveProperty('markedCorrect');
    expect(entry).not.toHaveProperty('answers');
  });

  it('kennzeichnet Fragen, zu denen die eigene Korrektur noch wartet', () => {
    expect(data(prompt('x', [{ ...question, ownCorrectionPending: true }]))[0].ownCorrectionPending).toBe(true);
  });

  it('gibt nichts über die Melder weiter', () => {
    expect(prompt('x', [question])).not.toContain('Anna');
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
    const [entry] = data(prompt('Prüfe das.', [{ ...question, content: { ...question.content, image } }]));
    expect(entry).toMatchObject({ image: `/images/${image.file}`, imageAlt: image.alt });
  });
});

describe('claudePrompt bei Beiträgen', () => {
  const correction: Open['contributions'][number] = {
    id: 'c1',
    kind: 'correction',
    questionId: 'q1',
    categoryId: 'musik',
    language: 'de',
    author: { id: 'a1', nickname: 'Anna' },
    createdAt: '2026-12-13T10:00:00Z',
    current: question.content,
    proposed: { ...question.content, text: 'Wer sang 1984 „Purple Rain“?' },
    stats: null,
  };
  const fields = {
    question: 'Wer sang „Purple Rain“?',
    answers: { A: 'Kravitz', B: 'Bowie', C: 'Michael', D: 'Prince' },
    markedCorrect: 'D',
    source: 'Eigene',
  };

  const newQuestion = { ...correction, id: 'c2', kind: 'new_question' as const, questionId: 'q2', current: null };

  it('stellt die bisherige Fassung neben den Vorschlag', () => {
    const text = prompt('Prüfe das.', [], [correction]);
    expect(text.startsWith('Prüfe das.\n\n```json\n')).toBe(true);
    expect(data(text)).toEqual([
      {
        type: 'correction',
        questionId: 'q1',
        category: 'musik',
        language: 'de',
        current: fields,
        proposed: { ...fields, question: 'Wer sang 1984 „Purple Rain“?' },
      },
    ]);
  });

  it('nimmt mit, wie die bisherige Fassung beantwortet wurde', () => {
    const stats = {
      current: { version: 1, answers: 3, correct: 2, rate: 2 / 3, timeouts: 0, avgMs: null, choices: [1, 0, 0, 2] as [number, number, number, number], discrimination: null, enough: false, suspicious: false },
      allVersions: { answers: 3, correct: 2, rate: 2 / 3 },
    };
    const [entry] = data(prompt('x', [], [{ ...correction, stats }]));
    expect(entry.played).toEqual({ answers: 3, timeouts: 0, chosen: { A: 1, B: 0, C: 0, D: 2 } });
  });

  it('nennt eine neue Frage nur mit ihrem Vorschlag', () => {
    expect(data(prompt('x', [], [newQuestion]))).toEqual([
      { type: 'new_question', questionId: 'q2', category: 'musik', language: 'de', proposed: { ...fields, question: 'Wer sang 1984 „Purple Rain“?' } },
    ]);
  });

  it('nimmt Beiträge und gemeldete Fragen in einen Text', () => {
    const entries = data(prompt('x', [question], [newQuestion, correction]));
    expect(entries.map((e: { type: string }) => e.type)).toEqual(['new_question', 'correction', 'reported']);
  });

  it('gibt den Autor nicht weiter', () => {
    expect(prompt('x', [], [newQuestion, correction])).not.toContain('Anna');
  });
});
