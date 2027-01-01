import { fileURLToPath } from 'node:url';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { collect, packageDirOf, productionDirs, render } from '../../scripts/licenses.ts';
import { currentVersion } from '../../scripts/version.ts';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
// Die App-Variante (Capacitor) landet in einem eigenen Ordner.
const out = process.env.VITE_TARGET === 'app' ? 'build-app' : 'build';

/**
 * Legt `licenses.txt` neben die Oberfläche: Lizenztexte aller Pakete, die im Bundle stecken, und aller
 * Produktions-Abhängigkeiten des Servers (scripts/licenses.ts). Verlinkt vom Impressum.
 */
function licensesFile(): Plugin {
  const header = `OpenQuiz verwendet die folgenden Open-Source-Komponenten.
OpenQuiz uses the following open-source components.

web = steckt in der Oberfläche, server/app = Server und Android-Hülle.

OpenQuiz selbst steht unter der GNU Affero General Public License v3.0 oder später: https://github.com/QuizOpen/OpenQuiz`;
  const text = (bundled: Iterable<string>) =>
    render(
      collect([
        { dirs: bundled, use: 'web' },
        { dirs: productionDirs(`${repoRoot}package-lock.json`, repoRoot), use: 'server/app' },
      ]),
      header,
    );
  return {
    name: 'openquiz-licenses',
    // Im Entwicklungsmodus gibt es kein Bundle: nur die Produktions-Abhängigkeiten aus der Lockfile.
    configureServer(server) {
      server.middlewares.use('/licenses.txt', (_req, res) => {
        res.setHeader('content-type', 'text/plain; charset=utf-8');
        res.end(text([]));
      });
    },
    generateBundle(_, bundle) {
      // SvelteKit baut auch ein Server-Bundle, das nie ausgeliefert wird; nur der Client zählt.
      if (this.environment?.name !== 'client') return;
      const bundled = new Set<string>();
      for (const file of Object.values(bundle)) {
        if (file.type !== 'chunk') continue;
        for (const id of Object.keys(file.modules)) {
          const dir = packageDirOf(id);
          if (dir) bundled.add(dir);
        }
      }
      const source = text(bundled);
      this.emitFile({ type: 'asset', fileName: 'licenses.txt', source });
    },
  };
}

export default defineConfig(({ mode }) => {
  // Ports aus der .env im Projektordner; ein Worktree bekommt eigene (scripts/dev.sh).
  const env = loadEnv(mode, repoRoot, '');
  return {
    // Version für die Anzeige im Footer (aus dem Git-Tag oder APP_VERSION, siehe scripts/version.ts).
    define: { __APP_VERSION__: JSON.stringify(currentVersion()) },
    plugins: [
      licensesFile(),
      /** Reine Single-Page-App: dieselben Dateien laufen im Browser (PWA) und in der Android-App. */
      sveltekit({
        preprocess: vitePreprocess(),
        adapter: adapter({ fallback: 'index.html', pages: out, assets: out }),
        // Die App wird aus einem Unterordner der APK geladen; relative Pfade vermeiden Probleme.
        paths: { relative: true },
        // Ohne Angabe schreibt SvelteKit die Bauzeit nach `_app/version.json`. F-Droid vergleicht seine APK Byte für Byte
        // mit unserer (docs/android.md), deshalb steht in der App die Version. Im Web bleibt die Zeit: Daran erkennt
        // eine offene Seite, dass neu ausgerollt wurde.
        ...(process.env.VITE_TARGET === 'app' ? { version: { name: currentVersion() } } : {}),
      }),
    ],
    server: {
      port: Number(env.WEB_PORT || 5173),
      // Im Entwicklungsmodus leitet Vite API-Aufrufe an den lokalen Server weiter.
      // Die Infoseiten liefert auch in der Entwicklung die API (apps/api/src/info.ts).
      proxy: Object.fromEntries(['/api', '/images/', '/info/', '/spielregeln', '/en/rules'].map((path) => [path, `http://localhost:${env.PORT || 3000}`])),
    },
  };
});
