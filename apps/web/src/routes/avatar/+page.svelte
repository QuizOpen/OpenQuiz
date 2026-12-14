<script lang="ts">
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import {
    AVATAR_ANIMALS,
    AVATAR_COLOR_COUNT,
    AVATAR_EXTRAS,
    AVATAR_FRAMES,
    avatarOf,
    defaultAvatar,
    flameDays,
    formatAvatar,
    requiredLevel,
    type AvatarSpec,
  } from '@openquiz/core';
  import { api } from '#lib/api.ts';
  import Avatar from '#lib/Avatar.svelte';
  import { ANIMAL_NAMES, AVATAR_BACKGROUNDS, EXTRA_NAMES, FRAME_NAMES } from '#lib/avatarArt.ts';
  import { i18n, t } from '#lib/i18n.svelte.ts';
  import { session } from '#lib/session.svelte.ts';

  /** Tier und Farbe ändern nichts daran, ab welchem Level ein Teil wählbar ist. */
  const ANY: AvatarSpec = { animal: AVATAR_ANIMALS[0], color: 0, extra: 'none', frame: 'none' };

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
  const level = $derived(session.account?.level.level ?? 1);
  const flame = $derived(flameDays(session.account?.streakDays ?? 0));

  /** Ab welchem Level ein Teil wählbar ist. */
  const neededFor = (part: Partial<Pick<AvatarSpec, 'extra' | 'frame'>>) => requiredLevel({ ...spec!, extra: 'none', frame: 'none', ...part });

  /** Freie Teile zuerst, die gesperrten nach Level. Gespeichert bleibt die Position in `AVATAR_EXTRAS`. */
  const extras = [...AVATAR_EXTRAS].sort((a, b) => requiredLevel({ ...ANY, extra: a }) - requiredLevel({ ...ANY, extra: b }));

  function random() {
    const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]!;
    spec = {
      animal: pick(AVATAR_ANIMALS),
      color: Math.floor(Math.random() * AVATAR_COLOR_COUNT),
      extra: pick(AVATAR_EXTRAS.filter((extra) => neededFor({ extra }) <= level)),
      frame: pick(AVATAR_FRAMES.filter((frame) => neededFor({ frame }) <= level)),
    };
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
      <Avatar spec={spec} {flame} size={112} label={name(ANIMAL_NAMES[spec.animal])} />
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
            <Avatar spec={{ ...spec, animal, frame: 'none' }} size={52} label={name(ANIMAL_NAMES[animal])} />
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
        {#each extras as extra (extra)}
          {@render part({ ...spec, extra, frame: 'none' }, name(EXTRA_NAMES[extra]), neededFor({ extra }), spec.extra === extra, () => (spec = { ...spec!, extra }))}
        {/each}
      </div>
    </fieldset>

    <fieldset>
      <legend>{t('avatar.frame')}</legend>
      <div class="grid extras">
        {#each AVATAR_FRAMES as frame (frame)}
          {@render part({ ...spec, frame }, name(FRAME_NAMES[frame]), neededFor({ frame }), spec.frame === frame, () => (spec = { ...spec!, frame }))}
        {/each}
      </div>
    </fieldset>

    {#if error}<p class="error">{error}</p>{/if}
    <div class="row wrap">
      <button disabled={busy || unchanged} onclick={save}>{t('common.save')}</button>
      <button class="secondary" onclick={random}>{t('avatar.random')}</button>
      <a class="button secondary" href="/">{t('common.cancel')}</a>
    </div>
  </div>
{/if}

<!-- Gesperrte Teile bleiben sichtbar, mit Schloss und dem nötigen Level. -->
{#snippet part(preview: AvatarSpec, label: string, needed: number, on: boolean, choose: () => void)}
  {@const locked = needed > level}
  <button
    class="tile"
    class:on
    aria-pressed={on}
    disabled={locked}
    aria-label={locked ? t('avatar.lockedFrom', { name: label, level: needed }) : label}
    title={label}
    onclick={choose}>
    <span class="preview">
      <Avatar spec={preview} size={52} />
      {#if locked}
        <span class="lock" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="#fff" stroke="#fff" stroke-width="2.4" stroke-linecap="round">
            <rect x="5" y="11" width="14" height="10" rx="2" />
            <path d="M8 11V7a4 4 0 0 1 8 0v4" fill="none" />
          </svg>
        </span>
      {/if}
    </span>
    <span class="small">{locked ? t('avatar.level', { level: needed }) : label}</span>
  </button>
{/snippet}

<style>
  .preview { position: relative; line-height: 0; margin: 0.35rem 0; }
  .lock { position: absolute; z-index: 2; inset: 0; display: grid; place-items: center; border-radius: 50%; background: rgb(31 32 55 / 0.55); }
  .tile:disabled { opacity: 1; cursor: default; background: transparent; color: var(--muted); }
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
