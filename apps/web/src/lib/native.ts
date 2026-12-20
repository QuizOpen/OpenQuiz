/** Brücke zum nativen Android-Teil (nur in der App). Im Browser sind alle Funktionen wirkungslos. */
import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { appPathForLink } from './app-link';
import { APP_MODE, api, serverUrl } from './api';

interface NotifyPlugin {
  /** Speichert Server und Sitzung für den Hintergrund-Abruf und fragt ggf. die Berechtigung an. */
  setCredentials(opts: { serverUrl: string; token: string }): Promise<{ notificationsAllowed: boolean }>;
  clearCredentials(): Promise<void>;
  /** Dauerhafte Verbindung (Vordergrunddienst): nur in der Variante ohne Google-Dienste (`supported`). */
  getLive(): Promise<LiveState>;
  /** Schaltet sie ein oder aus; beim Einschalten fragt Android nach der Ausnahme von der Akku-Optimierung. */
  setLive(opts: { enabled: boolean }): Promise<LiveState>;
  /** Nur in der Play-Variante: FCM-Token des Geräts, sonst `null`. */
  getFcmToken(): Promise<{ token: string | null }>;
  /** Android öffnet die App über einen Link der Instanz (App Link) oder eine Benachrichtigung; auch der Start-Link kommt hier an. */
  addListener(event: 'linkOpened', handler: (data: { url: string }) => void): Promise<PluginListenerHandle>;
}

export interface LiveState {
  supported: boolean;
  enabled: boolean;
  /** Android lässt die App im Standby ungebremst laufen (sonst kommen Meldungen verspätet). */
  batteryUnrestricted: boolean;
}

const Notify = registerPlugin<NotifyPlugin>('Notify');

const Share = registerPlugin<{ send(opts: { text: string }): Promise<void> }>('Share');

/**
 * Welche Arten von Benachrichtigungen die App anzeigen kann (`NotificationHelper`); der Server schickt ihr keine neueren.
 * 2: Clubeinladungen. Dieselbe Zahl schickt der Hintergrund-Abruf in `Inbox.java`.
 */
const NOTIFICATION_VERSION = 2;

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
    if (fcm) await api('POST', '/push/subscriptions', { body: { channel: 'fcm', endpoint: fcm, version: NOTIFICATION_VERSION } });
  } catch {
    // Plugin nicht vorhanden (z. B. Browser-Test der App-Variante) oder Server nicht erreichbar: ignorieren.
  }
}

/** Ruft `open` mit dem Pfad auf, wenn die App über einen Anmeldelink, einen Einladungslink oder eine Benachrichtigung geöffnet wird. Gibt die Abmeldung zurück. */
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

/** Öffnet den Teilen-Dialog von Android; `false`, wo es ihn nicht gibt (Browser, auch der Browser-Test der App-Variante). */
export async function shareNative(text: string): Promise<boolean> {
  if (!APP_MODE) return false;
  try {
    await Share.send({ text });
    return true;
  } catch {
    return false;
  }
}

/** Zustand der dauerhaften Verbindung, oder `null`, wo es sie nicht gibt (Browser, Play-Variante). */
export async function getLive(): Promise<LiveState | null> {
  if (!APP_MODE) return null;
  try {
    const state = await Notify.getLive();
    return state.supported ? state : null;
  } catch {
    return null;
  }
}

export async function setLive(enabled: boolean): Promise<LiveState> {
  return Notify.setLive({ enabled });
}
