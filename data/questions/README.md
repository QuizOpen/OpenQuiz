# Fragen-Dateien

Fragen werden als JSON importiert (`npm run import-questions -w @openquiz/api -- <datei> [--approve]`).

```json
{
  "language": "de",
  "source": "Name der Quelle",
  "license": "CC BY-SA 4.0",
  "questions": [
    { "category": "geografie", "text": "Frage?", "correct": "Richtig", "wrong": ["A", "B", "C"], "difficulty": "easy" }
  ]
}
```

- `category` muss eine vorhandene Kategorie-ID sein (siehe Migration `0004_seed_categories.sql`).
- Die Reihenfolge der Antworten wird beim Import (stabil) gemischt.
- Ohne `--approve` sind Fragen „ungeprüft“ und kommen erst nach Freigabe (Admin-Bereich) ins Spiel.
  Importe aus fremden Quellen (z. B. Open Trivia DB, CC BY-SA 4.0, oder KI-Entwürfe) sollten immer so geladen
  und vor der Freigabe geprüft werden; `source` und `license` landen als Lizenzhinweis in der Frageversion.
- `language` legt die Sprache fest (`de` oder `en`). Fragen werden nur in Partien derselben Sprache gestellt.
- `de-seed.json` enthält 120 eigene Startfragen (10 je Kategorie) unter CC BY-SA 4.0.
- `en-seed.json` enthält 120 englische Startfragen (10 je Kategorie) unter CC BY-SA 4.0: überwiegend Übersetzungen
  der deutschen Fragen; Deutschland-spezifische Fragen sind durch international bekannte ersetzt.
