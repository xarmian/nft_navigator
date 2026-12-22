<script lang="ts">
	import type { Snippet } from 'svelte';
	import { safeLink } from '$lib/utils/loungeText';

	let { href = '', children }: { href?: string; children?: Snippet } = $props();

	const link = $derived(safeLink(href));
</script>

{#if link}
	<a
		href={link}
		target="_blank"
		rel="noopener noreferrer nofollow"
		class="text-magenta underline decoration-1 underline-offset-4 hover:decoration-2"
		>{@render children?.()}</a
	>
{:else}{@render children?.()}{/if}
