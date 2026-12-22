<script lang="ts">
	import type { Snippet } from 'svelte';
	import { navigating, page } from '$app/stores';
	import type { LayoutData } from './$types';
	import { isCollectionTabChange } from '$lib/utils/collectionTabs';
	import { openSubpage, type View } from '$lib/market/collections';
	import CollectionHeader from '$lib/component/collection/CollectionHeader.svelte';
	import CollectionNav from '$lib/component/collection/CollectionNav.svelte';
	import LoadFailed from '$lib/component/market/LoadFailed.svelte';

	let { data, children }: { data: LayoutData; children: Snippet } = $props();

	const viewOf = (subpage: string | undefined): View => {
		const opened = openSubpage(data.contractId, subpage);
		return 'view' in opened ? opened.view : 'pieces';
	};
	// The chosen part is marked at once, and the old one fades until the new one is here.
	const changing = $derived(
		!!$navigating && isCollectionTabChange($navigating.from, $navigating.to)
	);
	const view = $derived(viewOf(changing ? $navigating?.to?.params?.subpage : $page.params.subpage));
</script>

{#key data.contractId}
	<CollectionHeader
		contractId={data.contractId}
		name={data.name}
		lowest={data.lowest}
		collection={data.collection}
	/>
	{#if !data.collection}
		<div class="frame pb-6"><LoadFailed what="The description of this collection" /></div>
	{/if}
	<CollectionNav
		contractId={data.contractId}
		{view}
		counts={{
			pieces: data.collection?.pieces ?? null,
			forsale: data.forSale,
			holders: data.collection?.holders ?? null
		}}
	/>
	<div
		class="min-h-[60vh] transition-opacity delay-150 {changing ? 'opacity-50' : ''}"
		aria-busy={changing}
	>
		{@render children()}
	</div>
{/key}
