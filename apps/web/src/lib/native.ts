/** Brücke zum nativen Android-Teil (nur in der App). Im Browser sind alle Funktionen wirkungslos. */
import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { appPathForLink } from './app-link';
import { APP_MODE, api, serverUrl } from './api';

interface NotifyPlugin {
  /** Speichert Server und Sitzung für den Hintergrund-Abruf und fragt ggf. die Berechtigung an. */
  setCredentials(opts: { serverUrl: string; token: string }): Promise<{ notificationsAllowed: boolean }>;
  clearCredentials(): Promise<void>;
  /** Nur in der Play-Variante: FCM-Token des Geräts, sonst `null`. */
  getFcmToken(): Promise<{ token: string | null }>;
  /** Android öffnet die App über einen Link der Instanz (App Link); auch der Start-Link kommt hier an. */
  addListener(event: 'linkOpened', handler: (data: { url: string }) => void): Promise<PluginListenerHandle>;
}

const Notify = registerPlugin<NotifyPlugin>('Notify');

/** Nach Anmeldung bzw. App-Start aufrufen. */
export async function syncNative(token: string | null): Promise<void> {
  if (!APP_MODE) return;
  try {
    if (!token) {
      await Notify.clearCredentials();
      return;
    }
    await Notify.setCredentials({ serverUrl: serverUrl(), token });
    const { token: fcm } = await Notify.getFcmToken();
    if (fcm) await api('POST', '/push/subscriptions', { body: { channel: 'fcm', endpoint: fcm } });
  } catch {
    // Plugin nicht vorhanden (z. B. Browser-Test der App-Variante) oder Server nicht erreichbar: ignorieren.
  }
}

/** Ruft `open` mit dem Pfad auf, wenn die App über einen Anmeldelink geöffnet wird. Gibt die Abmeldung zurück. */
export async function onAppLink(open: (path: string) => void): Promise<() => void> {
  if (!APP_MODE) return () => {};
  try {
    const handle = await Notify.addListener('linkOpened', ({ url }) => {
      const path = appPathForLink(url);
      if (path) open(path);
    });
    return () => void handle.remove();
  } catch {
    return () => {};
  }
}
