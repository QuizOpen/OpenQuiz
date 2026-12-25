import { GAME_CONFIG } from './config';
import { ROUND_BANDS, fallbackOrder, type BalancingConfig, type Band } from './balancing';
import type { DuelKind } from './duel';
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
  /** Nur bei **Duellfragen**; der Punkt ergibt sich dann aus dem Vergleich beider Antworten. */
  duel?: DuelKind;
  /** Nur bei Schätzfragen: der richtige Wert. `correctIndex` hat dort keine Bedeutung. */
  target?: number;
  /** Reihenfolge-Frage: Die Antwort ist eine Folge (siehe ordering.ts), `correctIndex` deshalb 0. */
  ordering?: boolean;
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

/** Reihenfolge, in der die Plätze einer Runde besetzt werden: knappe Bänder (schwer, leicht) zuerst. */
const FILL_ORDER: Record<Band, number> = { hard: 0, easy: 1, medium: 2 };

export interface PickOptions {
  /** Band jeder Frage; ohne Angabe sind alle mittel, und die Auswahl ist rein zufällig. */
  bandOf?: (question: PoolQuestion) => Band;
  balancing?: BalancingConfig;
}

/**
 * Wählt Fragen für eine Runde: je eine aus jedem Band (leicht, mittel, schwer), in zufälliger Reihenfolge.
 * Jeder Platz nimmt zuerst eine Frage, die keiner der beiden Spieler gesehen hat, aus seinem Band, dann
 * eine ungesehene aus dem Nachbarband (Richtung 2/3), erst danach eine schon gesehene.
 * Der Pool darf nur freigegebene, nicht gesperrte Fragen enthalten.
 */
export function pickQuestions(
  pool: readonly PoolQuestion[],
  categoryId: string,
  excludeIds: ReadonlySet<string>,
  seenIds: ReadonlySet<string>,
  rng: Rng,
  count: number = GAME_CONFIG.questionsPerRound,
  options: PickOptions = {},
): PoolQuestion[] {
  const band = options.bandOf ?? (() => 'medium' as const);
  const inCategory = shuffle(
    pool.filter((q) => q.categoryId === categoryId && !excludeIds.has(q.id)),
    rng,
  );
  if (inCategory.length < count) {
    throw new Error(`Kategorie ${categoryId}: nur ${inCategory.length} von ${count} Fragen verfügbar`);
  }
  const buckets = new Map<Band, { unseen: PoolQuestion[]; seen: PoolQuestion[] }>(
    ROUND_BANDS.map((b) => [b, { unseen: [], seen: [] }]),
  );
  for (const q of inCategory) buckets.get(band(q))![seenIds.has(q.id) ? 'seen' : 'unseen'].push(q);

  const targets = Array.from({ length: count }, (_, i) => ROUND_BANDS[i % ROUND_BANDS.length]!).sort(
    (a, b) => FILL_ORDER[a] - FILL_ORDER[b],
  );
  const picked = targets.map((target) => {
    const order = fallbackOrder(target, options.balancing);
    for (const kind of ['unseen', 'seen'] as const) {
      for (const b of order) {
        const q = buckets.get(b)![kind].pop();
        if (q) return q;
      }
    }
    throw new Error(`Kategorie ${categoryId}: zu wenige Fragen`);
  });
  return shuffle(picked, rng);
}
