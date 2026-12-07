# Coding Standards

Regeln für den Review. Was sich mechanisch prüfen lässt, prüfen Typprüfung, Tests und der Pre-Commit-Hook (`npm run check`); hier steht nur, was Urteilsvermögen braucht.

## Zeit kommt aus `deps.now()`

Zeitstempel, nach denen sortiert oder gefiltert wird, setzt der Service mit `deps.now()` und übergibt sie als Parameter, wie es `INSERT … created_at` in `questions/service.ts` und `auth/login.ts` tun. Den Spaltenstandard `DEFAULT now()` nimmt nur, was niemand sortiert oder vergleicht (etwa `schema_migrations.applied_at`). Für Test-Helfer, die direkt in die Datenbank schreiben, gilt dasselbe: `makeAccount` in `packages/server/test/helpers.ts` vergibt feste, aufsteigende Zeiten.

Warum: Die Tests laufen gegen PGlite, das `now()` nur auf Millisekunden auflöst. Zwei schnell nacheinander angelegte Zeilen bekommen dieselbe Zeit, und ein Test, der ihre Reihenfolge prüft, wird zufällig rot. Mit `deps.now()` steuert der Test die Uhr (`env.clock`) und die Reihenfolge ist festgelegt.

## Fehlermeldungen brauchen eine englische Übersetzung

Wer eine Fehlermeldung mit Code wirft (`new XyzError('code', 'Meldung')`), trägt die Übersetzung in `apps/api/src/i18n.ts` ein: feste Texte in `EN`, Texte mit eingesetzten Werten in `EN_PATTERNS`. Der Test `apps/api/test/i18n.test.ts` findet fehlende Einträge; im Review geht es darum, ob die Übersetzung inhaltlich stimmt.
