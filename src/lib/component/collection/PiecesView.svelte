<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import { beforeNavigate, goto } from '$app/navigation';
	import type { Token } from '$lib/data/types';
	import { selectedWallet } from '$lib/wallet';
	import { isBurned } from '$lib/utils/collectionTabs';
	import {
		acceptRankingLoad,
		filterRankingTokens,
		isRankingLoadedFor,
		shouldStartRankingLoad
	} from '$lib/utils/rankingList';
	import { queryKey } from '$lib/utils/tokenSearch';
	import {
		createWalletRequestGuard,
		mineTabView,
		type WalletQueryStatus
	} from '$lib/utils/walletCollections';
	import {
		loadAllTokens,
		loadPieces,
		namesByAddress,
		toPiece,
		type CollectionPiece
	} from '$lib/market/collectionLoad';
	import {
		isPieceFiltered,
		PAGE_SIZE,
		piecesUrl,
		type PieceQuery,
		type PieceShow,
		type TraitCounts
	} from '$lib/market/collections';
	import type { Unit } from '$lib/market/price';
	import { rankTokens } from '$lib/market/rarity';
	import { typedText } from '$lib/market/typedText.svelte';
	import LoadFailed from '$lib/component/market/LoadFailed.svelte';
	import { requestWalletPicker } from '../../../stores/walletPicker';
	import Pager from './Pager.svelte';
	import PieceGrid from './PieceGrid.svelte';

	type Found = { pieces: CollectionPiece[]; total: number };
	type Props = {
		contractId: number;
		query: PieceQuery;
		/** Null when loading failed, or when the browser has to ask for the wallet's pieces. */
		found: Found | null;
		prices: Record<string, { price?: number; unit?: Unit | null }>;
		traits: TraitCounts;
		pieces: number | null;
		burned: number;
	};

	let { contractId, query, found, prices, traits, pieces, burned }: Props = $props();

	const FEW = 12;
	const number = (value: number) => value.toLocaleString('en-US');
	const count = (value: number) => `${number(value)} ${value === 1 ? 'piece' : 'pieces'}`;

	let destroyed = false;
	let timer: ReturnType<typeof setTimeout> | undefined;
	onDestroy(() => {
		destroyed = true;
		clearTimeout(timer);
	});

	// ---- Filters. They live in the address, so going back or sharing a link keeps them. ----

	const traitNames = $derived(Object.keys(traits));
	const chosen = $derived(Object.values(query.traits).filter(Boolean).length);
	const filtered = $derived(isPieceFiltered(query));
	const few = $derived(pieces !== null && pieces <= FEW && !filtered);
	const hasFilters = $derived(filtered || query.rarity || burned > 0 || (pieces ?? FEW + 1) > FEW);
	let traitsOpen = $state(untrack(() => chosen > 0));

	const typed = typedText(() => query.text);

	/** What was asked for and is not on the page yet. The next change builds on it. */
	let asked: PieceQuery | null = null;

	function change(next: Partial<PieceQuery>, wait = 0) {
		const wanted: PieceQuery = { ...(asked ?? query), ...next, page: 1 };
		asked = wanted;
		if (next.text !== undefined) typed.value = next.text;
		clearTimeout(timer);
		timer = setTimeout(async () => {
			const url = piecesUrl(contractId, wanted);
			typed.send(wanted.text);
			await goto(url, { replaceState: true, keepFocus: true, noScroll: true }).catch(() => {});
			if (asked === wanted) asked = null;
		}, wait);
	}

	// Somebody who follows a link or goes back has left the change that was still waiting.
	beforeNavigate(({ type }) => {
		if (type === 'goto') return;
		clearTimeout(timer);
		asked = null;
	});

	const setTrait = (name: string, value: string) =>
		change({ traits: { ...(asked ?? query).traits, [name]: value } });
	const clear = () => change({ text: '', traits: {}, show: 'all' });
	const pageUrl = (page: number) => piecesUrl(contractId, { ...query, page }) + '#pieces';

	const options = (name: string) =>
		Object.entries(traits[name]).sort(([a], [b]) =>
			a.localeCompare(b, 'en', { sensitivity: 'base', numeric: true })
		);

	// ---- The connected wallet's pieces ----

	const owner = $derived($selectedWallet?.address ?? null);
	const wallet = createWalletRequestGuard();
	let mine = $state.raw<Found & { status: WalletQueryStatus }>({
		pieces: [],
		total: 0,
		status: 'idle'
	});

	async function loadMine(address: string, asked: PieceQuery) {
		const ticket = wallet.begin(address);
		// Another wallet's pieces must not stay on the page while these load.
		mine = { pieces: [], total: 0, status: 'loading' };
		try {
			const result = await loadPieces(fetch, contractId, asked, address);
			if (destroyed || !wallet.accepts(ticket, owner)) return;
			mine = {
				pieces: result.pieces.filter((piece) => piece.owner === address),
				total: result.total,
				status: 'loaded'
			};
		} catch (error) {
			if (destroyed || !wallet.accepts(ticket, owner)) return;
			console.error('Request failed:', error);
			mine = { pieces: [], total: 0, status: 'error' };
		}
	}

	const mineKey = $derived(
		query.show === 'mine' ? `${owner}:${query.page}:${queryKey(query.text, query.traits)}` : null
	);
	$effect(() => {
		if (mineKey === null) return;
		untrack(() => {
			if (owner) void loadMine(owner, query);
			else {
				wallet.begin(null);
				mine = { pieces: [], total: 0, status: 'idle' };
			}
		});
	});
	const mineView = $derived(
		mineTabView({ hasWallet: !!owner, status: mine.status, count: mine.pieces.length })
	);

	// ---- Rarity order. It needs every piece, so the browser loads them when it is asked for. ----

	const canRank = $derived(traitNames.length > 0);
	const collectionKey = $derived(String(contractId));
	let ranking = $state.raw<Token[]>([]);
	let rankingFor = $state<string | null>(null);
	let rankingLoading: string | null = null;
	let rankingFailed = $state(false);
	/** How much of the work is done, from 0 to 1. Null when it is quick enough not to say. */
	let progress = $state<number | null>(null);

	async function loadRanking() {
		const start = shouldStartRankingLoad({
			view: 'ranking',
			collectionId: collectionKey,
			loadedFor: rankingFor,
			loadingFor: rankingLoading
		});
		if (!start) return;
		const requestedFor = collectionKey;
		rankingLoading = requestedFor;
		rankingFailed = false;
		progress = null;
		const wanted = () =>
			!destroyed && acceptRankingLoad({ requestedFor, collectionId: collectionKey });
		try {
			const all = await loadAllTokens(fetch, contractId, {
				stop: () => !wanted(),
				onProgress(loaded, total) {
					if (wanted() && total > loaded) progress = loaded / total;
				}
			});
			if (!wanted()) return;
			if (progress !== null) progress = 1;
			const ranked = await rankTokens(all, $state.snapshot(traits));
			if (!wanted()) return;
			ranking = ranked;
			rankingFor = requestedFor;
		} catch (error) {
			console.error('Request failed:', error);
			if (!destroyed) rankingFailed = true;
		} finally {
			rankingLoading = null;
		}
	}

	$effect(() => {
		if (query.rarity && canRank) untrack(() => void loadRanking());
	});

	const ranked = $derived(
		query.rarity && canRank && isRankingLoadedFor(rankingFor, collectionKey)
			? filterRankingTokens(ranking, query.text, query.traits).filter((token) =>
					query.show === 'burned'
						? isBurned(token.isBurned)
						: !isBurned(token.isBurned) && (query.show === 'all' || token.owner === owner)
				)
			: null
	);
	const ranks = $derived(
		ranked && new Map(ranked.flatMap((t) => (t.rank ? [[String(t.tokenId), t.rank] as const] : [])))
	);

	// ---- What the page shows ----

	const list = $derived.by<Found | null>(() => {
		if (ranked) {
			const start = (query.page - 1) * PAGE_SIZE;
			return {
				pieces: ranked
					.slice(start, start + PAGE_SIZE)
					.map((token) => toPiece(token as unknown as Parameters<typeof toPiece>[0], contractId)),
				total: ranked.length
			};
		}
		return query.show === 'mine' ? mine : found;
	});

	let names = $state.raw<Record<string, string>>({});
	$effect(() => {
		// The server names the holders in its own lists.
		if (!ranked || query.show !== 'all') return;
		const missing = (list?.pieces ?? []).flatMap((piece) =>
			piece.owner && !untrack(() => names)[piece.owner] ? [piece.owner] : []
		);
		if (!missing.length) return;
		void namesByAddress(missing).then((more) => {
			if (!destroyed && Object.keys(more).length) names = { ...names, ...more };
		});
	});
	const shown = $derived(
		(list?.pieces ?? []).map((piece) =>
			query.show === 'mine'
				? { ...piece, owner: undefined }
				: { ...piece, ownerName: piece.ownerName ?? names[piece.owner ?? ''] }
		)
	);
	const pages = $derived(Math.ceil((list?.total ?? 0) / PAGE_SIZE));
	const waitingForWallet = $derived(
		query.show === 'mine' && (!owner || (!ranked && mineView !== 'results'))
	);
