import type { AvatarSpec, Unlock } from '@openquiz/core';
import { EXTRA_NAMES, FRAME_NAMES } from './avatarArt';
import { i18n, t } from './i18n.svelte';

/** Name eines freigeschalteten Teils, z. B. „Schal“ oder „Rahmen „Punkte““. */
export const unlockName = (u: Unlock): string =>
  'extra' in u ? EXTRA_NAMES[u.extra][i18n.lang] : t('unlock.frame', { name: FRAME_NAMES[u.frame][i18n.lang] });

/** Der eigene Avatar mit diesem Teil, zur Vorschau. */
export const withUnlock = (spec: AvatarSpec, u: Unlock): AvatarSpec => ('extra' in u ? { ...spec, extra: u.extra } : { ...spec, frame: u.frame });
