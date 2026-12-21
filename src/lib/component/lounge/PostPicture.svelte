<script lang="ts">
	import { safeImage } from '$lib/market/lounge';

	let { href = '', text = '' }: { href?: string; text?: string } = $props();

	const src = $derived(safeImage(href));
</script>

{#if src}
	<img
		{src}
		alt={text}
		loading="lazy"
		referrerpolicy="no-referrer"
		class="my-2 max-h-96 max-w-full"
	/>
{:else}{text}{/if}
