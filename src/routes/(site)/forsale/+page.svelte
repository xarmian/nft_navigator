<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import { afterNavigate, replaceState } from '$app/navigation';
	import { page } from '$app/stores';
	import type { PageData } from './$types';
	import { BUDGET_STOPS, countWithin, parseBudget } from '$lib/market/price';
	import {
		NO_FILTERS,
		SALE_SORTS,
		filterPieces,
		isFiltered,
		readFilters,
		saleCollections,
		saleUrl,
		type SaleFilters
	} from '$lib/market/saleFilters';
	import PieceCard from '$lib/component/piece/PieceCard.svelte';
	import BudgetScale from '$lib/component/market/BudgetScale.svelte';
	import LoadFailed from '$lib/component/market/LoadFailed.svelte';
	import Price from '$lib/component/market/Price.svelte';

	const BATCH = 48;

	let { data }: { data: PageData } = $props();

	let filters = $state<SaleFilters>(readFilters($page.url.searchParams));
	let shown = $state($page.state.shown ?? BATCH);
	let budgetText = $state(untrack(() => typedBudget(filters.max)));
	let urlTimer: ReturnType<typeof setTimeout> | undefined;
	let grid = $state<HTMLElement>();

	const pieces = $derived(data.pieces ?? []);
	const collections = $derived(saleCollections(pieces));
	const matching = $derived(filterPieces(pieces, filters));
	const visible = $derived(matching.slice(0, shown));
	// What each budget would show with the other filters as they are.
	const anyPrice = $derived(filterPieces(pieces, { ...filters, max: null }));
	const counts = $derived([
		...countWithin(anyPrice.filter((p) => p.unit === undefined).map((p) => p.price ?? 0)),
		anyPrice.length
	]);
	const cheapest = $derived(
		anyPrice
			.filter((p) => p.unit === undefined)
			.reduce<number | null>((low, p) => Math.min(low ?? Infinity, p.price ?? Infinity), null)
	);
	const budgetError = $derived(budgetText.trim() !== '' && parseBudget(budgetText) === null);
	/** On a phone the filters under the budget are folded away, so the pieces start higher. */
	let unfolded = $state(false);
	// One that is on stays in view, and so does the one in use, which can be turned off while typing.
	const fold = (on: boolean) => (on || unfolded ? '' : 'max-sm:[&:not(:focus-within)]:hidden');
	const number = (value: number) => value.toLocaleString('en-US');

	function typedBudget(max: number | null): string {
		return max === null || (BUDGET_STOPS as readonly number[]).includes(max) ? '' : String(max);
	}

	// Filtering happens here, so the address changes without loading the page again.
	function saveUrl() {
		clearTimeout(urlTimer);
		replaceState(saleUrl(filters), { shown });
	}

	function change(next: Partial<SaleFilters>, wait = 0) {
		filters = { ...filters, ...next };
		shown = BATCH;
		clearTimeout(urlTimer);
		// Browsers limit how often a page may change its address, so typing waits for a pause.
		if (wait) urlTimer = setTimeout(saveUrl, wait);
		else saveUrl();
	}

	function pickBudget(max: number | null) {
		budgetText = '';
		change({ max });
	}

	function typeBudget() {
		const max = parseBudget(budgetText);
		if (max !== null || budgetText.trim() === '') change({ max }, 400);
	}

	function clear() {
		budgetText = '';
		change({ ...NO_FILTERS, sort: filters.sort });
	}

	function showMore() {
		const next = shown;
		shown += BATCH;
		saveUrl();
		// The button moves down or goes away, so put keyboard users on the first new piece.
		requestAnimationFrame(() =>
			grid?.querySelectorAll<HTMLElement>('li > a')[next]?.focus({ preventScroll: true })
		);
	}

	// A link to this page with other filters keeps this component, so read the address again.
	afterNavigate(({ to, type }) => {
		if (type === 'enter' || !to) return;
		clearTimeout(urlTimer);
		// After Back, `to` holds the address from before the filters changed. The browser has the real one.
		filters = readFilters(new URLSearchParams(location.search));
		budgetText = typedBudget(filters.max);
		shown = $page.state.shown ?? BATCH;
	});

	onDestroy(() => clearTimeout(urlTimer));
</script>

<div class="frame pt-5 sm:pt-7">
	<h1
		class="text-[1.875rem] font-normal leading-tight tracking-tight sm:text-4xl lg:text-[2.75rem]"
	>
		For sale
	</h1>
</div>

