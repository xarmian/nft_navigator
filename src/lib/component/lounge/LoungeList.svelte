<script lang="ts">
	import type { CollectionRow } from '$lib/market/piece';
	import type { Feed } from '$lib/market/lounge';

	type Props = {
		feed: Feed;
		/** Null while loading. */
		collections: CollectionRow[] | null;
		failed: boolean;
		/** The collections the connected wallet holds a piece of. Null without a wallet. */
		held: Set<number> | null;
		onretry: () => void;
	};

	let { feed, collections, failed, held, onretry }: Props = $props();

	const FEW = 12;
	let query = $state('');
	let whole = $state(false);
	let wholeOwn = $state(false);

	const words = $derived(query.toLowerCase().split(/\s+/).filter(Boolean));
	const own = $derived(collections?.filter((row) => held?.has(row.contractId)) ?? []);
	const others = $derived(
		(collections ?? []).filter((row) =>
			words.length
				? words.every((word) => row.name.toLowerCase().includes(word))
				: !held?.has(row.contractId)
		)
	);
	const shown = $derived(whole ? others : others.slice(0, FEW));
	const current = $derived(feed?.kind === 'collection' ? feed.contractId : null);
	const row =
		'flex min-h-[44px] items-center border-l-4 border-transparent px-3 py-1.5 hover:text-magenta aria-[current]:border-magenta aria-[current]:font-semibold aria-[current]:text-magenta lg:min-h-[38px]';
</script>

{#snippet place(entry: CollectionRow)}
	<li>
		<a
			href="/lounge/{entry.contractId}"
			aria-current={entry.contractId === current ? 'page' : undefined}
			class="{row} italic"><span class="line-clamp-2">{entry.name}</span></a
		>
	</li>
{/snippet}

<nav aria-label="Lounges">
	<ul class="border-t border-ink pt-1">
		<li>
			<a href="/lounge/all" aria-current={feed?.kind === 'all' ? 'page' : undefined} class={row}
				>All public posts</a
			>
		</li>
		<li>
			<a href="/lounge/myfeed" aria-current={feed?.kind === 'mine' ? 'page' : undefined} class={row}
				>Your collections</a
			>
		</li>
	</ul>
	{#if own.length}
		<h2 class="mt-5 border-b border-rule pb-1 text-sm text-ink-2">You hold a piece of</h2>
		<ul>
			{#each wholeOwn ? own : own.slice(0, FEW) as entry (entry.contractId)}{@render place(
					entry
				)}{/each}
		</ul>
	{/if}
	{#if own.length > FEW}
		<button type="button" class="action" onclick={() => (wholeOwn = !wholeOwn)}
			>{wholeOwn ? 'Show fewer' : `Show all ${own.length}`}</button
		>
	{/if}
	<label class="mt-5 block">
		<span class="mb-1.5 block text-sm">Find a collection</span>
		<input type="search" bind:value={query} autocomplete="off" class="field" />
	</label>
	{#if failed}
		<p role="alert" class="mt-3">The collections did not load.</p>
		<button type="button" class="action" onclick={onretry}>Try again</button>
	{:else if !collections}
		<p role="status" class="mt-3 text-ink-2">Loading the collections</p>
	{:else if !others.length}
		<p class="mt-3 text-ink-2">No collection has that name.</p>
	{:else}
		<ul class="mt-2">
			{#each shown as entry (entry.contractId)}{@render place(entry)}{/each}
		</ul>
		{#if others.length > FEW}
			<button type="button" class="action mt-1" onclick={() => (whole = !whole)}
				>{whole ? 'Show fewer' : `Show all ${others.length}`}</button
			>
		{/if}
	{/if}
</nav>
