import { api, type ApiOutput } from './api';

export type Operator = NonNullable<ApiOutput<'GET', '/operator'>['operator']>;

/**
 * Betreiber der Instanz, bei der die Oberfläche angemeldet ist (in der Android-App also der gewählte Server).
 * Wird einmal geladen und danach wiederverwendet; `null`, wenn die Instanz keinen hinterlegt hat.
 */
class OperatorStore {
  data = $state<Operator | null>(null);
  status = $state<'idle' | 'loading' | 'ready' | 'error'>('idle');
  error = $state('');

  async load(): Promise<void> {
    if (this.status === 'loading' || this.status === 'ready') return;
    this.status = 'loading';
    try {
      this.data = (await api('GET', '/operator')).operator;
      this.status = 'ready';
    } catch (e) {
      this.error = e instanceof Error ? e.message : '';
      this.status = 'error';
    }
  }
}

export const operator = new OperatorStore();
