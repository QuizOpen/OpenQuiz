import type { ApiOutput } from './api';

type Reported = ApiOutput<'GET', '/review/queue'>['reportedQuestions'][number];

const LETTERS = ['A', 'B', 'C', 'D'];

/**
 * Text zum Einfügen in Claude: der Prüfauftrag und die gemeldeten Fragen als JSON.
 * Die Felder sind einzeln aufgezählt, damit nichts über die Melder mitgeht (der Text verlässt OpenQuiz).
 */
export function claudePrompt(
  instruction: string,
  questions: readonly Reported[],
  /** Vollständige Adresse eines Bilds; der Text wird außerhalb von OpenQuiz gelesen. */
  imageUrl: (file: string) => string = (file) => `/images/${file}`,
): string {
  const data = questions.map((q) => {
    const stats = q.stats?.current;
    return {
      questionId: q.questionId,
      category: q.categoryId,
      language: q.language,
      question: q.content.text,
      ...(q.content.image ? { image: imageUrl(q.content.image.file), imageAlt: q.content.image.alt } : {}),
      // Bei Reihenfolge-Fragen ist die Folge selbst die Lösung, bei Schätzfragen der richtige Wert.
      ...(q.content.estimate
        ? { estimate: q.content.estimate }
        : q.content.values
          ? { entriesInCorrectOrder: q.content.answers.map((entry, i) => ({ entry, value: q.content.values![i] })) }
          : {
              answers: Object.fromEntries(q.content.answers.map((a, i) => [LETTERS[i], a])),
              markedCorrect: LETTERS[q.content.correctIndex],
            }),
      source: q.content.source,
      locked: q.locked,
      reports: Object.fromEntries(q.reports.map((r) => [r.reason, r.count])),
      ...(q.comments.length ? { comments: q.comments.map((c) => ({ reason: c.reason, text: c.text })) } : {}),
      // Ohne Antworten sagt die Statistik nichts.
      ...(stats?.answers
        ? {
            played: {
              answers: stats.answers,
              timeouts: stats.timeouts,
              ...(q.content.values ? { correct: stats.correct } : { chosen: Object.fromEntries(q.content.answers.map((_, i) => [LETTERS[i], stats.choices[i] ?? 0])) }),
            },
          }
        : {}),
    };
  });
  return `${instruction}\n\n\`\`\`json\n${JSON.stringify(data, null, 2)}\n\`\`\`\n`;
}