{#if !data.pieces}
	<div class="frame py-8"><LoadFailed what="The list of pieces for sale" /></div>
{:else if !pieces.length}
	<div class="frame py-8">
		<p>Nothing is for sale right now.</p>
		<a href="/collection" class="action">See the collections</a>
	</div>
{:else}
	<section class="mt-4 bg-water py-6 max-sm:pb-3 max-sm:pt-1 lg:mt-5 lg:py-7" aria-label="Filters">
		<div class="frame">
			<div class="flex items-center justify-between gap-4 sm:mb-2.5">
				<h2 class="font-medium">
					<span class="sm:hidden">Budget in VOI</span>
					<span class="max-sm:hidden">Most you want to spend, in VOI</span>
				</h2>
				<button
					type="button"
					class="action sm:hidden"
					aria-expanded={unfolded}
					aria-controls="more-filters"
					onclick={() => (unfolded = !unfolded)}
				>
					Filter and order
					<svg
						width="16"
						height="16"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
						aria-hidden="true"
						class={unfolded ? 'rotate-180' : ''}><path d="m5 9 7 7 7-7" /></svg
					>
				</button>
			</div>
			<BudgetScale
				compact
				{counts}
				max={filters.max}
				href={(max) => saleUrl({ ...filters, max })}
				onselect={pickBudget}
			/>
			<div
				id="more-filters"
				class="grid grid-cols-2 gap-4 max-sm:gap-y-0 max-sm:[&>*]:mt-3 sm:mt-4 lg:grid-cols-4 lg:gap-x-6"
			>
				<label class="block min-w-0 {fold(budgetText.trim() !== '')}">
					<span class="mb-1.5 block text-sm">Another amount</span>
					<span class="relative block">
						<input
							bind:value={budgetText}
							oninput={typeBudget}
							inputmode="decimal"
							autocomplete="off"
							aria-invalid={budgetError}
							aria-describedby={budgetError ? 'budget-error' : undefined}
							class="field pr-14 tabular-nums"
						/>
						<span
							class="pointer-events-none absolute inset-y-0 right-3 flex items-center text-ink-2"
						>
							VOI
						</span>
					</span>
					{#if budgetError}
						<span id="budget-error" class="mt-1 block text-sm text-bad">
							Enter an amount above zero, like 750.
						</span>
					{/if}
				</label>
				<label class="block min-w-0 {fold(filters.query.trim() !== '')}">
					<span class="mb-1.5 block text-sm">Name or trait</span>
					<input
						type="search"
						value={filters.query}
						oninput={(event) => change({ query: event.currentTarget.value }, 400)}
						autocomplete="off"
						class="field"
					/>
				</label>
				<label class="block min-w-0 {fold(filters.collection !== null)}">
					<span class="mb-1.5 block text-sm">Collection</span>
					<select
						value={filters.collection === null ? '' : String(filters.collection)}
						onchange={(event) => change({ collection: Number(event.currentTarget.value) || null })}
						class="field truncate pr-1"
					>
						<option value="">All collections</option>
						{#if filters.collection !== null && !collections.some((c) => c.contractId === filters.collection)}
							<option value={String(filters.collection)}>Collection {filters.collection} (0)</option
							>
						{/if}
						{#each collections as entry (entry.contractId)}
							<option value={String(entry.contractId)}>{entry.name} ({entry.count})</option>
						{/each}
					</select>
				</label>
				<label class="block min-w-0 {fold(filters.sort !== 'newest')}">
					<span class="mb-1.5 block text-sm">Order</span>
					<select
						value={filters.sort}
						onchange={(event) => change({ sort: event.currentTarget.value as SaleFilters['sort'] })}
						class="field truncate pr-1"
					>
						{#each Object.entries(SALE_SORTS) as [value, label] (value)}
							<option {value}>{label}</option>
						{/each}
					</select>
				</label>
			</div>
		</div>
	</section>

	<section class="frame pb-12 pt-4 max-sm:pt-1 lg:pb-16" aria-label="Pieces">
		<div class="flex min-h-[44px] flex-wrap items-center gap-x-5">
			<p role="status" class="tabular-nums">
				{#if isFiltered(filters)}
					{number(matching.length)} of {number(pieces.length)} pieces
				{:else}
					{number(pieces.length)} pieces from {number(collections.length)} collections
				{/if}
			</p>
			{#if isFiltered(filters)}
				<button type="button" class="action" onclick={clear}>Clear filters</button>
			{/if}
		</div>

		{#if matching.length}
			<ul
				bind:this={grid}
				class="mt-3 grid grid-cols-2 gap-x-4 max-sm:mt-1 gap-y-7 sm:grid-cols-3 md:grid-cols-4 lg:gap-x-6 lg:gap-y-9 xl:grid-cols-6"
			>
				{#each visible as piece, index (piece.contractId + '_' + piece.tokenId)}
					<li class="min-w-0"><PieceCard {piece} eager={index < 6} /></li>
				{/each}
			</ul>
			{#if visible.length < matching.length}
				<div class="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3">
					<button type="button" class="button max-sm:w-full" onclick={showMore}>
						Show {Math.min(BATCH, matching.length - visible.length)} more
					</button>
					<p class="text-ink-2">{number(visible.length)} of {number(matching.length)} shown</p>
				</div>
			{/if}
		{:else}
			<div class="mt-3 max-w-xl border border-dashed border-ink-2 px-5 py-6">
				<p class="text-lg">No piece for sale matches these filters.</p>
				<p class="mt-1 text-ink-2">
					{#if filters.max !== null && cheapest !== null}
						Without the budget there {anyPrice.length === 1 ? 'is' : 'are'}
						{number(anyPrice.length)}, from <Price atomic={cheapest} />.
						<button type="button" class="action" onclick={() => pickBudget(null)}
							>Show {anyPrice.length === 1 ? 'it' : 'them'}</button
						>
					{:else}
						Try a shorter word, or another collection.
					{/if}
				</p>
			</div>
		{/if}
	</section>
{/if}
