import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [sveltekit()],
  server: {
    // Im Entwicklungsmodus leitet Vite API-Aufrufe an den lokalen Server weiter.
    proxy: { '/api': 'http://localhost:3000' },
  },
});
