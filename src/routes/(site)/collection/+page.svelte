<script lang="ts">
	import { onDestroy } from 'svelte';
	import { beforeNavigate, goto } from '$app/navigation';
	import { page } from '$app/stores';
	import type { PageData } from './$types';
	import {
		findCollections,
		INDEX_SORTS,
		indexUrl,
		readIndex,
		SIZES,
		type IndexSort,
		type IndexState,
		type SizeGroup
	} from '$lib/market/collections';
	import { typedText } from '$lib/market/typedText.svelte';
	import CollectionCard from '$lib/component/collection/CollectionCard.svelte';
	import CollectionTable from '$lib/component/collection/CollectionTable.svelte';
	import SizeScale from '$lib/component/collection/SizeScale.svelte';
	import LoadFailed from '$lib/component/market/LoadFailed.svelte';

	/** How much of each group the page shows before one is chosen. */
	const FIRST: Record<SizeGroup, number> = { sets: 20, small: 12, single: 12, other: 0 };

	let { data }: { data: PageData } = $props();

	const index = $derived(readIndex($page.url.searchParams));
	const entries = $derived(data.entries ?? []);
	const found = $derived(findCollections(entries, index));
	const groups = $derived(
		(Object.keys(SIZES) as SizeGroup[]).map((id) => {
			const all = found.filter((entry) => entry.group === id);
			const whole = index.size === id || !!index.query.trim();
			return { id, all, shown: whole ? all : all.slice(0, FIRST[id]) };
		})
	);
	const counts = $derived(
		Object.fromEntries(groups.map(({ id, all }) => [id, all.length])) as Record<SizeGroup, number>
	);
	const matching = $derived(index.size ? counts[index.size] : found.length);
	const filtered = $derived(!!index.query.trim() || index.forSale);
	const other = $derived(entries.filter((entry) => entry.group === 'other').length);
	const number = (value: number) => value.toLocaleString('en-US');

	const typed = typedText(() => index.query);
	let timer: ReturnType<typeof setTimeout> | undefined;
	let waiting: Partial<IndexState> = {};
	onDestroy(() => clearTimeout(timer));
	// Somebody who follows a link or goes back has left the change that was still waiting.
	beforeNavigate(({ type }) => {
		if (type === 'goto') return;
		clearTimeout(timer);
		waiting = {};
	});

	// Typing waits for a pause. Another change in the meantime takes the typed text along.
	function change(next: Partial<IndexState>, wait = 0) {
		waiting = { ...waiting, ...next };
		if (next.query !== undefined) typed.value = next.query;
		clearTimeout(timer);
		timer = setTimeout(() => {
			const wanted = { ...index, ...waiting };
			typed.send(wanted.query);
			waiting = {};
			void goto(indexUrl(wanted), { replaceState: true, keepFocus: true, noScroll: true });
		}, wait);
	}
</script>

<div class="frame pt-5 sm:pt-7">
	<h1
		class="text-[1.875rem] font-normal leading-tight tracking-tight sm:text-4xl lg:text-[2.75rem]"
	>
		Collections
	</h1>
	{#if data.entries}
		<p class="mt-1 max-w-2xl text-ink-2">
			{number(entries.length - other)} collections of art on Voi, and {number(other)} that hold names
			or badges.
		</p>
	{/if}
</div>

{#if !data.entries}
	<div class="frame py-8"><LoadFailed what="The list of collections" /></div>
{:else}
	<section class="mt-4 bg-water py-6 lg:mt-5 lg:py-7" aria-label="Filters">
		<div class="frame">
			<SizeScale {counts} size={index.size} href={(size) => indexUrl({ ...index, size })} />
			<div class="mt-4 grid grid-cols-2 items-end gap-4 lg:grid-cols-4 lg:gap-x-6">
				<label class="block min-w-0 max-lg:col-span-2 lg:col-span-2">
					<span class="mb-1.5 block text-sm">Name</span>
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
						value={index.sort}
						onchange={(event) => change({ sort: event.currentTarget.value as IndexSort })}
						class="field truncate pr-1"
					>
						{#each Object.entries(INDEX_SORTS) as [value, label] (value)}
							<option {value}>{label}</option>
						{/each}
					</select>
				</label>
				<label class="flex h-11 min-w-0 cursor-pointer items-center gap-3">
					<input
						type="checkbox"
						checked={index.forSale}
						onchange={(event) => change({ forSale: event.currentTarget.checked })}
						class="h-5 w-5 shrink-0 rounded-none border-ink-2 bg-ground text-magenta focus:ring-0 focus:ring-offset-0"
					/>
					For sale only
				</label>
			</div>
		</div>
	</section>

	<div class="frame pb-12 pt-4 lg:pb-16">
		<div class="flex min-h-[44px] flex-wrap items-center gap-x-5">
			<p role="status" class="tabular-nums">
				{number(matching)}
				{matching === 1 ? 'collection' : 'collections'}{filtered ? ' found' : ''}
			</p>
			{#if filtered}
				<button type="button" class="action" onclick={() => change({ query: '', forSale: false })}>
					Clear filters
				</button>
			{/if}
		</div>

		{#if !matching}
			<div class="mt-3 max-w-xl border border-dashed border-ink-2 px-5 py-6">
				<p class="text-lg">No collection matches.</p>
				{#if index.size && found.length}
					<p class="mt-1 text-ink-2">
						There {found.length === 1 ? 'is one' : `are ${number(found.length)}`} in another size.
						<a href={indexUrl({ ...index, size: null })} class="action">Look in all sizes</a>
					</p>
				{:else}
					<p class="mt-1 text-ink-2">Try a shorter word.</p>
				{/if}
			</div>
		{/if}

		{#each groups as { id, all, shown } (id)}
			{#if all.length && (!index.size || index.size === id)}
				<section
					aria-labelledby="group-{id}"
					class="mt-3 lg:mt-5 [&+section]:mt-12 lg:[&+section]:mt-16"
				>
					<h2 id="group-{id}" class="heading mb-4">{SIZES[id]}</h2>
					{#if id === 'other'}
						<p class="-mt-2 mb-4 max-w-2xl text-ink-2">
							{number(all.length)}
							{all.length === 1 ? 'collection holds' : 'collections hold'} enVoi names, achievement badges
							or locked balances instead of art.
						</p>
					{/if}
					{#if shown.length}
						{#if id === 'sets' || id === 'other'}
							<CollectionTable
								rows={shown}
								sort={index.sort}
								sortHref={(sort) => indexUrl({ ...index, sort })}
								label={SIZES[id]}
							/>
						{:else}
							<ul
								class="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 md:grid-cols-4 lg:gap-x-6 lg:gap-y-9 xl:grid-cols-6"
							>
								{#each shown as entry (entry.contractId)}
									<li class="min-w-0"><CollectionCard {entry} /></li>
								{/each}
							</ul>
						{/if}
					{/if}
					{#if shown.length < all.length}
						<a href={indexUrl({ ...index, size: id })} class="action {shown.length ? 'mt-5' : ''}">
							{#if id === 'other'}
								Show them
							{:else if id === 'single'}
								All {number(all.length)} single works
							{:else}
								All {number(all.length)} with {SIZES[id]}
							{/if}
						</a>
					{/if}
				</section>
			{/if}
		{/each}
	</div>
{/if}
