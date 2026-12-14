<script lang="ts">
  /** Das Flammen-Symbol der Serie, in der Textfarbe. */
  let { size = 16 }: { size?: number } = $props();
</script>

<svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
  <path d="M12 2c1 3.5 6 6 6 11a6 6 0 0 1 -12 0c0 -2 1 -3.6 2.2 -4.7c.1 1.8 1 2.9 2.1 3.2c-.8 -3.2 .2 -6.8 1.7 -9.5z" />
</svg>
