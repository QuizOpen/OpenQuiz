import type { GameSummary } from './api';

/** Die nächste andere Partie, in der man dran ist: die, die am längsten wartet. `null`, wenn keine wartet. */
export function nextGameId(games: Pick<GameSummary, 'id' | 'status' | 'myTurn' | 'lastActivityAt'>[], currentId: string): string | null {
  const due = games.filter((g) => g.id !== currentId && g.status === 'active' && g.myTurn);
  due.sort((a, b) => Date.parse(String(a.lastActivityAt)) - Date.parse(String(b.lastActivityAt)) || a.id.localeCompare(b.id));
  return due[0]?.id ?? null;
}
