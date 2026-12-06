import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'org.openquiz.app',
  appName: 'OpenQuiz',
  // Gebaut mit `npm run build:app -w @openquiz/web` (VITE_TARGET=app).
  webDir: '../web/build-app',
  android: { allowMixedContent: false },
};

export default config;
