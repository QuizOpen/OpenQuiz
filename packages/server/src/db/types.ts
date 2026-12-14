/** Minimale Datenbankschnittstelle, die sowohl `pg` als auch PGlite (Tests) erfüllen. */
export interface QueryResult<T> {
  rows: T[];
  rowCount: number;
}

export interface Queryable {
  query<T = Record<string, any>>(sql: string, params?: unknown[]): Promise<QueryResult<T>>;
  /** Führt mehrere Statements ohne Parameter aus (Migrationen). */
  exec(sql: string): Promise<void>;
}

export interface Db extends Queryable {
  transaction<T>(fn: (tx: Queryable) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

/**
 * Wie ein Modul seine Zeilen von einem Konto auf ein anderes überträgt (Gast in bestehendes Konto).
 * `columns` nennt jede Spalte `tabelle.spalte`, die auf `accounts` verweist und dem Modul gehört;
 * ein Test prüft, dass jeder Fremdschlüssel auf `accounts` genau einem Modul gehört.
 */
export interface AccountTransfer {
  columns: readonly string[];
  /** `today` ist der Kalendertag in der Zeitzone der Instanz. */
  transfer(tx: Queryable, fromId: string, toId: string, today: string): Promise<void>;
}
