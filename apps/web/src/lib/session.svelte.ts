import { syncNative } from './native';
import { notifications } from './notifications.svelte';
import { t } from './i18n.svelte';
import { ApiError, api, clearToken, currentToken, storeToken, type Account, type Action, type Role, type RoleProgress } from './api';

class Session {
  account = $state<Account | null>(null);
  role = $state<Role>('player');
  /** Was der Spieler darf, wie vom Server berechnet (`/me`). */
  permissions = $state<Action[]>([]);
  progress = $state<RoleProgress | null>(null);
  ready = $state(false);
  error = $state<string | null>(null);

  /** Lädt das Konto oder legt beim ersten Besuch automatisch einen Gast an. */
  async ensure(): Promise<Account> {
    if (this.account) return this.account;
    try {
      const me = await api('GET', '/me');
      this.account = me.account;
      this.role = me.role;
      this.permissions = me.permissions;
      this.progress = me.progress;
    } catch (err) {
      if (!(err instanceof ApiError) || err.status !== 401) {
        this.error = err instanceof Error ? err.message : t('common.error');
        this.ready = true;
        throw err;
      }
      const guest = await api('POST', '/guest');
      storeToken(guest.sessionToken);
      this.account = guest.account;
    }
    this.ready = true;
    this.error = null;
    void syncNative(currentToken());
    return this.account!;
  }

  set(account: Account, token?: string) {
    storeToken(token);
    this.account = account;
    this.ready = true;
    void syncNative(currentToken());
    void notifications.resubscribe();
    void this.refresh().catch(() => {});
  }

  async refresh() {
    const me = await api('GET', '/me');
    this.account = me.account;
    this.role = me.role;
    this.permissions = me.permissions;
    this.progress = me.progress;
  }

  can(action: Action): boolean {
    return this.permissions.includes(action);
  }

  async logout() {
    try {
      await api('POST', '/auth/logout');
    } finally {
      this.reset();
    }
  }

  /** Löscht das Konto auf dem Server und vergisst es hier. Schlägt das fehl, bleibt die Anmeldung bestehen. */
  async deleteAccount() {
    await api('DELETE', '/me');
    this.reset();
  }

  private reset() {
    clearToken();
    void syncNative(null);
    this.account = null;
    this.role = 'player';
    this.permissions = [];
    this.progress = null;
    this.ready = false;
  }
}

export const session = new Session();
