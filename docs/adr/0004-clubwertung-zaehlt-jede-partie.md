# In die Club-Wertung zählt jede Partie zwischen Mitgliedern

Eine Partie gehört nicht zu einem Club. Sie zählt in jedem Club, in dem beide beim Ende der Partie Mitglied sind, egal wie sie gestartet wurde, und das Ergebnis wird dabei je Club festgehalten. So braucht es keine neue Partieart und keine Club-Auswahl beim Herausfordern, bei der Revanche oder in der Gegnersuche.

## Considered Options

- **Clubpartie, die zu genau einem Club gehört**: verworfen, weil Spieler in mehreren Clubs bei jedem Start wählen müssten und eine Partie gegen denselben Freund je nach Startweg zählen würde oder nicht.
- **Rangliste aus den Partien aller Mitglieder berechnen, ohne sie festzuhalten**: verworfen, weil Ein- und Austritte dann rückwirkend alte Stände ändern würden.
- **XP statt Ligapunkten**: verworfen, weil auch Niederlagen XP bringen und damit vor allem Vielspielen gewänne.

## Folgen

- Dieselbe Partie kann in mehreren Clubs Punkte bringen.
- Jede Partie ändert Elo ([ADR 0006](0006-jede-partie-zaehlt-fuer-elo.md)), eine Clubpartie also Elo und Ligapunkte zugleich.
- Was beim Partie-Ende nicht festgehalten wurde, lässt sich nicht verlässlich nachtragen: Frühere Mitgliedschaften werden nicht aufbewahrt.
