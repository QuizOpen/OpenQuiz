# Prüfung der Web-Oberfläche

Stand 18.12.2026, Code `c92385c`. Maßstab sind die
[Web Interface Guidelines von Vercel](https://github.com/vercel-labs/web-interface-guidelines/blob/434b7f9/command.md);
der Skill selbst ist nicht installiert. Was darüber hinausgeht, ist mit **(Zusatz)** markiert.

**Die Befunde stammen aus einer reinen Code-Prüfung:** Nichts davon wurde im Browser, am Gerät oder mit Screenreader ausprobiert. Kontraste sind aus den
Farbwerten berechnet. Die Rechtstexte, die Übersetzungstexte und die reine Logik unter `lib/` wurden nur
stichprobenartig durchsucht. Pfade gelten ab `apps/web/src`.

## Behoben

Die sechs dringlichsten Punkte sind umgesetzt. Die Abschnitte danach sind offen; ihre Zeilenangaben beziehen sich auf
den oben genannten Stand.

1. **Antwort-Auflösung:** ✓ und ✕ an den Antwortknöpfen, für Screenreader zusätzlich in Worten.
2. **Fokusring:** eigene Farbe `--focus` in `app.css`, hell ein gedämpftes Indigo (3,3:1), dunkel weiter Gelb.
3. **Rundenstand:** Die Zeichen ●✕○ und der Rundenknopf nennen die Treffer in Worten.
4. **Restzeit:** Zeitbalken mit Name und Sekunden, Ansage „Noch 5 Sekunden“.
5. **Fokus im Spiel:** Neue Fragen und Zugwechsel nehmen den Fokus mit; die Antwortknöpfe nutzen `aria-disabled`.
6. **Rückfragen:** vor Einladung zurückziehen, Clublink erneuern, Clubeinladung ablehnen, Admin-Rechte ändern,
   Korrektur zurückziehen, Beitrag ablehnen, Meldungen verwerfen und Sperre aufheben.

Geprüft in Chromium mit zwei Testkonten, nicht mit einem echten Screenreader oder auf Android. Nicht durchgeklickt:
Ergebnisbildschirm, Kategoriewahl nach einem Zug und die Rückfragen zu „Korrektur zurückziehen“, „Beitrag ablehnen“
und „Sperre aufheben“.

## Barrierefreiheit

- `routes/+layout.svelte:21`: `<main>` umschließt Kopf- und Fußzeile; kein Sprunglink zum Inhalt.
- `routes/+page.svelte:176`: Startseite mit Partien hat keine `h1`, ebenso die laufende Partie.
  `routes/invite/+page.svelte:75, 87, 111`: drei `h1`.
- `.error` steht an rund 30 Stellen ohne `role="alert"` oder `aria-live`; nur `ClubInvitations` und `FriendMenu` haben es.
- `lib/UserMenu.svelte:147`, `lib/LangSwitch.svelte:41`, `lib/FriendMenu.svelte:90`: `role="menu"` ohne
  Pfeiltasten; Escape gibt den Fokus nicht an den Auslöser zurück (Zusatz).
- `routes/leaderboard/+page.svelte:62`, `routes/club/[id]/+page.svelte:114`: `tablist` ohne `tabpanel` und
  Pfeiltasten (Zusatz).
- `routes/admin/+page.svelte:160-162`: gewählter Reiter nur an der Optik erkennbar.
- `lib/LangSwitch.svelte:35, 38`: das `aria-label` verdeckt, welche Sprache gerade gewählt ist.
- `lib/UserMenu.svelte:143`: Hinweispunkt auf offene Reviews nur Farbe und `title`.
- `app.css:62` (Zusatz): graues `.badge` hat im hellen Design 3,8:1, nötig sind 4,5:1.
- `lib/Shield.svelte:13` (Zusatz): voller Schutztag hat im dunklen Design 2,0:1 zur Karte.

## Formulare und Navigation

- Nur `placeholder`, kein Label: `routes/review/+page.svelte:99`, `routes/admin/+page.svelte:192, 259`.
- `lib/QuestionForm.svelte`, `routes/login/+page.svelte:50, 59`: Eingaben ohne `name`; beim Code fehlt
  `spellcheck="false"`.
- `routes/contribute/+page.svelte`, `routes/avatar/+page.svelte`: keine Warnung beim Verlassen mit ungespeicherten
  Eingaben.
- `routes/leaderboard/+page.svelte:47`: Der Reiter wird aus `?kind=` gelesen, aber beim Wechsel nicht
  zurückgeschrieben.
- Kein `<svelte:head>`: alle Seiten heißen gleich. Der Titel „du bist dran“ (`routes/game/[id]/+page.svelte:252`)
  wird beim Verlassen der Seite nicht zurückgesetzt (Zusatz).

## Texte, Zahlen, lange Inhalte

- `routes/contribute/+page.svelte:117`: öffnet mit „ und schließt mit geradem `"`.
- `lib/StatsLine.svelte:18`: `toFixed(1)` zeigt auf Deutsch „3.2 s“. `lib/stats.ts:7`: Prozentzeichen mit
  umbrechbarem Leerzeichen.
- `routes/game/[id]/+page.svelte:389`: Countdown ohne `tabular-nums`.
- `routes/stats/+page.svelte:263`: `text-overflow: ellipsis` wirkt auf einem Flex-Container nicht; lange Namen werden
  hart abgeschnitten.
- `lib/UserMenu.svelte:141`: Spitzname in der Kopfzeile ohne Kürzung. Ob 24 Zeichen ohne Leerzeichen bei 360 px
  überlaufen, ist **nicht geprüft**.

## Bewegung und Berührung

- Endlos laufende Animationen ohne Stopp-Knopf: `lib/DuelStage.svelte:44-45`,
  `routes/game/[id]/+page.svelte:624-630`, `routes/+page.svelte:329-333`, `routes/join/[code]/+page.svelte:72`.
  Bei „Bewegung reduzieren“ stehen sie still.
- Kein `:active`-Zustand im ganzen Projekt, und die Antwortknöpfe haben kein `:hover` (`app.css:47`). Für ein Spiel
  lohnt sich ein sichtbarer Druckzustand.
- Klein: kein `touch-action: manipulation`, `-webkit-tap-highlight-color` nicht gesetzt, Dialoge ohne
  `overscroll-behavior: contain`, `theme-color` (`app.html:6`) weicht vom Seitenhintergrund ab (vermutlich gewollte
  Markenfarbe).

## Unauffällig

Zoom nicht gesperrt, kein blockiertes Einfügen, kein `transition: all`, kein entfernter Fokusrahmen, keine klickbaren
`div`s, Bilder mit Maßen, Safe Areas berücksichtigt, `color-scheme` und Farben der `select`-Felder gesetzt, Daten über
`Intl`, Ladetexte mit „…“, lange Listen seitenweise, „Bewegung reduzieren“ bei allen Animationen beachtet.