</script>

{#if hasFilters}
	<section
		class="bg-water pt-6 lg:pt-7 {traitNames.length && !traitsOpen ? 'pb-3' : 'pb-6 lg:pb-7'}"
		aria-label="Filters"
	>
		<div class="frame">
			<div class="grid grid-cols-2 gap-4 lg:grid-cols-4 lg:gap-x-6">
				<label class="block min-w-0 max-lg:col-span-2 lg:col-span-2">
					<span class="mb-1.5 block text-sm">Number, name or trait</span>
					<input
						type="search"
						value={typed.value}
						oninput={(event) => change({ text: event.currentTarget.value }, 400)}
						autocomplete="off"
						class="field"
					/>
				</label>
				<label class="block min-w-0">
					<span class="mb-1.5 block text-sm">Show</span>
					<select
						value={query.show}
						onchange={(event) => change({ show: event.currentTarget.value as PieceShow })}
						class="field truncate pr-1"
					>
						<option value="all">All pieces</option>
						<option value="mine">Held by me</option>
						{#if burned || query.show === 'burned'}
							<option value="burned">Burned ({number(burned)})</option>
						{/if}
					</select>
				</label>
				<label class="block min-w-0">
					<span class="mb-1.5 block text-sm">Order</span>
					<select
						value={query.rarity && canRank ? 'rarity' : 'number'}
						disabled={!canRank}
						onchange={(event) => change({ rarity: event.currentTarget.value === 'rarity' })}
						class="field truncate pr-1 disabled:opacity-100"
					>
						<option value="number">By number</option>
						{#if canRank}<option value="rarity">Rarest first</option>{/if}
					</select>
				</label>
			</div>
			{#if traitNames.length}
				<details bind:open={traitsOpen} class="mt-2">
					<summary class="action cursor-pointer list-none [&::-webkit-details-marker]:hidden">
						{traitsOpen ? 'Hide traits' : 'Choose traits'}{chosen ? ` (${chosen} chosen)` : ''}
					</summary>
					<div class="mt-2 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-6">
						{#each traitNames as name (name)}
							<label class="block min-w-0">
								<span class="mb-1.5 block truncate text-sm" title={name}>{name}</span>
								<select
									value={query.traits[name] ?? ''}
									onchange={(event) => setTrait(name, event.currentTarget.value)}
									class="field truncate pr-1 {query.traits[name]
										? 'border-magenta font-medium text-magenta'
										: ''}"
								>
									<option value="">Any</option>
									{#if query.traits[name] && !Object.hasOwn(traits[name], query.traits[name])}
										<option value={query.traits[name]}>{query.traits[name]}</option>
									{/if}
									{#each options(name) as [value, amount] (value)}
										<option {value}>{value} ({number(amount)})</option>
									{/each}
								</select>
							</label>
						{/each}
					</div>
				</details>
			{/if}
		</div>
	</section>
{/if}

<section id="pieces" class="frame scroll-mt-20 pb-12 pt-4 lg:pb-16" aria-label="Pieces">
	{#if hasFilters}
		<div class="flex min-h-[44px] flex-wrap items-center gap-x-5">
			<p
				role="status"
				class="tabular-nums {waitingForWallet && mineView !== 'loading' ? 'sr-only' : ''}"
			>
				{#if waitingForWallet}
					{mineView === 'loading' ? 'Looking for your pieces' : ''}
				{:else if list}
					{filtered && query.show !== 'burned' && pieces !== null
						? `${number(list.total)} of ${count(pieces)}`
						: count(list.total)}
				{/if}
			</p>
			{#if filtered}
				<button type="button" class="action" onclick={clear}>Clear filters</button>
			{/if}
			{#if query.rarity}
				<p role="status" class="text-ink-2">
					{#if !canRank}
						These pieces have no traits, so there is no rarity order.
					{:else if rankingFailed}
						The rarity order did not load.
						<button type="button" class="action" onclick={loadRanking}>Try again</button>
					{:else if !ranked}
						{progress === 1 ? 'Comparing every piece.' : 'Reading every piece to compare them.'}
						Until then they are in order of number.
					{/if}
				</p>
				{#if canRank && !ranked && !rankingFailed && progress !== null}
					<progress
						value={progress}
						aria-label="Pieces read"
						class="h-[7px] w-48 appearance-none border border-ink bg-ground [&::-moz-progress-bar]:bg-ink [&::-webkit-progress-bar]:bg-ground [&::-webkit-progress-value]:bg-ink"
					></progress>
				{/if}
			{/if}
		</div>
	{/if}

	{#if waitingForWallet}
		<div class="mt-3 max-w-xl">
			{#if !owner}
				<p>Connect a wallet to see which of these pieces it holds.</p>
				<button
					type="button"
					class="button mt-4"
					onclick={(event) => {
						// The picker closes on a click outside it, and this one would count.
						event.stopPropagation();
						requestWalletPicker();
					}}>Connect wallet</button
				>
			{:else if mineView === 'error'}
				<p role="alert">Your pieces did not load.</p>
				<button type="button" class="action" onclick={() => owner && loadMine(owner, query)}
					>Try again</button
				>
			{:else if mineView === 'empty'}
				<p class="border border-dashed border-ink-2 px-5 py-6">
					{query.text || chosen
						? 'This wallet holds no piece that matches.'
						: 'This wallet holds no piece of this collection.'}
				</p>
			{/if}
		</div>
	{:else if !list}
		<div class="py-3"><LoadFailed what="The pieces" /></div>
	{:else if shown.length}
		<PieceGrid pieces={shown} {prices} {ranks} {few} />
		<Pager page={query.page} {pages} href={pageUrl} label="Pages of pieces" />
	{:else}
		<div class="mt-3 max-w-xl border border-dashed border-ink-2 px-5 py-6">
			{#if query.page > 1 && list.total}
				<p class="text-lg">There is no page {number(query.page)}.</p>
				<a href={pageUrl(1)} class="action">Go to the first page</a>
			{:else if filtered}
				<p class="text-lg">No piece matches these filters.</p>
				<p class="mt-1 text-ink-2">Try a shorter word, or fewer traits.</p>
			{:else}
				<p>This collection has no pieces.</p>
			{/if}
		</div>
	{/if}
</section>
