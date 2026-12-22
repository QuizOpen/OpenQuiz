import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import {
  authConfig,
  cleanupInactiveGuests,
  createPgDb,
  createServices,
  createFcmSender,
  createNotifier,
  createSmtpMailer,
  createUnifiedPushSender,
  createWebPushSender,
  parseServiceAccount,
  purgeExpiredLogins,
  purgeNotifications,
  vapidFromEnv,
  importInitialQuestions,
  importNewsEditions,
  parseNewsUrl,
  migrate,
  matchWaiting,
  processInactivity,
  purgeRateLimitEvents,
  purgeStaleQueue,
  remindIdlePlayers,
  warnStreaks,
  smtpConfigFromEnv,
  type Mailer,
} from '@openquiz/server';
import { createApp } from './app';
import { certFingerprintsFromEnv } from './app-links';
import { serveImages } from './images';
import { serveInfo } from './info';
import { operatorFromEnv } from './operator';
import { serveWeb } from './web';

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Umgebungsvariable ${name} fehlt (siehe .env.example)`);
  return value;
}

const MIGRATIONS_DIR = process.env.MIGRATIONS_DIR ?? fileURLToPath(new URL('../../../packages/db/migrations', import.meta.url));
// Fragendateien für die Erstbefüllung einer neuen Datenbank; QUESTIONS_DIR=off schaltet sie ab.
const QUESTIONS_DIR = process.env.QUESTIONS_DIR || fileURLToPath(new URL('../../../data/questions', import.meta.url));
// Wochenausgaben der Kategorie „Aktuelles“ (siehe docs/deploy.md). Ohne Adresse bleibt die Kategorie leer und ungenutzt.
const NEWS_QUESTIONS_URL = process.env.NEWS_QUESTIONS_URL ? parseNewsUrl(process.env.NEWS_QUESTIONS_URL) : null;

async function main() {
  // Langsames melden, damit ein Hänger im Spiel hinterher erklärbar ist (siehe docs/deploy.md, „Langsame Anfragen“).
  const db = createPgDb(required('DATABASE_URL'), {
    maxConnections: Number(process.env.DATABASE_POOL_SIZE) || undefined,
    onSlow: (e) => {
      const what = { connect: 'wartete auf eine Verbindung', transaction: 'Transaktion dauerte', query: 'Abfrage dauerte' }[e.kind];
      console.warn(`Datenbank langsam: ${what} ${e.ms} ms (Pool: ${e.pool.total} offen, ${e.pool.idle} frei, ${e.pool.waiting} wartend)${e.sql ? `: ${e.sql}` : ''}`);
    },
  });
  const applied = await migrate(db, MIGRATIONS_DIR);
  if (applied.length) console.log(`Migrationen angewendet: ${applied.join(', ')}`);

  const baseUrl = required('PUBLIC_BASE_URL');
  const mailer: Mailer = createSmtpMailer(smtpConfigFromEnv(process.env));

  // Benachrichtigungen: Postfach immer, Push-Kanäle nur wenn konfiguriert.
  const allowPrivate = process.env.PUSH_ALLOW_PRIVATE_ENDPOINTS === 'true';
  const vapid = vapidFromEnv(process.env);
  const fcmJson = process.env.FCM_SERVICE_ACCOUNT;
  const notifier = createNotifier({
    db,
    senders: {
      unifiedpush: createUnifiedPushSender({ allowPrivate }),
      ...(vapid ? { webpush: createWebPushSender(vapid) } : {}),
      ...(fcmJson ? { fcm: createFcmSender({ serviceAccount: parseServiceAccount(fcmJson) }) } : {}),
    },
    onError: (err) => console.error('Push fehlgeschlagen:', err),
  });
  const services = createServices({
    db,
    mailer,
    auth: authConfig({ baseUrl, secret: required('AUTH_SECRET') }),
    timeZone: process.env.TIME_ZONE || undefined,
    notifier,
  });
  const { games, auth } = services;

  const corsOrigins = [
    new URL(baseUrl).origin,
    // Ursprünge der Android-App (Capacitor).
    'https://localhost',
    'http://localhost',
    'capacitor://localhost',
    ...(process.env.CORS_ORIGINS?.split(',').map((s) => s.trim()).filter(Boolean) ?? []),
  ];

  const app = createApp({
    services,
    corsOrigins,
    trustProxy: process.env.TRUST_PROXY === 'true',
    cookieSecure: baseUrl.startsWith('https://'),
    onSlowRequest: (r) => console.warn(`Anfrage langsam: ${r.method} ${r.route} ${r.status} nach ${r.ms} ms`),
    operator: operatorFromEnv(process.env),
    androidCertSha256: certFingerprintsFromEnv(process.env),
    push: { vapidPublicKey: vapid?.publicKey ?? null, fcmEnabled: Boolean(fcmJson), allowPrivateEndpoints: allowPrivate },
  });

  serveImages(app);
  serveInfo(app, baseUrl);

  const webDist = resolve(process.env.WEB_DIST ?? fileURLToPath(new URL('../../web/build', import.meta.url)));
  if (existsSync(webDist)) {
    serveWeb(app, webDist, baseUrl);
  } else {
    console.warn(`Kein Web-Build unter ${webDist}; es wird nur die API ausgeliefert.`);
  }

  const run = (name: string, fn: () => Promise<unknown>) =>
    fn().catch((err) => console.error(`Hintergrundjob ${name} fehlgeschlagen:`, err));
  // Ein Lauf, der länger dauert als sein Abstand, wird nicht von einem zweiten überholt.
  const every = (ms: number, name: string, fn: () => Promise<unknown>) => {
    let running = false;
    const tick = async () => {
      if (running) return;
      running = true;
      await run(name, fn);
      running = false;
    };
    void tick();
    setInterval(() => void tick(), ms).unref();
  };
  // Steht der Prozess selbst still (lange Berechnung, Speicherbereinigung, überlasteter Rechner), hängen alle Anfragen
  // gleichzeitig, ohne dass die Datenbank etwas merkt. Das zeigt sich hier als Verzögerung der Ereignisschleife.
  const loop = monitorEventLoopDelay({ resolution: 20 });
  loop.enable();
  setInterval(() => {
    const maxMs = Math.round(loop.max / 1e6);
    if (maxMs >= 500) console.warn(`Prozess langsam: Ereignisschleife stand bis zu ${maxMs} ms still (letzte 10 s)`);
    loop.reset();
  }, 10_000).unref();

  every(10 * 60_000, 'Inaktivität', async () => {
    const r = await processInactivity(games);
    if (r.reminded || r.expired) console.log('Inaktivität:', r);
    // Nach dem Verfall, damit niemand an eine gerade beendete Partie erinnert wird.
    const idle = await remindIdlePlayers(games);
    if (idle) console.log(`Abwesende Spieler erinnert: ${idle}`);
    // Zuletzt: Wer heute schon eine Erinnerung bekam, wird nicht auch noch wegen der Serie gewarnt.
    const warned = await warnStreaks(games);
    if (warned) console.log(`Vor dem Ende der Serie gewarnt: ${warned}`);
  });
  every(60_000, 'Warteschlange', () => purgeStaleQueue(games));
  every(10_000, 'Gegnersuche', () => matchWaiting(games));
  every(60 * 60_000, 'Rate-Limits', () => purgeRateLimitEvents(db, new Date(Date.now() - 2 * 86_400_000)));
  every(6 * 60 * 60_000, 'Postfach', () => purgeNotifications(db, new Date(Date.now() - 14 * 86_400_000)));
  every(24 * 60 * 60_000, 'Gäste', () => cleanupInactiveGuests(auth));
  every(24 * 60 * 60_000, 'Sitzungen', () => purgeExpiredLogins(db, new Date()));

  if (NEWS_QUESTIONS_URL) {
    every(6 * 60 * 60_000, 'Aktuelle Fragen', async () => {
      for (const r of await importNewsEditions(db, NEWS_QUESTIONS_URL)) {
        if (r.error) console.error(`Aktuelle Fragen aus ${r.file}: ${r.error}`);
        else if (r.expired) console.log(`Aktuelle Fragen aus ${r.file}: schon abgelaufen, nicht übernommen`);
        else console.log(`Aktuelle Fragen aus ${r.file}: ${r.imported} importiert, ${r.duplicates} vorhanden, ${r.invalid?.length ?? 0} ungültig`);
      }
    });
  }

  // Neue Datenbank: alle mitgelieferten Fragen laden. Läuft im Hintergrund, damit die App sofort antwortet.
  if (QUESTIONS_DIR !== 'off' && existsSync(QUESTIONS_DIR)) {
    void run('Erstbefüllung mit Fragen', async () => {
      const results = await importInitialQuestions(db, QUESTIONS_DIR);
      if (!results) return;
      for (const r of results) {
        console.log(`Fragen aus ${r.file}: ${r.imported} importiert, ${r.duplicates} vorhanden, ${r.invalid.length} ungültig`);
      }
    });
  }

  const port = Number(process.env.PORT ?? 3000);
  serve({ fetch: app.fetch, port }, () => console.log(`OpenQuiz läuft auf Port ${port}`));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
