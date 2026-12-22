<script lang="ts">
	import { onDestroy } from 'svelte';
	import { beforeNavigate, goto } from '$app/navigation';
	import { page } from '$app/stores';
	import { viewPath } from '$lib/market/collections';
	import type { Piece } from '$lib/market/piece';
	import { filterPieces, NO_FILTERS, SALE_SORTS, type SaleSort } from '$lib/market/saleFilters';
	import { typedText } from '$lib/market/typedText.svelte';
	import LoadFailed from '$lib/component/market/LoadFailed.svelte';
	import Pager from './Pager.svelte';
	import PieceGrid from './PieceGrid.svelte';

	let { contractId, listed }: { contractId: number; listed: Piece[] | null } = $props();

	const PAGE = 48;
	/** Here the price comes first. On the page with everything for sale the newest does. */
	const FIRST_SORT: SaleSort = 'price-low';
	type Choice = { query: string; sort: SaleSort; page: number };

	const params = $derived($page.url.searchParams);
	const choice = $derived<Choice>({
		query: params.get('q') ?? '',
		sort: Object.hasOwn(SALE_SORTS, params.get('sort') ?? '')
			? (params.get('sort') as SaleSort)
			: FIRST_SORT,
		page: Math.max(1, Math.floor(Number(params.get('page'))) || 1)
	});
	const matching = $derived(
		filterPieces(listed ?? [], { ...NO_FILTERS, query: choice.query, sort: choice.sort })
	);
	const pages = $derived(Math.max(1, Math.ceil(matching.length / PAGE)));
	const current = $derived(Math.min(choice.page, pages));
	const number = (value: number) => value.toLocaleString('en-US');

	function url(next: Choice): string {
		const search = new URLSearchParams();
		if (next.query.trim()) search.set('q', next.query.trim());
		if (next.sort !== FIRST_SORT) search.set('sort', next.sort);
		if (next.page > 1) search.set('page', String(next.page));
		const text = search.toString();
		return viewPath(contractId, 'forsale') + (text ? `?${text}` : '');
	}

	const typed = typedText(() => choice.query);
	let timer: ReturnType<typeof setTimeout> | undefined;
	let waiting: Partial<Choice> = {};
	onDestroy(() => clearTimeout(timer));
	// Somebody who follows a link or goes back has left the change that was still waiting.
	beforeNavigate(({ type }) => {
		if (type === 'goto') return;
		clearTimeout(timer);
		waiting = {};
	});

	function change(next: Partial<Choice>, wait = 0) {
		waiting = { ...waiting, ...next };
		if (next.query !== undefined) typed.value = next.query;
		clearTimeout(timer);
		timer = setTimeout(() => {
			const wanted = { ...choice, ...waiting, page: 1 };
			typed.send(wanted.query);
			waiting = {};
			void goto(url(wanted), { replaceState: true, keepFocus: true, noScroll: true });
		}, wait);
	}
</script>

{#if listed && listed.length > 6}
	<section class="bg-water py-6 lg:py-7" aria-label="Filters">
		<div class="frame grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-x-6">
			<label class="block min-w-0 lg:col-span-2">
				<span class="mb-1.5 block text-sm">Name or trait</span>
				<input
					type="search"
					value={typed.value}
					oninput={(event) => change({ query: event.currentTarget.value }, 250)}
					autocomplete="off"
					class="field"
				/>
			</label>
			<label class="block min-w-0">
				<span class="mb-1.5 block text-sm">Order</span>
				<select
					value={choice.sort}
					onchange={(event) => change({ sort: event.currentTarget.value as SaleSort })}
					class="field truncate pr-1"
				>
					{#each Object.entries(SALE_SORTS) as [value, label] (value)}
						<option {value}>{label}</option>
					{/each}
				</select>
			</label>
		</div>
	</section>
{/if}

<section id="pieces" class="frame scroll-mt-20 pb-12 pt-4 lg:pb-16" aria-label="Pieces for sale">
	{#if !listed}
		<div class="py-3"><LoadFailed what="The list of pieces for sale" /></div>
	{:else if !listed.length}
		<div class="mt-3 max-w-xl border border-dashed border-ink-2 px-5 py-6">
			<p class="text-lg">Nothing in this collection is for sale right now.</p>
			<a href="/forsale" class="action">See what is for sale elsewhere</a>
		</div>
	{:else}
		<div class="flex min-h-[44px] flex-wrap items-center gap-x-5">
			<p role="status" class="tabular-nums">
				{choice.query.trim()
					? `${number(matching.length)} of ${number(listed.length)} for sale`
					: `${number(listed.length)} for sale`}
			</p>
			{#if choice.query.trim()}
				<button type="button" class="action" onclick={() => change({ query: '' })}>
					Clear filter
				</button>
			{/if}
		</div>
		{#if matching.length}
			<PieceGrid
				pieces={matching.slice((current - 1) * PAGE, current * PAGE)}
				few={listed.length <= 12}
			/>
			<Pager
				page={current}
				{pages}
				href={(to) => url({ ...choice, page: to }) + '#pieces'}
				label="Pages of pieces for sale"
			/>
		{:else}
			<p class="mt-3 max-w-xl border border-dashed border-ink-2 px-5 py-6 text-lg">
				No piece for sale matches this.
			</p>
		{/if}
	{/if}
</section>
