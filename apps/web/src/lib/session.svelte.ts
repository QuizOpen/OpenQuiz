import { ApiError, api, clearToken, storeToken, type Account } from './api';

class Session {
  account = $state<Account | null>(null);
  ready = $state(false);
  error = $state<string | null>(null);

  /** Lädt das Konto oder legt beim ersten Besuch automatisch einen Gast an. */
  async ensure(): Promise<Account> {
    if (this.account) return this.account;
    try {
      const me = await api<{ account: Account }>('GET', '/me');
      this.account = me.account;
    } catch (err) {
      if (!(err instanceof ApiError) || err.status !== 401) {
        this.error = err instanceof Error ? err.message : 'Fehler';
        this.ready = true;
        throw err;
      }
      const guest = await api<{ account: Account; sessionToken: string }>('POST', '/guest');
      storeToken(guest.sessionToken);
      this.account = guest.account;
    }
    this.ready = true;
    this.error = null;
    return this.account!;
  }

  set(account: Account, token?: string) {
    storeToken(token);
    this.account = account;
    this.ready = true;
  }

  async refresh() {
    this.account = (await api<{ account: Account }>('GET', '/me')).account;
  }

  async logout() {
    try {
      await api('POST', '/auth/logout');
    } finally {
      clearToken();
      this.account = null;
      this.ready = false;
    }
  }
}

export const session = new Session();
