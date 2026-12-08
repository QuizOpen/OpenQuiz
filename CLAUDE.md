# OpenQuiz

- Jede Aufgabe mit Änderungen läuft auf eigenem Branch in eigenem Worktree: `scripts/feature.sh feature/<name>`, dann EnterWorktree mit dem ausgegebenen Pfad. Der Hauptordner gehört keiner Session. Details: [docs/dev.md](docs/dev.md) („Parallel arbeiten“)

- Lokale Umgebung, Logs (`.logs/`), Datenbankzugang, Login ohne E-Mail (`dev-session`), Prüfbefehle: [docs/dev.md](docs/dev.md)
- Fachbegriffe (Beitrag, Meldung, gesperrt, Gewicht …): [GLOSSARY.md](GLOSSARY.md); getroffene Entscheidungen: [docs/adr/](docs/adr/)
- Review-Regeln: [CODING_STANDARDS.md](CODING_STANDARDS.md)
- APKs bauen: `scripts/android-build.sh`, Details in [docs/android.md](docs/android.md); Betrieb: [docs/deploy.md](docs/deploy.md)
