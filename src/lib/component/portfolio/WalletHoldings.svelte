<script lang="ts">
	import { pieceKey } from '$lib/market/piece';
	import {
		HOLDING_SORTS,
		filterHoldings,
		groupHoldings,
		type HeldPiece,
		type HoldingSort
	} from '$lib/market/wallets';
	import { PRIMARY } from '$lib/component/token/buttons';
	import PieceCard from '$lib/component/piece/PieceCard.svelte';
	import PieceChoice from './PieceChoice.svelte';

	type Props = {
		pieces: HeldPiece[];
		partial: boolean;
		own: boolean;
		choosing: boolean;
		chosen: string[];
		onsend: (pieces: HeldPiece[]) => void;
		oncancel: () => void;
	};

	let {
		pieces,
		partial,
		own,
		choosing = $bindable(),
		chosen = $bindable(),
		onsend,
		oncancel
	}: Props = $props();

	const BATCH = 48;
	const GROUPS = 8;
	/** One full row. A collection with fewer than half a row shares a grid with others like it. */
	const ROW = 6;
	const OWN_ROW = 4;

	let query = $state('');
	let sort = $state<HoldingSort>('collection');
	let shown = $state(BATCH);
	let groupsShown = $state(GROUPS);
	let opened = $state.raw<number[]>([]);

	const matching = $derived(filterHoldings(pieces, query, sort));
	const groups = $derived(sort === 'collection' ? groupHoldings(matching) : []);
	const large = $derived(groups.filter((group) => group.pieces.length >= OWN_ROW));
	const rest = $derived(
		sort === 'collection'
			? groups.filter((group) => group.pieces.length < OWN_ROW).flatMap((group) => group.pieces)
			: matching
	);
	const collections = $derived(new Set(pieces.map((piece) => piece.contractId)).size);
	const selected = $derived(new Set(chosen));
	const toSend = $derived(pieces.filter((piece) => selected.has(pieceKey(piece))));
	const number = (value: number) => value.toLocaleString('en-US');
	const count = (value: number, word: string) =>
		`${number(value)} ${word}${value === 1 ? '' : 's'}`;

	function toggle(piece: HeldPiece) {
		const key = pieceKey(piece);
		chosen = selected.has(key) ? chosen.filter((entry) => entry !== key) : [...chosen, key];
	}

	function chooseAll() {
		chosen = [...new Set([...chosen, ...matching.map(pieceKey)])];
	}

	function startOver() {
		shown = BATCH;
		groupsShown = GROUPS;
	}
</script>

