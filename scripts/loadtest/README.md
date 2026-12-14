# Lasttest

Misst, wie viele gleichzeitig online Spieler ein Server der gewünschten Größe trägt. Die Umgebung ist eine eigene
(Postgres-Container `openquiz-loadtest`, API auf Port 3900) und berührt weder `scripts/dev.sh` noch andere Worktrees.

```bash
scripts/loadtest/run.sh up                       # einmalig, rund 15 Minuten
scripts/loadtest/run.sh mix 1000,2000,3000 vorher
scripts/loadtest/run.sh down
```

Braucht Docker, `npm ci` und `systemd-run --user`. Ergebnisse stehen auf der Konsole und in `.logs/loadtest/`.

- `SERVER_CPUS` (Standard `0-7`): Kerne, die sich API und Postgres teilen. Der Lastgenerator nimmt die übrigen
  (`CLIENT_CPUS`). `lscpu -e` zeigt, welche Nummern zum selben physischen Kern gehören.
- `USERS`, `ACTIVE`, `HISTORY`, `SEEN`: Größe der Testdaten (`seed.mjs`), Standard 10.000 Spieler.
- `STAGE_S`, `WARMUP_S`: Messdauer und Vorlauf je Stufe in Sekunden (60 und 30).

Jeder `mix`-Lauf beginnt mit demselben Datenstand (Kopie der Datenbank nach `up`), damit zwei Läufe vergleichbar sind.
Nach einem Wechsel des Schemas `down` und `up`.

`load.mjs` bildet die Weboberfläche nach: App öffnen, Startseite alle 15 s, eigene Züge mit 2–8 s Bedenkzeit,
Warten auf der Spielseite mit wachsendem Abstand. Ändert sich, was die Oberfläche abruft, gehört das Skript
nachgezogen. Der Bericht nennt je Stufe Latenzen pro Endpunkt, CPU von API und Datenbank und die teuersten
Abfragen aus `pg_stat_statements`.
