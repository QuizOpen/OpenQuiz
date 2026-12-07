/** Brücke zum nativen Android-Teil (nur in der App). Im Browser sind alle Funktionen wirkungslos. */
import { registerPlugin } from '@capacitor/core';
import { APP_MODE, api, serverUrl } from './api';

interface NotifyPlugin {
  /** Speichert Server und Sitzung für den Hintergrund-Abruf und fragt ggf. die Berechtigung an. */
  setCredentials(opts: { serverUrl: string; token: string }): Promise<{ notificationsAllowed: boolean }>;
  clearCredentials(): Promise<void>;
  /** Nur in der Play-Variante: FCM-Token des Geräts, sonst `null`. */
  getFcmToken(): Promise<{ token: string | null }>;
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
