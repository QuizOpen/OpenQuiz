<script lang="ts">
  import { avatarOf, flameStage, parseAvatar, type AvatarSpec } from '@openquiz/core';
  import { AVATAR_PLACEHOLDER, avatarSvg, frameSvg } from './avatarArt';
  import Flame from './Flame.svelte';
  import { t } from './i18n.svelte';

  /**
   * Avatar eines Spielers. Ohne `id` zählt nur ein gültiger `avatar` (z. B. aufgelöst vom Server),
   * sonst (Einladung offen, Konto gelöscht) erscheint ein Platzhalter.
   * Neben einem Namen ist er Schmuck und bleibt für Screenreader stumm; ohne Namen `label` setzen.
   * `flame` sind die Serientage; ab der ersten Stufe brennt links unten eine Flamme.
   */
  let {
    id = null,
    avatar = null,
    spec = null,
    size = 40,
    label = '',
    flame = 0,
  }: { id?: string | null; avatar?: string | null; spec?: AvatarSpec | null; size?: number; label?: string; flame?: number } = $props();

  const resolved = $derived(spec ?? (id ? avatarOf(id, avatar) : parseAvatar(avatar)));
  const svg = $derived(resolved ? avatarSvg(resolved) : AVATAR_PLACEHOLDER);
  const frame = $derived(resolved?.frame ?? 'none');
  const stage = $derived(flameStage(flame));
  /** Große Avatare zeigen die Tageszahl, kleine nur die Flamme. */
  const counted = $derived(size >= 56);
  const badge = $derived(Math.round(counted ? Math.min(34, Math.max(20, size * 0.32)) : Math.max(11, size * 0.44)));
</script>

<span
  class="avatar"
  class:framed={frame !== 'none'}
  style:width="{size}px"
  style:height="{size}px"
  style:--frame-gap="{Math.round(size * 0.16)}px">
  <span class="art" role={label ? 'img' : undefined} aria-label={label || undefined} aria-hidden={label ? undefined : 'true'}>
    <!-- Markup kommt nur aus dem festen Katalog (avatarArt.ts), nie aus Nutzereingaben. -->
    {@html svg}
  </span>
  {#if frame !== 'none'}
    <span class="frame" aria-hidden="true">{@html frameSvg(frame)}</span>
  {/if}
  {#if stage}
    <span
      class="flame stage{stage}"
      class:small={size < 30}
      class:counted
      style:--badge="{badge}px"
      role="img"
      aria-label={t('avatar.flame', { n: flame })}
      title={t('avatar.flame', { n: flame })}>
      <Flame size={Math.round(badge * (counted ? 0.62 : 0.68))} />{#if counted}{flame}{/if}
    </span>
  {/if}
</span>

<style>
  .avatar { position: relative; display: inline-block; flex: none; border-radius: 50%; line-height: 0; vertical-align: middle; }
  /* Der Rahmen ragt über den Avatar hinaus; der Abstand hält Nachbarn frei. */
  .avatar.framed { margin: var(--frame-gap); }
  .art { display: block; width: 100%; height: 100%; border-radius: 50%; overflow: hidden; }
  .art :global(svg) { width: 100%; height: 100%; display: block; }
  .frame { position: absolute; inset: -20%; pointer-events: none; }
  .frame :global(svg) { width: 100%; height: 100%; display: block; }
  .flame { position: absolute; z-index: 1; left: -3px; bottom: -3px; display: flex; align-items: center; justify-content: center; gap: 1px; box-sizing: content-box; min-width: var(--badge); height: var(--badge); border: 2px solid var(--card); border-radius: 99px; font-size: calc(var(--badge) * 0.6); font-weight: 800; line-height: 1; font-variant-numeric: tabular-nums; white-space: nowrap; }
  /* Mit Tageszahl wird daraus eine Pille; die Zahl braucht Luft zum Rand. */
  .flame.counted { padding: 0 calc(var(--badge) * 0.35) 0 calc(var(--badge) * 0.25); gap: 2px; }
  .flame.small { left: -2px; bottom: -2px; border-width: 1px; }
  .stage1 { background: #f59e0b; color: #451a03; }
  .stage2 { background: #c2261f; color: #fff; }
  .stage3 { background: #7c3aed; color: #fff; }
  .stage4 { background: #172554; color: #fbbf24; }
</style>
