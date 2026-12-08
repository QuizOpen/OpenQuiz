<script lang="ts">
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import {
    AVATAR_ANIMALS,
    AVATAR_COLOR_COUNT,
    AVATAR_EXTRAS,
    avatarOf,
    defaultAvatar,
    formatAvatar,
    type AvatarSpec,
  } from '@openquiz/core';
  import { api } from '#lib/api.ts';
  import Avatar from '#lib/Avatar.svelte';
  import { ANIMAL_NAMES, AVATAR_BACKGROUNDS, EXTRA_NAMES } from '#lib/avatarArt.ts';
  import { i18n, t } from '#lib/i18n.svelte.ts';
  import { session } from '#lib/session.svelte.ts';

  let spec = $state<AvatarSpec | null>(null);
  let busy = $state(false);
  let error = $state('');

  onMount(async () => {
    try {
      const account = await session.ensure();
      spec = avatarOf(account.id, account.avatar);
    } catch (e) {
      error = e instanceof Error ? e.message : t('common.error');
    }
  });

  const name = (n: { de: string; en: string }) => n[i18n.lang];

  function random() {
    const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]!;
    spec = { animal: pick(AVATAR_ANIMALS), color: Math.floor(Math.random() * AVATAR_COLOR_COUNT), extra: pick(AVATAR_EXTRAS) };
  }

  /** Entspricht die Wahl dem abgeleiteten Avatar, wird nichts gespeichert (`null`), damit er der Standard bleibt. */
  async function save() {
    if (!spec || !session.account) return;
    const chosen = formatAvatar(spec);
    const avatar = chosen === formatAvatar(defaultAvatar(session.account.id)) ? null : chosen;
    busy = true;
    error = '';
    try {
      const res = await api('PATCH', '/me', { body: { avatar } });
      session.account = res.account;
      await goto('/');
    } catch (e) {
      error = e instanceof Error ? e.message : t('menu.saveFailed');
    } finally {
      busy = false;
    }
  }

  const unchanged = $derived(!!spec && !!session.account && formatAvatar(spec) === formatAvatar(avatarOf(session.account.id, session.account.avatar)));
</script>

{#if !spec}
  {#if error}<p class="error">{error}</p>{:else}<p class="muted">{t('common.loading')}</p>{/if}
{:else}
  <div class="card stack">
    <div class="head">
      <Avatar spec={spec} size={112} label={name(ANIMAL_NAMES[spec.animal])} />
      <h1>{t('avatar.title')}</h1>
    </div>

    <fieldset>
      <legend>{t('avatar.animal')}</legend>
      <div class="grid animals">
        {#each AVATAR_ANIMALS as animal (animal)}
          <button
            class="tile"
            class:on={spec.animal === animal}
            aria-pressed={spec.animal === animal}
            title={name(ANIMAL_NAMES[animal])}
            onclick={() => (spec = { ...spec!, animal })}>
            <Avatar spec={{ ...spec, animal }} size={52} label={name(ANIMAL_NAMES[animal])} />
          </button>
        {/each}
      </div>
    </fieldset>

    <fieldset>
      <legend>{t('avatar.color')}</legend>
      <div class="row wrap swatches">
        {#each AVATAR_BACKGROUNDS.slice(0, AVATAR_COLOR_COUNT) as bg, color (color)}
          <button
            class="swatch"
            class:on={spec.color === color}
            aria-pressed={spec.color === color}
            aria-label={t('avatar.colorN', { n: color + 1 })}
            style:background={bg}
            onclick={() => (spec = { ...spec!, color })}></button>
        {/each}
      </div>
    </fieldset>

    <fieldset>
      <legend>{t('avatar.extra')}</legend>
      <div class="grid extras">
        {#each AVATAR_EXTRAS as extra (extra)}
          <button class="tile" class:on={spec.extra === extra} aria-pressed={spec.extra === extra} onclick={() => (spec = { ...spec!, extra })}>
            <Avatar spec={{ ...spec, extra }} size={52} />
            <span class="small">{name(EXTRA_NAMES[extra])}</span>
          </button>
        {/each}
      </div>
    </fieldset>

    {#if error}<p class="error">{error}</p>{/if}
    <div class="row wrap">
      <button disabled={busy || unchanged} onclick={save}>{t('common.save')}</button>
      <button class="secondary" onclick={random}>{t('avatar.random')}</button>
      {#if session.account}<button class="secondary" onclick={() => (spec = defaultAvatar(session.account!.id))}>{t('avatar.reset')}</button>{/if}
      <a class="button secondary" href="/">{t('common.cancel')}</a>
    </div>
    <p class="muted small">{t('avatar.resetHint')}</p>
  </div>
{/if}

<style>
  .head { display: flex; flex-direction: column; align-items: center; gap: 0.5rem; }
  fieldset { border: 0; margin: 0; padding: 0; }
  legend { font-weight: 600; margin-bottom: 0.5rem; padding: 0; }
  .grid { display: grid; gap: 0.4rem; }
  .animals { grid-template-columns: repeat(auto-fill, minmax(3.75rem, 1fr)); }
  .extras { grid-template-columns: repeat(auto-fill, minmax(4.75rem, 1fr)); }
  .tile { display: grid; justify-items: center; gap: 0.2rem; padding: 0.3rem; background: transparent; color: var(--text); border: 2px solid transparent; border-radius: 12px; font-weight: 500; }
  .tile:hover { background: var(--bg); }
  .tile.on { border-color: var(--primary); background: var(--bg); }
  .swatches { gap: 0.4rem; }
  .swatch { width: 2.25rem; height: 2.25rem; padding: 0; border-radius: 50%; border: 2px solid var(--border); }
  .swatch.on { border-color: var(--text); box-shadow: 0 0 0 2px var(--card), 0 0 0 4px var(--primary); }
  .small { font-size: 0.8rem; margin: 0; }
</style>
