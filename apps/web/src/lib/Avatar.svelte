<script lang="ts">
  import { avatarOf, parseAvatar, type AvatarSpec } from '@openquiz/core';
  import { AVATAR_PLACEHOLDER, avatarSvg } from './avatarArt';

  /**
   * Avatar eines Spielers. Ohne `id` zählt nur ein gültiger `avatar` (z. B. aufgelöst vom Server),
   * sonst (Einladung offen, Konto gelöscht) erscheint ein Platzhalter.
   * Neben einem Namen ist er Schmuck und bleibt für Screenreader stumm; ohne Namen `label` setzen.
   */
  let {
    id = null,
    avatar = null,
    spec = null,
    size = 40,
    label = '',
  }: { id?: string | null; avatar?: string | null; spec?: AvatarSpec | null; size?: number; label?: string } = $props();

  const resolved = $derived(spec ?? (id ? avatarOf(id, avatar) : parseAvatar(avatar)));
  const svg = $derived(resolved ? avatarSvg(resolved) : AVATAR_PLACEHOLDER);
</script>

<span
  class="avatar"
  style:width="{size}px"
  style:height="{size}px"
  role={label ? 'img' : undefined}
  aria-label={label || undefined}
  aria-hidden={label ? undefined : 'true'}>
  <!-- Markup kommt nur aus dem festen Katalog (avatarArt.ts), nie aus Nutzereingaben. -->
  {@html svg}
</span>

<style>
  .avatar { display: inline-block; flex: none; border-radius: 50%; overflow: hidden; line-height: 0; vertical-align: middle; }
  .avatar :global(svg) { width: 100%; height: 100%; display: block; }
</style>
