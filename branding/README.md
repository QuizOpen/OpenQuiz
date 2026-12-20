# Logo

Zwei Sprechblasen (Duell) mit Fragezeichen. Farben: Indigo `#4338ca`, Bernstein `#fbbf24`, Weiß.

- `mark.svgfrag` – das Motiv (Quelle für alle Varianten)
- `logo.svg` – App-Icon mit abgerundetem Hintergrund (Kopie: `apps/web/static/icon.svg`)
- `apps/web/static/logo-light.svg`, `logo-dark.svg` – Zeichen in der Kopfzeile von App und Infoseiten: dasselbe Motiv als freistehende Silhouette mit
  Verlauf (Grün nach Petrol), je für helles und dunkles Design. App-Icons und Store-Grafiken haben noch die alten Farben
- `maskable.svg` – vollflächig für maskierbare Icons und Android-Launcher
- `foreground.svg` – Vordergrund für adaptive Android-Icons (Hintergrundfarbe in `ic_launcher_background.xml`)
- `render-icons.mjs` – erzeugt alle PNGs (Aufruf siehe Dateikopf), auch das Play-Symbol `fastlane/metadata/android/de-DE/images/icon.png`
  (aus `logo.svg` ohne abgerundete Ecken: Play verlangt ein volles Quadrat und rundet selbst). Das Skript schreibt alle Icons neu und
  verändert dabei oft unbeteiligte PNGs byteweise; committe nur, was du ändern wolltest
- `feature-graphic.svg` – Funktionsgrafik für Google Play und F-Droid (1024×500); `render-feature-graphic.mjs` rendert sie nach
  `fastlane/metadata/android/de-DE/images/featureGraphic.jpg` (JPEG ohne Alphakanal, wie Play es verlangt) und kopiert sie nach `apps/web/static/og-image.jpg` (Linkvorschau der Website). Aufruf mit
  dem Playwright-Image: `docker run --rm -v "$PWD:/work" -w /work --user "$(id -u):$(id -g)" -e HOME=/tmp mcr.microsoft.com/playwright:v1.65.2-noble@sha256:d25b33f3d4d72b7cdc149823ebe8ced8df5d9cd2ceb543cfc92e1bfac071d2e5 node branding/render-feature-graphic.mjs`
  (Version des Images = Version des Pakets `playwright`)

Lizenz: CC BY-SA 4.0.
