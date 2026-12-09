import { fileURLToPath } from 'node:url';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { defineConfig, loadEnv } from 'vite';
import { currentVersion } from '../../scripts/version.ts';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
// Die App-Variante (Capacitor) landet in einem eigenen Ordner.
const out = process.env.VITE_TARGET === 'app' ? 'build-app' : 'build';

export default defineConfig(({ mode }) => {
  // Ports aus der .env im Projektordner; ein Worktree bekommt eigene (scripts/dev.sh).
  const env = loadEnv(mode, repoRoot, '');
  return {
    // Version für die Anzeige im Footer (aus dem Git-Tag oder APP_VERSION, siehe scripts/version.ts).
    define: { __APP_VERSION__: JSON.stringify(currentVersion()) },
    plugins: [
      /** Reine Single-Page-App: dieselben Dateien laufen im Browser (PWA) und in der Android-App. */
      sveltekit({
        preprocess: vitePreprocess(),
        adapter: adapter({ fallback: 'index.html', pages: out, assets: out }),
        // Die App wird aus einem Unterordner der APK geladen; relative Pfade vermeiden Probleme.
        paths: { relative: true },
      }),
    ],
    server: {
      port: Number(env.WEB_PORT || 5173),
      // Im Entwicklungsmodus leitet Vite API-Aufrufe an den lokalen Server weiter.
      proxy: { '/api': `http://localhost:${env.PORT || 3000}` },
    },
  };
});
