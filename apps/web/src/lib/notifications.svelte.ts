/**
 * Benachrichtigungen im Browser, wenn man wieder dran ist.
 *
 * Zwei Wege, die sich ergänzen:
 * - Web-Push über den Service Worker, wenn der Betreiber VAPID-Schlüssel eingerichtet hat. Kommt auch bei
 *   geschlossenem Tab an.
 * - Lokal aus der offenen Seite: Die Startseite fragt regelmäßig nach (die Spielseite nur beim Laden und beim
 *   Zurückkommen); wird dabei eine Partie neu „du bist dran“, zeigt die Seite selbst eine Benachrichtigung,
 *   solange sie im Hintergrund liegt.
 *
 * Beide nutzen denselben `tag` (`game-<id>`), eine doppelte Meldung ersetzt die erste.
 * In der Android-App (APP_MODE) übernimmt die App das, hier ist alles aus. Ist die App auf dem Gerät installiert,
 * gibt auch der Browser die Benachrichtigungen an sie ab (`app-handover.ts`).
 */
import { APP_MODE, api } from './api';
import { handoverStep, nativeAppInstalled } from './app-handover';
import { t } from './i18n.svelte';

const OFF_KEY = 'oq_notify_off';
const BY_APP_KEY = 'oq_notify_by_app';
const KEEP_KEY = 'oq_notify_keep';

function stored(key: string): boolean {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function store(key: string, on: boolean) {
  try {
    if (on) localStorage.setItem(key, '1');
    else localStorage.removeItem(key);
  } catch {
    /* Speicher nicht verfügbar: gilt nur für diese Sitzung */
  }
}

function keyToBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0)) as Uint8Array<ArrayBuffer>;
}

class Notifications {
  /** Der Browser kann Benachrichtigungen anzeigen (und wir sind nicht in der App). */
  supported = $state(false);
  permission = $state<NotificationPermission>('default');
  /** Der Spieler hat sie hier ausdrücklich ausgeschaltet (die Erlaubnis selbst lässt sich nicht zurücknehmen). */
  off = $state(stored(OFF_KEY));
  /** Die installierte Android-App übernimmt, hier ist deshalb aus. */
  byApp = $state(stored(BY_APP_KEY));
  /** Web-Push ist beim Betreiber eingerichtet; sonst nur Benachrichtigungen bei offener Seite. */
  push = $state(false);
  busy = $state(false);
  error = $state('');

  #publicKey: string | null = null;
  #init: Promise<void> | null = null;
  #keep = stored(KEEP_KEY);
  #syncing: Promise<void> = Promise.resolve();

  get enabled(): boolean {
    return this.supported && this.permission === 'granted' && !this.off && !this.byApp;
  }

  /** Nachfragen lohnt sich: noch nie gefragt. Weglassen lässt sich die Frage nicht, das Spiel braucht Benachrichtigungen. */
  get askable(): boolean {
    return this.supported && this.permission === 'default' && !this.byApp;
  }

  /** Einmal pro Seite aufrufen, nachdem das Konto feststeht. Hält ein bestehendes Push-Abo aktuell. */
  init(): Promise<void> {
    this.#init ??= this.#setup();
    return this.#init;
  }

