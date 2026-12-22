<script lang="ts">
	import type { CollectionEntry } from '$lib/market/collections';
	import Price from '$lib/component/market/Price.svelte';
	import Art from '$lib/component/piece/Art.svelte';

	let { entry }: { entry: CollectionEntry } = $props();
</script>

<a href="/collection/{entry.contractId}" class="group flex h-full min-w-0 flex-col text-ink">
	<span class="relative block aspect-square w-full">
		<span class="absolute inset-0"><Art image={entry.image} width={480} /></span>
	</span>
	<span class="block pt-2.5 text-[0.9375rem] leading-5">
		<span class="block truncate font-medium italic group-hover:underline" title={entry.name}
			>{entry.name}</span
		>
		{#if entry.pieces > 1}
			<span class="block truncate text-ink-2">
				{entry.pieces} pieces, {entry.holders}
				{entry.holders === 1 ? 'holder' : 'holders'}
			</span>
		{/if}
		{#if entry.from !== null}
			<span class="mt-1 block truncate font-semibold tabular-nums text-magenta">
				{entry.pieces > 1 ? 'From ' : ''}<Price atomic={entry.from} />
			</span>
		{/if}
	</span>
</a>
