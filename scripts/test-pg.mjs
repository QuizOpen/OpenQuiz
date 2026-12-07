#!/usr/bin/env node
// Server-Tests gegen echtes PostgreSQL in einer Wegwerf-Datenbank:
// legt openquiz_test_<pid> an, führt die Tests aus und löscht die Datenbank wieder.
//
//   npm run test:pg                    gegen das Dev-Postgres aus docker-compose.dev.yml
//   npm run test:pg -- -t Rangliste    weitere Argumente gehen an vitest
//
// Verbindung zum Anlegen und Löschen: PG_ADMIN_URL (Standard: Dev-Zugangsdaten, Datenbank postgres).
import { spawnSync } from 'node:child_process';
import pg from 'pg';

const adminUrl = process.env.PG_ADMIN_URL ?? 'postgres://openquiz:openquiz@localhost:5432/postgres';
const dbName = `openquiz_test_${process.pid}`;
const testUrl = new URL(adminUrl);
testUrl.pathname = `/${dbName}`;

async function admin(sql) {
  const client = new pg.Client({ connectionString: adminUrl });
  try {
    await client.connect();
  } catch (err) {
    console.error(`Postgres unter ${new URL(adminUrl).host} nicht erreichbar (${err.message}).`);
    console.error('Erst docker compose -f docker-compose.dev.yml up -d starten oder PG_ADMIN_URL setzen.');
    process.exit(1);
  }
  try {
    await client.query(sql);
  } finally {
    await client.end();
  }
}

await admin(`CREATE DATABASE ${dbName}`);
let status = 1;
try {
  const run = spawnSync('npx', ['vitest', 'run', 'packages/server', ...process.argv.slice(2)], {
    stdio: 'inherit',
    env: { ...process.env, PG_TEST_URL: testUrl.toString() },
  });
  status = run.status ?? 1;
} finally {
  await admin(`DROP DATABASE IF EXISTS ${dbName} WITH (FORCE)`);
}
process.exit(status);
