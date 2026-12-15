import { afterEach, describe, expect, it } from 'vitest';
import { createPgDb, type SlowDbEvent } from '../src/db/pg';
import type { Db } from '../src/db/types';

// Der Pool und die Zeitmessung gehören zu `pg`; PGlite hat beides nicht. Läuft darum nur mit `npm run test:pg`.
const url = process.env.PG_TEST_URL;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe.skipIf(!url)('Meldung langsamer Datenbankzugriffe', () => {
  let db: Db | undefined;
  afterEach(async () => {
    await db?.close();
    db = undefined;
  });

  const open = (opts: { maxConnections?: number; slowMs?: number }) => {
    const events: SlowDbEvent[] = [];
    db = createPgDb(url!, { ...opts, onSlow: (e) => events.push(e) });
    return events;
  };

  it('meldet, wenn eine Transaktion auf eine freie Verbindung wartet', async () => {
    const events = open({ maxConnections: 1, slowMs: 100 });
    const holder = db!.transaction(async () => wait(300));
    await wait(20);
    await db!.transaction(async (tx) => tx.query('SELECT 1'));
    await holder;
    const connect = events.find((e) => e.kind === 'connect');
    expect(connect).toBeDefined();
    expect(connect!.ms).toBeGreaterThanOrEqual(200);
    expect(connect!.pool).toMatchObject({ total: 1, idle: 0 });
    // Die haltende Transaktion dauerte ebenfalls über der Schwelle.
    expect(events.some((e) => e.kind === 'transaction' && e.ms >= 250)).toBe(true);
  });

  it('meldet eine langsame Einzelabfrage mit dem Anfang des SQL, aber ohne Parameter', async () => {
    const events = open({ slowMs: 100 });
    await db!.query('SELECT pg_sleep(0.2), $1::text', ['geheim-123']);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ kind: 'query', sql: 'SELECT pg_sleep(0.2), $1::text' });
    expect(JSON.stringify(events)).not.toContain('geheim-123');
  });

  it('schweigt unter der Schwelle und meldet Abfragen in einer Transaktion nur als Transaktion', async () => {
    const events = open({ slowMs: 100 });
    await db!.query('SELECT 1');
    await db!.transaction(async (tx) => tx.query('SELECT pg_sleep(0.2)'));
    expect(events.map((e) => e.kind)).toEqual(['transaction']);
  });
});
