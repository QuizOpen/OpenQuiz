# Vier-Augen-Prinzip in der Datenbank, eigene Beiträge eines Admins ohne Prüfer

Über einen Beitrag entscheidet nie sein Autor. Das erzwingt die Datenbank selbst (`CHECK (reviewer_id IS NULL OR reviewer_id <> author_id)` auf `contributions`), nicht nur der Service: Beiträge bringen XP und zählen für die Rolle Reviewer, und eine Lücke in einem einzelnen Codepfad dürfte nicht reichen, um sich selbst hochzustufen.

Admins dürfen den Status jeder Frage direkt setzen, auch den ihrer eigenen Einreichung. Das gilt als Handlung des Autors, nicht als Prüfung: Der Beitrag wird angenommen oder zurückgezogen, ohne `reviewer_id`, ohne XP und ohne Zählung in der Annahmequote. Die Review-Seite bietet eigene Beiträge weiterhin niemandem zur Freigabe an; sie zeigt sie nur an. Seine eigene offene Korrektur übernimmt oder verwirft ein Admin in der Administration, mit denselben Folgen (ohne Prüfer, XP und Zählung).

## Considered Options

- **Admins von der Regel ausnehmen** (den CHECK lockern): verworfen, weil Admin-Konten dann ihre eigene Annahmequote und XP aufbessern könnten, und weil die Regel dann nur noch im Service stünde.
- **Statuswechsel eigener Fragen für Admins sperren**: verworfen, weil ein Admin in einer kleinen Instanz oft der einzige Prüfer ist und eigene Fragen sonst nie ins Spiel kämen.
