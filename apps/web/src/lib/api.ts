/** Dünner Client für die OpenQuiz-API. Funktioniert im Browser (Cookie) und in der App (Bearer-Token). */

import type { Hono } from 'hono';
import { QUESTION_TYPES_PARAM, SUPPORTED_QUESTION_TYPES } from '@openquiz/core';
import type { AppType } from '@openquiz/api';
import { i18n, t } from './i18n.svelte';

export const APP_MODE = import.meta.env.VITE_TARGET === 'app';

const SERVER_KEY = 'oq_server';
const TOKEN_KEY = 'oq_token';

const storage = (): Storage | null => (typeof localStorage === 'undefined' ? null : localStorage);

/** Standardserver der App, wenn beim Bauen kein VITE_API_BASE angegeben ist. */
export const DEFAULT_APP_SERVER = 'https://www.openquiz.de';

/** Basis-URL des Servers. Im Browser leer (gleicher Ursprung); in der App einstellbar. */
export function serverUrl(): string {
  const stored = storage()?.getItem(SERVER_KEY);
  // `||`: Ein geleertes Feld heißt Standardserver.
  const configured = stored || (import.meta.env.VITE_API_BASE ?? (APP_MODE ? DEFAULT_APP_SERVER : ''));
  return String(configured).replace(/\/$/, '');
}

/** Bild einer Bildfrage; der Server liefert es unter neutralem Namen aus. */
export function imageUrl(file: string): string {
  return `${serverUrl()}/images/${file}`;
}

/** Link, über den ein anderer Spieler einer Einladung folgt. */
export function inviteUrl(code: string): string {
  return `${serverUrl() || location.origin}/join/${code}`;
}

/** Clublink. Liegt nicht unter `/join/`: Ältere Fassungen der App fangen den Pfad ab und könnten ihn nicht öffnen. */
export function clubInviteUrl(code: string): string {
  return `${serverUrl() || location.origin}/club/join/${code}`;
}

