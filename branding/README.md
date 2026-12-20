# Logo

Zwei Sprechblasen (Duell) mit Fragezeichen, als Silhouette mit Verlauf: Grün `#b4d69a` über `#69c3ae` nach Petrol `#2f95ae`,
auf fast schwarzer Kachel `#0b1012`.

- `mark.svgfrag` – das Motiv (Quelle für alle Varianten)
- `logo.svg` – App-Icon mit abgerundetem Hintergrund (Kopie: `apps/web/static/icon.svg`)
- `apps/web/static/logo-light.svg`, `logo-dark.svg` – Zeichen in der Kopfzeile von App und Infoseiten: dasselbe Motiv ohne Kachel,
  je für helles (kräftigerer Verlauf) und dunkles Design
- `maskable.svg` – vollflächig für maskierbare Icons und Android-Launcher
- `foreground.svg` – Vordergrund für adaptive Android-Icons (Hintergrundfarbe in `ic_launcher_background.xml`; dieselbe Farbe
  steht in `render-icons.mjs` für die Startbildschirme und in `feature-graphic.svg`)
- `render-icons.mjs` – erzeugt alle PNGs (Aufruf siehe Dateikopf), auch das weiße Symbol der Android-Benachrichtigungen
  (`res/drawable-*/ic_stat_openquiz.png`, aus `mark.svgfrag`) und das Play-Symbol `fastlane/metadata/android/<Sprache>/images/icon.png`
  (aus `play-icon.svg`). Das Skript schreibt alle Icons neu und
  verändert dabei oft unbeteiligte PNGs byteweise; committe nur, was du ändern wolltest
- `play-icon.svg` – Symbol des Store-Eintrags: detailreicher als das App-Icon (das vollständige Zeichen, darunter groß Fuchs und Frosch
  aus den Avataren mit dem Spielstand), als volles Quadrat, denn Play rundet selbst. Die installierte App behält das einfache Icon aus `logo.svg`
- `feature-graphic.svg`, `feature-graphic-en.svg` – Funktionsgrafik für Google Play und F-Droid (1024×500), deutsch und englisch.
  Die Mitte bleibt ruhig, dort liegt bei hinterlegtem Video der Abspielknopf. `render-feature-graphic.mjs` rendert beide nach
  `fastlane/metadata/android/<Sprache>/images/featureGraphic.jpg` (JPEG ohne Alphakanal, wie Play es verlangt) und kopiert die
  deutsche nach `apps/web/static/og-image.jpg` (Linkvorschau der Website). Aufruf mit
  dem Playwright-Image: `docker run --rm -v "$PWD:/work" -w /work --user "$(id -u):$(id -g)" -e HOME=/tmp mcr.microsoft.com/playwright:v1.65.2-noble@sha256:d25b33f3d4d72b7cdc149823ebe8ced8df5d9cd2ceb543cfc92e1bfac071d2e5 node branding/render-feature-graphic.mjs`
  (Version des Images = Version des Pakets `playwright`)

Lizenz: CC BY-SA 4.0.
