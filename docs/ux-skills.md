# Recherche: UX-Skills für Spiele-Apps

Stand 18.12.2026. Gemeint sind Agent-Skills (`SKILL.md`) für Claude Code. **Nichts davon ist installiert.**

Gelesen wurden die Skill-Dateien im Original (flacher Klon, angegebener Commit). Ausgeführt wurde nichts, und Skripte
und Referenzdateien sind nicht vollständig geprüft. Vor einer Installation also selbst hineinsehen.

## Ergebnis

Die Skills speziell für Spiele zielen fast alle auf Engines (Unity, Godot). OpenQuiz ist eine Svelte-Web-App in einer
Capacitor-Hülle und rundenbasiert. Davon passen die **Grundsätze**, nicht der Code. Am meisten bringt deshalb eine
Mischung: ein Web-Prüfskill, ein Animations-Skill und eine Game-Feel-Referenz.

Empfehlung, in dieser Reihenfolge:

1. **web-design-guidelines** für eine Prüfung der vorhandenen Oberfläche.
2. **find-animation-opportunities** und **break-ui** für Rückmeldung und Grenzfälle.
3. **juice-principles** als Nachschlagewerk, wenn es um Spielgefühl geht.

## Für Spiele

| Skill | Inhalt | Passung zu OpenQuiz |
|---|---|---|
| [game-juice](https://github.com/m4bwav/game-juice) (`1d157c7`, MIT): `juice-principles`, `juice-scan`, `juice-apply` | 29 Grundsätze mit Quellen, Startwerte, Grenzen für Blitzen und Bewegung; Audit und Umsetzung | **Teilweise gut.** Unterscheidet ausdrücklich rundenbasierte Spiele (P-23). Aber: `juice_scan.py` liest keine `.svelte`-Dateien, der Audit würde die Oberfläche also übersehen. Sehr kleines Projekt (3 Sterne). Die Skills wollen sich bei Fälligkeit selbst aktualisieren (`evergreen-refresh`) |
| [game-feel](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/blob/main/skills/disciplines/game-feel/SKILL.md) (`47ad654`, Apache 2.0) | Rückmeldung in drei Stufen, Easing, Squash & Stretch, Schalter für Wackeln und Blitzen | **Als Ideengeber.** Beispiele in Godot und Unity; Kamera-Wackeln und Hit-Stop braucht ein Quiz kaum |
| [game-ui-ux](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/blob/main/skills/disciplines/game-ui-ux/SKILL.md) (`47ad654`, Apache 2.0) | HUD, Menüfluss, Safe Areas, Gamepad, Textlängen | **Gering.** Schwerpunkt Engine und Gamepad. Brauchbar: Farbe nie als einziges Signal, deutsche Texte etwa 30 % länger |
| [mobile-game-ui](https://github.com/ahmed1921/mobile-game-ui-skill) (`6c88829`, MIT) | Aufbau erfolgreicher Handyspiele, 18 Regeln, Icons, Motion; Bau in Unity | **Mit Vorsicht.** Regeln wie „ein Hauptknopf“ und „jeden Zustand gestalten“ passen. Währungsleisten, rote Punkte und Belohnungsshows widersprechen eher [Dranbleiben, ohne zu nerven](motivation.md). 2 Sterne |
| [game-ux-ui-design](https://github.com/SillyToolValley/game-ux-ui-skill) (`b13b9cb`, MIT) | Ein ausgeliefertes Spiel als Vorbild je Bildschirm, bauen, per Screenshot vergleichen; baut auch HTML | **Für Neuentwürfe** (z. B. Ergebnis-Bildschirm). Optionales Python-Werkzeug mit Playwright. 9 Sterne |

## Allgemeine UX-Skills, die hier mehr bringen

| Skill | Inhalt | Passung |
|---|---|---|
| [web-design-guidelines](https://github.com/vercel-labs/agent-skills/tree/main/skills/web-design-guidelines) (Vercel, `18e8440`) | Prüft UI-Code gegen [feste Regeln](https://github.com/vercel-labs/web-interface-guidelines): Barrierefreiheit, Fokus, Touch, Safe Areas, Animation, Sprachen. Meldet `datei:zeile` | **Hoch.** Prüft Code direkt. Im Skill-Ordner steht keine eigene Lizenzdatei |
| [find-animation-opportunities](https://github.com/emilkowalski/skills/tree/main/skills/find-animation-opportunities) (`82d613b`, MIT) | Sucht Stellen, an denen Bewegung fehlt, und verwirft unnötige; nur lesend | **Hoch** für Antwort, Rundenwechsel, Ergebnis |
| [break-ui](https://github.com/emilkowalski/skills/tree/main/skills/break-ui) (`82d613b`, MIT) | Füttert die Oberfläche mit langen Namen, Nullwerten, Emoji usw. | **Hoch** für Spielernamen, Clubnamen, Fragetexte |
| [accessibility-review](https://github.com/anthropics/knowledge-work-plugins/blob/main/design/skills/accessibility-review/SKILL.md) (Anthropic, Plugin „Design“, `cda82fc`) | WCAG-2.1-AA-Audit | **Mittel.** Führt 44 × 44 px (2.5.5) unter AA; das ist in WCAG 2.1 eine AAA-Regel. Das Plugin bringt viele Konnektoren mit (Asana, Slack, Figma …) |
| [frontend-design](https://github.com/anthropics/skills/tree/main/skills/frontend-design) (Anthropic, `c82f95b`) | Eigenständige Gestaltung statt Vorlagen-Look | **Gering**, solange der bestehende Stil bleibt |

Nicht näher geprüft: [Claude-Code-Game-Studios](https://github.com/Donchitos/Claude-Code-Game-Studios) (`ux-design` und
`ux-review` hängen an Hilfsskripten eines ganzen Studio-Gerüsts),
[ui-design-skills](https://github.com/Dex719/ui-design-skills) (keine Lizenzdatei) und die Plugins „ux-ui-audit“,
„UI Design Review“ und „UX Grandmaster“ aus dem Plugin-Verzeichnis (nur die Beschreibung gesehen).

## Nebenbefund zu OpenQuiz

Per Textsuche in `apps/web/src`, nicht am Gerät geprüft:

- Alle fünf `.svelte`-Dateien mit CSS-Animationen oder Übergängen berücksichtigen `prefers-reduced-motion`, das
  Konfetti ebenfalls.
- Es gibt weder Ton noch Vibration (kein `vibrate`, `haptic`, `Audio`). Ob das gewollt ist, ist in `docs/` nicht
  festgehalten, soweit die Suche reicht. Falls gewünscht, wäre kurze Haptik bei richtiger und falscher Antwort der
  kleinste Einstieg, abschaltbar.
