<script lang="ts">
  import { onMount } from 'svelte';
  import { api } from '$lib/api';

  let supported = $state(false);
  let enabled = $state(false);
  let busy = $state(false);
  let error = $state('');
  let publicKey = $state<string | null>(null);

  function keyToBytes(base64url: string): Uint8Array<ArrayBuffer> {
    const pad = '='.repeat((4 - (base64url.length % 4)) % 4);
    const raw = atob((base64url + pad).replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(raw, (c) => c.charCodeAt(0)) as Uint8Array<ArrayBuffer>;
  }

  onMount(async () => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return;
    try {
      const config = await api<{ webpush: { publicKey: string } | null }>('GET', '/api/push/config');
      if (!config.webpush) return; // Betreiber hat Web-Push nicht eingerichtet
      publicKey = config.webpush.publicKey;
      const reg = await navigator.serviceWorker.register('/sw.js');
      enabled = Boolean(await reg.pushManager.getSubscription());
      supported = true;
    } catch {
      /* Push nicht verfügbar */
    }
  });

  async function enable() {
    busy = true;
    error = '';
    try {
      if ((await Notification.requestPermission()) !== 'granted') throw new Error('Benachrichtigungen wurden nicht erlaubt.');
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(publicKey!) });
      const json = sub.toJSON();
      await api('POST', '/api/push/subscriptions', { channel: 'webpush', endpoint: sub.endpoint, keys: json.keys });
      enabled = true;
    } catch (e) {
      error = e instanceof Error ? e.message : 'Aktivieren fehlgeschlagen';
    } finally {
      busy = false;
    }
  }

  async function disable() {
    busy = true;
    error = '';
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await api('DELETE', '/api/push/subscriptions', { channel: 'webpush', endpoint: sub.endpoint });
        await sub.unsubscribe();
      }
      enabled = false;
    } catch (e) {
      error = e instanceof Error ? e.message : 'Deaktivieren fehlgeschlagen';
    } finally {
      busy = false;
    }
  }
</script>

{#if supported}
  {#if enabled}
    <button class="secondary" disabled={busy} onclick={disable}>Benachrichtigungen ausschalten</button>
  {:else}
    <button class="secondary" disabled={busy} onclick={enable}>Benachrichtigungen aktivieren</button>
  {/if}
  {#if error}<p class="error">{error}</p>{/if}
{/if}