export function setServerUrl(url: string): void {
  const address = url.trim().replace(/\/$/, '');
  // Ohne Schema wäre die Adresse ein Pfad auf dem Gerät.
  storage()?.setItem(SERVER_KEY, address && !/^https?:\/\//i.test(address) ? `https://${address}` : address);
  storage()?.removeItem(TOKEN_KEY);
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** Aktuelles Token der App (für den nativen Hintergrund-Abruf). */
export function currentToken(): string | null {
  return APP_MODE ? (storage()?.getItem(TOKEN_KEY) ?? null) : null;
}

export function storeToken(token: string | null | undefined): void {
  if (APP_MODE && token) storage()?.setItem(TOKEN_KEY, token);
}

export function clearToken(): void {
  storage()?.removeItem(TOKEN_KEY);
}

// --- Typisierte Routen -----------------------------------------------------
// Routen und Antworttypen stammen direkt aus den Handlern in apps/api/src/app.ts (AppType).
// Ändert der Server eine Antwort, meldet svelte-check jede Stelle hier, die nicht mehr passt.

type Schema = AppType extends Hono<any, infer S, any> ? S : never;
export type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
type MethodKey<M extends Method> = `$${Lowercase<M>}`;

/** Alle Routen (ohne Präfix /api), die die Methode M anbieten, z. B. '/games/:id'. */
export type Route<M extends Method> = {
  [K in keyof Schema & string]: MethodKey<M> extends keyof Schema[K] ? (K extends `/api${infer R}` ? R : never) : never;
}[keyof Schema & string];

type Endpoint<M extends Method, R extends string> = `/api${R}` extends keyof Schema
  ? MethodKey<M> extends keyof Schema[`/api${R}`]
    ? Schema[`/api${R}`][MethodKey<M>]
    : never
  : never;

/** Antwort einer Route bei Erfolg, so wie sie als JSON ankommt. */
export type ApiOutput<M extends Method, R extends Route<M>> = Endpoint<M, R> extends { output: infer O } ? O : never;

type ParamNames<R extends string> = R extends `${string}:${infer P}/${infer Rest}`
  ? P | ParamNames<`/${Rest}`>
  : R extends `${string}:${infer P}`
    ? P
    : never;

interface BaseOptions {
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined>;
}
type Options<R extends string> = [ParamNames<R>] extends [never]
  ? BaseOptions
  : BaseOptions & { params: Record<ParamNames<R>, string | number> };
type OptionsArg<R extends string> = [ParamNames<R>] extends [never] ? [options?: Options<R>] : [options: Options<R>];

function buildPath(
  route: string,
  options?: { params?: Record<string, string | number>; query?: BaseOptions['query'] },
): string {
  const path = route.replace(/:([A-Za-z]+)/g, (_, name: string) => {
    const value = options?.params?.[name];
    if (value === undefined) throw new Error(`Parameter ${name} fehlt für ${route}`);
    return encodeURIComponent(String(value));
  });
  const query = new URLSearchParams();
  for (const [k, v] of Object.entries(options?.query ?? {})) if (v !== undefined && v !== '') query.set(k, String(v));
  const qs = query.toString();
  return qs ? `${path}?${qs}` : path;
}

/**
 * Ruft eine Route der API auf, z. B. `api('GET', '/games/:id', { params: { id } })`.
 * Route und Antworttyp sind gegen die Handler des Servers geprüft.
 */
export async function api<M extends Method, R extends Route<M>>(
  method: M,
  route: R,
  ...[options]: OptionsArg<R>
): Promise<ApiOutput<M, R>> {
  const opts = options as (BaseOptions & { params?: Record<string, string | number> }) | undefined;
  const body = opts?.body;
  const headers: Record<string, string> = { 'accept-language': i18n.lang };
  if (body !== undefined) headers['content-type'] = 'application/json';
  const token = APP_MODE ? storage()?.getItem(TOKEN_KEY) : null;
  if (token) headers.authorization = `Bearer ${token}`;

  // Jede Anfrage sagt, welche Fragetypen diese Oberfläche kann; danach richten sich Angebote und Fragen.
  const query = { ...opts?.query, [QUESTION_TYPES_PARAM]: SUPPORTED_QUESTION_TYPES.join(',') };

  let res: Response;
  try {
    res = await fetch(`${serverUrl()}/api${buildPath(route, { ...opts, query })}`, {
      method,
      headers,
      credentials: APP_MODE ? 'omit' : 'include',
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'network', t('api.network'));
  }
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    // Etwa die HTML-Fehlerseite eines Proxys.
    throw new ApiError(res.status, 'error', t('api.unknown'));
  }
  if (!res.ok) {
    const e = data?.error;
    throw new ApiError(res.status, e?.code ?? 'error', e?.message ?? t('api.unknown'));
  }
  return data as ApiOutput<M, R>;
}

// --- Häufig gebrauchte Antworttypen -------------------------------------------

type Me = ApiOutput<'GET', '/me'>;
export type Account = Me['account'];
export type Role = Me['role'];
export type Action = Me['permissions'][number];
export type RoleProgress = NonNullable<Me['progress']>;
export type GameDetail = ApiOutput<'GET', '/games/:id'>;
export type GameSummary = ApiOutput<'GET', '/games'>['games'][number];
export type Question = ApiOutput<'GET', '/games/:id/question'>;
export type AnswerOutcome = ApiOutput<'POST', '/games/:id/answer'>;
export type Category = ApiOutput<'GET', '/categories'>['categories'][number];
export type Leaderboard = ApiOutput<'GET', '/leaderboards/:kind'>;
export type PlayerStats = ApiOutput<'GET', '/me/stats'>;
export type QuestionContent = ApiOutput<'GET', '/admin/questions'>['questions'][number]['content'];
/** Angaben zu einem Bild, so weit sie schon gezeigt werden dürfen. */
export type ImageCreditView = Pick<NonNullable<QuestionContent['image']>['credit'], 'author' | 'license'> &
  Partial<NonNullable<QuestionContent['image']>['credit']>;
/** Was das Formular abschickt; das Bild selbst lässt sich nicht ändern, nur sein Alternativtext. */
export type QuestionDraft = Pick<QuestionContent, 'text' | 'answers' | 'correctIndex' | 'source'> & {
  imageAlt?: string;
  estimate?: QuestionContent['estimate'];
  values?: string[];
};
