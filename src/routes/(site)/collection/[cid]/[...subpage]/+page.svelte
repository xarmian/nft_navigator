<script lang="ts">
	import type { PageData } from './$types';
	import ActivityView from '$lib/component/collection/ActivityView.svelte';
	import ForSaleView from '$lib/component/collection/ForSaleView.svelte';
	import HoldersView from '$lib/component/collection/HoldersView.svelte';
	import PiecesView from '$lib/component/collection/PiecesView.svelte';

	let { data }: { data: PageData } = $props();

	const collection = $derived(data.collection);
</script>

{#if data.view === 'pieces'}
	<PiecesView
		contractId={data.contractId}
		query={data.query}
		found={data.found}
		prices={data.prices}
		traits={collection?.traits ?? {}}
		pieces={collection?.pieces ?? null}
		burned={collection?.burned ?? 0}
	/>
{:else if data.view === 'forsale'}
	<ForSaleView contractId={data.contractId} listed={data.listed} />
{:else if data.view === 'holders'}
	<HoldersView
		contractId={data.contractId}
		holders={data.holders}
		pieces={collection?.pieces ?? null}
	/>
{:else if data.view === 'activity'}
	<ActivityView
		contractId={data.contractId}
		now={data.now}
		salesOnly={data.salesOnly}
		page={data.page}
		figures={data.figures}
		months={data.months}
		salesFailed={data.salesFailed}
		log={data.log}
	/>
{/if}
