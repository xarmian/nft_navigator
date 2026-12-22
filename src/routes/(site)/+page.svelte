<script lang="ts">
	import { withEachKeys } from '$lib/utils/eachKeys';
	import type { PageData } from './$types';
	import { piecePath } from '$lib/market/piece';
	import { NO_FILTERS, saleUrl } from '$lib/market/saleFilters';
	import { when } from '$lib/market/when';
	import Art from '$lib/component/piece/Art.svelte';
	import PieceCard from '$lib/component/piece/PieceCard.svelte';
	import BudgetScale from '$lib/component/market/BudgetScale.svelte';
	import LoadFailed from '$lib/component/market/LoadFailed.svelte';
	import Price from '$lib/component/market/Price.svelte';

	let { data }: { data: PageData } = $props();

	const market = $derived(data.market);
	const number = (value: number) => value.toLocaleString('en-US');
	const budgetUrl = (max: number | null) => saleUrl({ ...NO_FILTERS, max });
</script>

<section class="frame pb-10 pt-5 sm:pt-7 lg:pb-14">
	<div class="mb-5 flex flex-wrap items-end justify-between gap-x-8 lg:mb-6">
		<div>
			<h1
				class="text-[1.875rem] font-normal leading-tight tracking-tight sm:text-4xl lg:text-[2.75rem]"
			>
				Art for sale on Voi
			</h1>
			<p class="mt-1 max-w-2xl text-ink-2">
				{#if market}
					{number(market.total)} NFTs from {number(market.collections)}
					{#if data.collectionCount}of the network's {number(data.collectionCount)}{/if}
					collections. A different selection every day.
				{:else}
					NFTs from the collections of the Voi network.
				{/if}
			</p>
		</div>
		{#if market?.total}
			<a href="/forsale" class="action max-sm:hidden">All {number(market.total)} for sale</a>
		{/if}
	</div>

	{#if !market}
		<LoadFailed what="The art for sale" />
	{:else if !market.wall.length}
		<p>
			Nothing is for sale right now. <a href="/collection" class="action">See the collections</a>
		</p>
	{:else}
		<ul class="grid grid-cols-2 gap-x-4 gap-y-7 md:grid-cols-4 lg:gap-x-6 xl:grid-cols-6">
			{#each market.wall as piece, index (piece.contractId + '_' + piece.tokenId)}
				<li class="min-w-0 {index === 0 ? 'col-span-2 row-span-2' : ''}">
					<PieceCard
						{piece}
						lead={index === 0}
						ratio={index === 0 ? market.leadRatio : null}
						width={index === 0 ? 1000 : 480}
						eager={index < 9}
					/>
				</li>
			{/each}
		</ul>
		<a href="/forsale" class="button mt-8 w-full sm:hidden">All {number(market.total)} for sale</a>
	{/if}
</section>

{#if market?.total}
	<section class="bg-water py-9 lg:py-11" aria-labelledby="budget">
		<div
			class="frame grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,3fr)] lg:items-start lg:gap-10"
		>
			<h2 id="budget" class="heading">What do you want to spend?</h2>
			<BudgetScale counts={market.budget} max={null} href={budgetUrl} plain />
		</div>
	</section>
{/if}

<section class="frame py-10 lg:py-14" aria-labelledby="sales">
	<h2 id="sales" class="heading mb-4">Latest sales</h2>
	{#if !data.sales}
		<LoadFailed what="The latest sales" />
	{:else if !data.sales.length}
		<p class="text-ink-2">No sales yet.</p>
	{:else}
		<ul class="grid border-t border-ink lg:grid-cols-2 lg:gap-x-12">
			{#each withEachKeys(data.sales, (sale) => `${sale.piece.contractId}_${sale.piece.tokenId}_${sale.soldAt}`) as { item: sale, key } (key)}
				<li class="min-w-0 border-b border-rule">
					<a href={piecePath(sale.piece)} class="group flex items-center gap-4 py-3">
						<span class="h-16 w-16 shrink-0">
							<Art
								image={sale.piece.image}
								metadataURI={sale.piece.metadataURI}
								width={160}
								small
							/>
						</span>
						<span class="min-w-0 flex-1">
							<span class="flex gap-x-1.5 max-sm:flex-wrap">
								<span class="truncate font-medium group-hover:underline">{sale.piece.name}</span>
								{#if sale.others}
									<span class="shrink-0 text-ink-2">and {sale.others} more</span>
								{/if}
							</span>
							<span class="block truncate italic text-ink-2">{sale.piece.collection}</span>
						</span>
						<span class="shrink-0 text-right">
							<span class="block font-medium tabular-nums">
								{#if sale.unit !== null}<Price
										atomic={sale.price}
										unit={sale.unit}
									/>{/if}{sale.others ? ' each' : ''}
							</span>
							<time
								datetime={new Date(sale.soldAt * 1000).toISOString()}
								class="block text-sm text-ink-2">{when(sale.soldAt, data.now)}</time
							>
						</span>
					</a>
				</li>
			{/each}
		</ul>
	{/if}
</section>

<section class="bg-water py-10 lg:py-14" aria-labelledby="fresh">
	<div class="frame">
		<h2 id="fresh" class="heading mb-5">Newest pieces</h2>
		{#if !data.fresh}
			<LoadFailed what="The newest pieces" />
		{:else if !data.fresh.length}
			<p class="text-ink-2">Nothing new has been minted lately.</p>
		{:else}
			<ul class="grid grid-cols-2 gap-x-4 gap-y-7 md:grid-cols-3 lg:gap-x-6 xl:grid-cols-6">
				{#each data.fresh as piece (piece.contractId + '_' + piece.tokenId)}
					<li class="min-w-0">
						<PieceCard
							{piece}
							note={piece.mintedAt
								? `Minted ${when(piece.mintedAt, data.now).replace('Just', 'just')}`
								: ''}
						/>
					</li>
				{/each}
			</ul>
		{/if}
	</div>
</section>

<section class="frame py-10 lg:py-14" aria-labelledby="held">
	<h2 id="held" class="heading mb-4">Collections with the most holders</h2>
	{#if !data.top}
		<LoadFailed what="The collections" />
	{:else}
		<table class="w-full table-fixed max-sm:table-auto border-t border-ink text-left">
			<thead class="text-sm text-ink-2 max-sm:sr-only">
				<tr class="border-b border-rule">
					<th scope="col" class="py-2 font-normal">Collection</th>
					<th scope="col" class="w-24 py-2 text-right font-normal lg:w-36">Holders</th>
					<th scope="col" class="w-24 py-2 text-right font-normal max-sm:hidden lg:w-36">Pieces</th>
					<th scope="col" class="w-24 py-2 text-right font-normal max-sm:hidden lg:w-36"
						>For sale</th
					>
					<th scope="col" class="w-36 py-2 text-right max-sm:hidden font-normal lg:w-52"
						>Lowest price</th
					>
				</tr>
			</thead>
			<tbody class="tabular-nums">
				{#each data.top as row (row.contractId)}
					<tr class="relative border-b border-rule">
						<th scope="row" class="py-2.5 font-normal max-sm:w-full max-sm:max-w-0">
							<a
								href="/collection/{row.contractId}"
								class="flex min-w-0 items-center gap-4 after:absolute after:inset-0 hover:underline"
							>
								<span class="h-12 w-12 shrink-0"><Art image={row.image} width={112} small /></span>
								<span class="min-w-0">
									<span class="block truncate font-medium italic">{row.name}</span>
									<span class="block truncate text-sm text-ink-2 sm:hidden">
										{number(row.pieces)} pieces{#if row.from !== null}, from <Price
												atomic={row.from}
												raised
											/>{/if}
									</span>
								</span>
							</a>
						</th>
						<td class="py-2.5 pl-3 text-right">
							{number(row.holders)}
							<span class="block text-sm text-ink-2 sm:hidden">holders</span>
						</td>
						<td class="py-2.5 text-right max-sm:hidden">{number(row.pieces)}</td>
						<td class="py-2.5 text-right max-sm:hidden">
							{row.forSale === null ? '' : number(row.forSale)}
						</td>
						<td class="py-2.5 pl-3 text-right max-sm:hidden">
							{#if row.from !== null}
								<!-- Above the link that covers the row, so pointing at a rounded price shows all of it. -->
								<a href="/collection/{row.contractId}" tabindex="-1" class="relative z-10"
									><Price atomic={row.from} /></a
								>
							{/if}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
		<a href="/collection" class="action mt-4">
			All {data.collectionCount ? number(data.collectionCount) + ' ' : ''}collections
		</a>
	{/if}
</section>
