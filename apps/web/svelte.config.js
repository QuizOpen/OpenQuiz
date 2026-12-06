import adapter from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

/** Reine Single-Page-App: dieselben Dateien laufen im Browser (PWA) und in der Android-App. */
export default {
  preprocess: vitePreprocess(),
  kit: {
    adapter: adapter({
      fallback: 'index.html',
      // Die App-Variante (Capacitor) landet in einem eigenen Ordner.
      pages: process.env.VITE_TARGET === 'app' ? 'build-app' : 'build',
      assets: process.env.VITE_TARGET === 'app' ? 'build-app' : 'build',
    }),
    // Die App wird aus einem Unterordner der APK geladen; relative Pfade vermeiden Probleme.
    paths: { relative: true },
  },
};
