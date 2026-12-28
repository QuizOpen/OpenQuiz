import type { QuestionImage } from '../questions/images';
import type { Db } from '../db/types';

export interface StatsDeps {
  db: Db;
  now?: () => Date;
}

/** Schwellen der Auswertung, überschreibbar in der Tabelle `settings` (Schlüssel `stats`). */
export interface StatsConfig {
  /** Erst ab so vielen Antworten auf eine Fassung werden Auffälligkeit und Trennschärfe bewertet. */
  minAnswers: number;
  /** Ein Spieler zählt für die mittlere Trefferquote ab so vielen Zufallspartien im Zeitraum. */
  minRandomGames: number;
  /** Zeitraum der Übersicht in Tagen. */
  windowDays: number;
  /** Zielbereich der mittleren Trefferquote der Spieler. */
  target: { low: number; high: number };
}

export const DEFAULT_STATS_CONFIG: StatsConfig = {
  minAnswers: 20,
  minRandomGames: 3,
  windowDays: 30,
  target: { low: 0.62, high: 0.72 },
};

/** Antworten auf eine Fassung einer Frage. */
export interface VersionStats {
  version: number;
  answers: number;
  correct: number;
  /** Trefferquote 0..1; `null` ohne Antworten. */
  rate: number | null;
  timeouts: number;
  /** Mittlere Antwortzeit in ms (Zeitabläufe mit dem Zeitlimit). */
  avgMs: number | null;
  /** Wie oft jede Antwort gewählt wurde, in der gespeicherten Reihenfolge der Fassung. */
  choices: [number, number, number, number];
  /**
   * Trennschärfe: Trefferquote der Spieler mit höherem Elo minus die der Spieler mit niedrigerem (−1..1).
   * `null` unterhalb der Mindestmenge an Antworten mit bekanntem Elo.
   */
  discrimination: number | null;
  /** Genug Antworten, um die Fassung zu bewerten. */
  enough: boolean;
  /** Eine falsche Antwort wurde öfter gewählt als die richtige. */
  suspicious: boolean;
}

/** Statistik der aktuellen Fassung einer Frage und aller Fassungen zusammen. */
export interface QuestionStats {
  current: VersionStats;
  allVersions: { answers: number; correct: number; rate: number | null };
}

/** Auffällige Fassungen: falsche Antwort beliebter als die richtige, oder schwache Spieler treffen öfter. */
export type StatsFlag = 'suspicious' | 'negative_discrimination';
export type StatsSort = 'rate_asc' | 'rate_desc' | 'answers' | 'discrimination' | 'timeouts';

export interface QuestionStatsFilter {
  language?: string;
  categoryId?: string;
  flag?: StatsFlag;
  sort?: StatsSort;
  /** Auch Fassungen unterhalb der Mindestmenge an Antworten zeigen. */
  includeFew?: boolean;
  limit?: number;
  offset?: number;
}

export interface QuestionStatsRow {
  questionId: string;
  categoryId: string;
  language: string;
  status: string;
  text: string;
  image: QuestionImage | null;
  answers: string[];
  correctIndex: number;
  /** Nur bei Reihenfolge-Fragen, siehe `QuestionContent.values`. */
  values: string[] | null;
  stats: QuestionStats;
}

export interface StatsOverview {
  since: Date;
  config: StatsConfig;
  /** Trefferquote der Spieler in Zufallspartien: Verteilung über die Spieler. */
  players: { counted: number; p25: number | null; median: number | null; p75: number | null };
  /** Alle Antworten im Zeitraum, je Spielmodus. */
  answers: { mode: 'friend' | 'random'; answers: number; rate: number | null; timeouts: number }[];
  categories: {
    id: string;
    name: string;
    /** Immer leer, die Oberfläche nutzt es nicht. Bleibt für Apps bis 1.15, die `language.toUpperCase()` aufrufen. */
    language: '';
    /** Fragen, die jetzt im Spiel sind (freigegeben, nicht abgelaufen), unabhängig vom Zeitraum. */
    questions: number;
    answers: number;
    rate: number | null;
    offered: number;
    chosen: number;
  }[];
  /** Die aktivsten Spieler im Zeitraum. */
  topPlayers: { id: string; nickname: string; isGuest: boolean; elo: number; games: number; answers: number; rate: number }[];
}
