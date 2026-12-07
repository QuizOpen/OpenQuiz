import { syncNative } from './native';
import { t } from './i18n.svelte';
import { ApiError, api, clearToken, currentToken, storeToken, type Account, type Role, type RoleProgress } from './api';

class Session {
  account = $state<Account | null>(null);
  role = $state<Role>('player');
  progress = $state<RoleProgress | null>(null);
  ready = $state(false);
  error = $state<string | null>(null);

  /** Lädt das Konto oder legt beim ersten Besuch automatisch einen Gast an. */
  async ensure(): Promise<Account> {
    if (this.account) return this.account;
    try {
      const me = await api<{ account: Account; role: Role; progress: RoleProgress }>('GET', '/me');
      this.account = me.account;
      this.role = me.role;
      this.progress = me.progress;
    } catch (err) {
      if (!(err instanceof ApiError) || err.status !== 401) {
        this.error = err instanceof Error ? err.message : t('common.error');
        this.ready = true;
        throw err;
      }
      const guest = await api<{ account: Account; sessionToken: string }>('POST', '/guest');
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
    void this.refresh().catch(() => {});
  }

  async refresh() {
    const me = await api<{ account: Account; role: Role; progress: RoleProgress }>('GET', '/me');
    this.account = me.account;
    this.role = me.role;
    this.progress = me.progress;
  }

  async logout() {
    try {
      await api('POST', '/auth/logout');
    } finally {
      clearToken();
      void syncNative(null);
      this.account = null;
      this.role = 'player';
      this.progress = null;
      this.ready = false;
    }
  }
}

export const session = new Session();