  async #setup() {
    if (APP_MODE || typeof window === 'undefined' || !('Notification' in window)) return;
    this.supported = true;
    this.permission = Notification.permission;
    if (!('serviceWorker' in navigator)) return;
    try {
      await navigator.serviceWorker.register('/sw.js');
      if ('PushManager' in window) {
        const config = await api('GET', '/push/config');
        this.#publicKey = config.webpush?.publicKey ?? null;
        this.push = Boolean(this.#publicKey);
      }
    } catch {
      /* Push nicht verfügbar: lokale Benachrichtigungen gehen trotzdem */
    }
    // Die App kann installiert oder entfernt werden, während die PWA im Hintergrund offen bleibt.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void this.#sync();
    });
    await this.#sync();
  }

  /** Gleicht Abo und installierte App ab; Läufe folgen nacheinander. */
  #sync(): Promise<void> {
    this.#syncing = this.#syncing.then(() => this.#syncOnce()).catch(() => {
      /* Push nicht verfügbar oder Server nicht erreichbar: der nächste Lauf versucht es wieder */
    });
    return this.#syncing;
  }

  async #syncOnce() {
    this.permission = Notification.permission;
    const installed = await nativeAppInstalled(navigator);
    if (installed === false) this.#setKeep(false);
    const step = handoverStep(installed, { byApp: this.byApp, keep: this.#keep, off: this.off, permission: this.permission });
    if (step === 'pause') {
      this.#setByApp(true);
      if (this.push) await this.#unsubscribe();
      return;
    }
    if (step === 'clear') this.#setByApp(false);
    if (!this.push || this.permission !== 'granted' || this.off) return;
    if (step === 'resume') {
      await this.#subscribe();
      this.#setByApp(false); // Erst nach dem Anmelden: sonst sähe das fehlende Abo wie „selbst ausgeschaltet“ aus.
      return;
    }
    const reg = await navigator.serviceWorker.ready;
    if (await reg.pushManager.getSubscription()) {
      await this.#subscribe(); // bestehendes Abo beim Server auffrischen
    } else {
      // Erlaubt, aber kein Abo: Der Spieler hat Push früher ausgeschaltet. Das bleibt so, bis er es wieder einschaltet.
      this.off = true;
      store(OFF_KEY, true);
    }
  }

  #setByApp(on: boolean) {
    this.byApp = on;
    store(BY_APP_KEY, on);
  }

  #setKeep(on: boolean) {
    this.#keep = on;
    store(KEEP_KEY, on);
  }

  async #unsubscribe() {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (!sub) return;
    await api('DELETE', '/push/subscriptions', { body: { channel: 'webpush', endpoint: sub.endpoint } });
    await sub.unsubscribe();
  }

  /**
   * Nach einer Anmeldung aufrufen: Abmelden löscht das Abo dieses Browsers auf dem Server, und `init` läuft nur
   * einmal pro Seite.
   */
  async resubscribe() {
    await this.init();
    if (!this.enabled || !this.push) return;
    try {
      const reg = await navigator.serviceWorker.ready;
      if (await reg.pushManager.getSubscription()) await this.#subscribe();
    } catch {
      /* Server nicht erreichbar: der nächste Aufruf von `init` meldet das Abo */
    }
  }

  async #subscribe() {
    const reg = await navigator.serviceWorker.ready;
    const sub =
      (await reg.pushManager.getSubscription()) ??
      (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(this.#publicKey!) }));
    const json = sub.toJSON();
    await api('POST', '/push/subscriptions', { body: { channel: 'webpush', endpoint: sub.endpoint, keys: json.keys } });
  }

  /** Fragt den Browser um Erlaubnis; muss aus einem Klick heraus aufgerufen werden. */
  async enable() {
    this.busy = true;
    this.error = '';
    try {
      await this.init();
      this.permission = await Notification.requestPermission();
      if (this.permission !== 'granted') throw new Error(t('notify.denied'));
      // Ausdrücklich eingeschaltet: Das gilt auch, wenn die App installiert ist.
      this.#setKeep(true);
      await this.#syncing;
      this.#setByApp(false);
      this.off = false;
      store(OFF_KEY, false);
      if (this.push) await this.#subscribe();
    } catch (e) {
      this.error = e instanceof Error ? e.message : t('notify.enableFailed');
    } finally {
      this.busy = false;
    }
  }

  async disable() {
    this.busy = true;
    this.error = '';
    try {
      this.off = true;
      store(OFF_KEY, true);
      if (this.push) await this.#unsubscribe();
    } catch (e) {
      this.error = e instanceof Error ? e.message : t('notify.disableFailed');
    } finally {
      this.busy = false;
    }
  }

  /** Zeigt „Du bist dran“, wenn die Seite gerade nicht zu sehen ist. */
  async yourTurn(gameId: string, opponent: string | null) {
    if (!this.enabled || document.visibilityState === 'visible') return;
    const title = t('notify.turnTitle');
    const options: NotificationOptions = {
      body: opponent ? t('notify.turnBody', { name: opponent }) : '',
      icon: '/icon.svg',
      tag: `game-${gameId}`,
      data: { url: `/game/${gameId}` },
    };
    try {
      const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
      if (reg) {
        await reg.showNotification(title, options);
        return;
      }
      const n = new Notification(title, options);
      n.onclick = () => {
        window.focus();
        location.href = `/game/${gameId}`;
      };
    } catch {
      /* Anzeige fehlgeschlagen: der Tab-Titel zeigt es trotzdem */
    }
  }
}

export const notifications = new Notifications();

/** Zuletzt gesehener Stand „ich bin dran“ je Partie, über Start- und Spielseite hinweg. */
const known = new Map<string, boolean>();
let listSeen = false;

/**
 * Meldet Partien, in denen man seit dem letzten Abruf neu dran ist.
 * `fullList`: die vollständige Liste der eigenen Partien (Startseite). Taucht darin nach dem ersten
 * Abruf eine Partie auf, in der man dran ist (jemand ist über den Einladungslink beigetreten), zählt das auch.
 */
export function watchTurns(games: { id: string; myTurn: boolean; opponent: string | null }[], fullList: boolean) {
  for (const g of games) {
    const before = known.get(g.id);
    if (g.myTurn && (before === false || (before === undefined && fullList && listSeen))) {
      void notifications.yourTurn(g.id, g.opponent);
    }
    known.set(g.id, g.myTurn);
  }
  if (fullList) listSeen = true;
}
