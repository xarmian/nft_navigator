<script lang="ts">
	import type { Snippet } from 'svelte';

	let { children }: { children?: Snippet } = $props();
</script>

<!-- Not a heading of the page. -->
<p class="text-lg font-semibold">{@render children?.()}</p>