{#snippet grid(list: HeldPiece[], grouped: boolean)}
	<ul class="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-6 lg:gap-x-6">
		{#each list as piece (pieceKey(piece))}
			<li class="min-w-0">
				{#if choosing}
					<PieceChoice
						{piece}
						checked={selected.has(pieceKey(piece))}
						ontoggle={() => toggle(piece)}
					/>
				{:else}
					<PieceCard {piece} within={grouped} />
				{/if}
			</li>
		{/each}
	</ul>
{/snippet}

{#if !pieces.length}
	<p class="text-lg">{own ? 'Your wallet holds no pieces yet.' : 'This wallet holds no pieces.'}</p>
	<a href="/forsale" class="action">See what is for sale</a>
{:else}
	<div class="flex flex-wrap items-end gap-x-6 gap-y-3">
		<p role="status" class="min-h-[44px] flex-1 basis-60 content-center tabular-nums">
			{#if query.trim()}
				{number(matching.length)} of {count(pieces.length, 'piece')}
			{:else}
				{count(pieces.length, 'piece')} from {count(collections, 'collection')}
			{/if}
			{#if partial}<span class="block text-sm text-ink-2"
					>This wallet holds more. These are the first {number(pieces.length)}.</span
				>{/if}
		</p>
		{#if own && !choosing}
			<button type="button" class="action" onclick={() => (choosing = true)}
				>Select pieces to send</button
			>
		{/if}
		{#if pieces.length > ROW}
			<div class="grid w-full grid-cols-2 gap-4 sm:w-auto sm:grid-cols-[14rem_12rem]">
				<label class="block min-w-0">
					<span class="mb-1.5 block text-sm">Name, collection or trait</span>
					<input
						type="search"
						bind:value={query}
						oninput={startOver}
						autocomplete="off"
						class="field"
					/>
				</label>
				<label class="block min-w-0">
					<span class="mb-1.5 block text-sm">Order</span>
					<select bind:value={sort} onchange={startOver} class="field truncate pr-1">
						{#each Object.entries(HOLDING_SORTS) as [value, label] (value)}
							<option {value}>{label}</option>
						{/each}
					</select>
				</label>
			</div>
		{/if}
	</div>

	{#if !matching.length}
		<div class="mt-6 max-w-xl border border-dashed border-ink-2 px-5 py-6">
			<p class="text-lg">No piece here matches "{query.trim()}".</p>
			<button type="button" class="action" onclick={() => (query = '')}>Show all pieces</button>
		</div>
	{/if}

	{#each large.slice(0, groupsShown) as group (group.contractId)}
		{@const open = opened.includes(group.contractId)}
		<section class="mt-7 border-t border-ink pt-3" aria-labelledby="group-{group.contractId}">
			<div class="mb-4 flex min-h-[44px] flex-wrap items-center justify-between gap-x-6">
				<h2 id="group-{group.contractId}" class="min-w-0 text-xl tracking-tight">
					<a
						href="/collection/{group.contractId}"
						class="break-words italic hover:text-magenta hover:underline">{group.name}</a
					>
					<span class="ml-2 text-base tabular-nums tracking-normal text-ink-2"
						>{number(group.pieces.length)}</span
					>
				</h2>
				{#if group.pieces.length > ROW}
					<button
						type="button"
						class="action"
						aria-expanded={open}
						onclick={() =>
							(opened = open
								? opened.filter((id) => id !== group.contractId)
								: [...opened, group.contractId])}
						>{open ? 'Show fewer' : `Show all ${number(group.pieces.length)}`}<span class="sr-only">
							from {group.name}</span
						></button
					>
				{/if}
			</div>
			{@render grid(open ? group.pieces : group.pieces.slice(0, ROW), true)}
		</section>
	{/each}

	{#if large.length > groupsShown}
		<button type="button" class="button mt-9 max-sm:w-full" onclick={() => (groupsShown += GROUPS)}>
			Show {Math.min(GROUPS, large.length - groupsShown)} more collections
		</button>
	{:else if rest.length}
		<section class={large.length ? 'mt-9 border-t border-ink pt-3' : 'mt-7'} aria-label="Pieces">
			{#if large.length}
				<h2 class="mb-4 flex min-h-[44px] items-center text-xl tracking-tight">
					From other collections
					<span class="ml-2 text-base tabular-nums tracking-normal text-ink-2"
						>{number(rest.length)}</span
					>
				</h2>
			{/if}
			{@render grid(rest.slice(0, shown), false)}
			{#if rest.length > shown}
				<button type="button" class="button mt-9 max-sm:w-full" onclick={() => (shown += BATCH)}>
					Show {Math.min(BATCH, rest.length - shown)} more
				</button>
			{/if}
		</section>
	{/if}
{/if}

{#if choosing}
	<div
		class="fixed inset-x-0 bottom-[var(--bottom-bar)] z-20 border-t border-ink bg-ground"
		role="region"
		aria-label="Selected pieces"
	>
		<div class="frame flex flex-wrap items-center gap-x-5 py-2.5">
			<p role="status" class="font-medium tabular-nums max-sm:w-full">
				{chosen.length ? `${number(toSend.length)} selected` : 'Select the pieces to send'}
			</p>
			<button type="button" class="action" onclick={chooseAll}
				>{query.trim() ? 'Select all found' : 'Select all'}</button
			>
			{#if chosen.length}
				<button type="button" class="action" onclick={() => (chosen = [])}>Clear</button>
			{/if}
			<button type="button" class="action" onclick={oncancel}>Cancel</button>
			<button
				type="button"
				class="{PRIMARY} ml-auto min-w-[7rem]"
				disabled={!toSend.length}
				onclick={() => onsend(toSend)}
				>Send{toSend.length ? ` ${number(toSend.length)}` : ''}</button
			>
		</div>
	</div>
	<!-- Room under the last row for the bar above. -->
	<div class="h-28"></div>
{/if}
