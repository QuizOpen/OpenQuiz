<script lang="ts">
  import { page } from '$app/state';
  let { children } = $props();
</script>

<!-- Öffnet die App einen neueren Anmeldelink, während der alte angezeigt wird, muss die Seite neu laden. -->
{#key page.url.search}
  {@render children()}
{/key}
