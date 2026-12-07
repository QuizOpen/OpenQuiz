import { GAME_CONFIG } from './config';
import { shuffle, type Rng } from './random';

export interface PoolQuestion {
  id: string;
  categoryId: string;
  correctIndex: number;
  /**
   * Fassung der Frage, die in der Partie gilt. Text, Antworten und `correctIndex` stammen aus ihr,
   * auch wenn während der Partie eine Korrektur angenommen wird. Fehlt in Partien von vor der Umstellung.
   */
  version?: number;
}

/**
 * Wählt für jede Runde drei verschiedene Kategorien zur Auswahl.
 * Über alle Runden werden Kategorien möglichst gleichmäßig verteilt.
 */
export function pickCategoryChoices(
  categoryIds: readonly string[],
  rng: Rng,
  rounds: number = GAME_CONFIG.rounds,
  choices: number = GAME_CONFIG.categoryChoices,
): string[][] {
  if (categoryIds.length < choices) {
    throw new Error(`Mindestens ${choices} Kategorien nötig, vorhanden: ${categoryIds.length}`);
  }
  const usage = new Map<string, number>(categoryIds.map((id) => [id, 0]));
  const result: string[][] = [];
  for (let r = 0; r < rounds; r++) {
    // Mischen, dann stabil nach bisheriger Nutzung sortieren: seltene zuerst.
    const ordered = shuffle(categoryIds, rng).sort(
      (a, b) => (usage.get(a) ?? 0) - (usage.get(b) ?? 0),
    );
    const picked = ordered.slice(0, choices);
    for (const id of picked) usage.set(id, (usage.get(id) ?? 0) + 1);
    result.push(picked);
  }
  return result;
}

/**
 * Wählt Fragen für eine Runde. Fragen, die einer der beiden Spieler schon
 * gesehen hat, werden gemieden, solange der Pool groß genug ist.
 * Der Pool darf nur freigegebene, nicht gesperrte Fragen enthalten.
 */
export function pickQuestions(
  pool: readonly PoolQuestion[],
  categoryId: string,
  excludeIds: ReadonlySet<string>,
  seenIds: ReadonlySet<string>,
  rng: Rng,
  count: number = GAME_CONFIG.questionsPerRound,
): PoolQuestion[] {
  const inCategory = pool.filter((q) => q.categoryId === categoryId && !excludeIds.has(q.id));
  const unseen = shuffle(
    inCategory.filter((q) => !seenIds.has(q.id)),
    rng,
  );
  const seen = shuffle(
    inCategory.filter((q) => seenIds.has(q.id)),
    rng,
  );
  const picked = [...unseen, ...seen].slice(0, count);
  if (picked.length < count) {
    throw new Error(`Kategorie ${categoryId}: nur ${picked.length} von ${count} Fragen verfügbar`);
  }
  return picked;
}
