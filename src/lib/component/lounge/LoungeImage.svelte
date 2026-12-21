<script lang="ts">
	import { safeImage } from '$lib/utils/loungeText';

	let { href = '', title, text = '' }: { href?: string; title?: string; text?: string } = $props();

	const src = $derived(safeImage(href));
</script>

{#if src}<img {src} {title} alt={text} referrerpolicy="no-referrer" />{:else}{text}{/if}
