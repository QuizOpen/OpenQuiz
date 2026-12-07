# Meldungskatalog mit dem deutschen Text als Schlüssel

Alle Texte, die Spieler vom Server sehen, stehen in einem Katalog (`packages/server/src/messages.ts`), Schlüssel ist der deutsche Text, Wert die englische Fassung, eingesetzte Werte als `{name}`. Fehlerklassen (`DomainError` und Unterklassen) nehmen nur Schlüssel dieses Katalogs an, die Regelmeldungen aus `@openquiz/core` sind als Typ `GameRuleMessage` eingebunden. Eine Meldung ohne Übersetzung kompiliert nicht.

Vorher übersetzte die API deutsche Meldungen erst beim Antworten, und ein Test suchte per regulärem Ausdruck nach `new XyzError('code', '…')`. Meldungen aus Variablen (Berechtigungen, Regelverstöße aus core, Push-Adressen) fand er nicht; sie kamen bei englischen Clients deutsch an.

## Considered Options

- **Eigene Schlüssel pro Meldung** (`game_not_found`): verworfen, weil jede Wurfstelle umbenannt werden müsste und der Code schwerer zu lesen wäre; der deutsche Text ist im Code die lesbarste Beschreibung. Umformulieren heißt Schlüssel und Eintrag zusammen ändern, das erzwingt der Typ.
- **Übersetzung beim Antworten beibehalten, nur den Test verbessern**: verworfen, weil jede neue Art, eine Meldung zu bauen, den Test wieder umgehen kann.
