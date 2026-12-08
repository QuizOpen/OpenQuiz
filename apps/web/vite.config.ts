import { fileURLToPath } from 'node:url';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig, loadEnv } from 'vite';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));

export default defineConfig(({ mode }) => {
  // Ports aus der .env im Projektordner; ein Worktree bekommt eigene (scripts/dev.sh).
  const env = loadEnv(mode, repoRoot, '');
  return {
    plugins: [sveltekit()],
    server: {
      port: Number(env.WEB_PORT || 5173),
      // Im Entwicklungsmodus leitet Vite API-Aufrufe an den lokalen Server weiter.
      proxy: { '/api': `http://localhost:${env.PORT || 3000}` },
    },
  };
});
