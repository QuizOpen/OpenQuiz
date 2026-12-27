<script lang="ts">
  import { page } from '$app/state';
  let { children } = $props();
</script>

<!-- Öffnet die App eine zweite Einladung, während schon eine angezeigt wird, muss die Seite neu laden. -->
{#key page.params.code}
  {@render children()}
{/key}
