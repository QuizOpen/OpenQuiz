import type { ApiOutput } from './api';

type Queue = ApiOutput<'GET', '/review/queue'>;
type Reported = Queue['reportedQuestions'][number];

const LETTERS = ['A', 'B', 'C', 'D'];

/** Vollständige Adresse eines Bilds; der Text wird außerhalb von OpenQuiz gelesen. */
type ImageUrl = (file: string) => string;

/**
 * Text zum Einfügen in Claude: der Prüfauftrag und alles, was im Review offen ist, als JSON.
 * Die Felder sind einzeln aufgezählt, damit nichts über Autoren und Melder mitgeht (der Text verlässt OpenQuiz).
 */
export function claudePrompt(
  instruction: string,
  { contributions, reportedQuestions }: Pick<Queue, 'contributions' | 'reportedQuestions'>,
  imageUrl: ImageUrl = (file) => `/images/${file}`,
): string {
  const data = [
    ...contributions.map((c) => ({
      type: c.kind,
      questionId: c.questionId,
      category: c.categoryId,
      language: c.language,
      // Eine neue Frage hat noch keine bisherige Fassung.
      ...(c.current
        ? { current: contentData(c.current, imageUrl), proposed: contentData(c.proposed, imageUrl), ...playedData(c.stats, c.current) }
        : { proposed: contentData(c.proposed, imageUrl) }),
    })),
    ...reportedQuestions.map((q) => ({
      type: 'reported',
      questionId: q.questionId,
      category: q.categoryId,
      language: q.language,
      ...contentData(q.content, imageUrl),
      locked: q.locked,
      // Dann lässt sich die Frage nicht noch einmal korrigieren, der Auftrag nennt die möglichen Urteile.
      ...(q.ownCorrectionPending ? { ownCorrectionPending: true } : {}),
      reports: Object.fromEntries(q.reports.map((r) => [r.reason, r.count])),
      ...(q.comments.length ? { comments: q.comments.map((c) => ({ reason: c.reason, text: c.text })) } : {}),
      ...playedData(q.stats, q.content),
    })),
  ];
  return `${instruction}\n\n\`\`\`json\n${JSON.stringify(data, null, 2)}\n\`\`\`\n`;
}

function contentData(content: Reported['content'], imageUrl: ImageUrl) {
  return {
    question: content.text,
    ...(content.image ? { image: imageUrl(content.image.file), imageAlt: content.image.alt } : {}),
    // Bei Reihenfolge-Fragen ist die Folge selbst die Lösung, bei Schätzfragen der richtige Wert.
    ...(content.estimate
      ? { estimate: content.estimate }
      : content.values
        ? { entriesInCorrectOrder: content.answers.map((entry, i) => ({ entry, value: content.values![i] })) }
        : {
            answers: Object.fromEntries(content.answers.map((a, i) => [LETTERS[i], a])),
            markedCorrect: LETTERS[content.correctIndex],
          }),
    source: content.source,
  };
}

function playedData(questionStats: Reported['stats'], content: Reported['content']) {
  const stats = questionStats?.current;
  // Ohne Antworten sagt die Statistik nichts.
  if (!stats?.answers) return {};
  return {
    played: {
      answers: stats.answers,
      timeouts: stats.timeouts,
      ...(content.values ? { correct: stats.correct } : { chosen: Object.fromEntries(content.answers.map((_, i) => [LETTERS[i], stats.choices[i] ?? 0])) }),
    },
  };
}
