import { api } from './api';
import { session } from './session.svelte';

/** Offene Aufgaben im Review, als Zahl im Menü. */
class ReviewTasks {
  count = $state(0);

  async refresh(): Promise<void> {
    if (!session.can('review_submission')) {
      this.count = 0;
      return;
    }
    // Die Zahl ist ein Hinweis; schlägt der Abruf fehl, bleibt die alte stehen.
    this.count = await api('GET', '/review/count').then((r) => r.count, () => this.count);
  }
}

export const reviewTasks = new ReviewTasks();
