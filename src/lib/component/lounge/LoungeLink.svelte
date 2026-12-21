<script lang="ts">
	import type { Snippet } from 'svelte';
	import { safeLink } from '$lib/utils/loungeText';

	let {
		href = '',
		title,
		children
	}: { href?: string; title?: string; children?: Snippet } = $props();

	const link = $derived(safeLink(href));
</script>

{#if link}
	<a href={link} {title} target="_blank" rel="noopener noreferrer nofollow"
		>{@render children?.()}</a
	>
{:else}{@render children?.()}{/if}
