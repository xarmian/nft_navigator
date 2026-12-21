<script module lang="ts">
	import type { Collection } from '$lib/data/types';

	type Result = {
		key: string;
		kind: 'collection' | 'wallet';
		href: string;
		title: string;
		detail: string;
		image: string;
	};

	// Kept for the visit only, like the list it replaces.
	let recent = $state.raw<Result[]>([]);
</script>

<script lang="ts">
	import { onDestroy, tick } from 'svelte';
	import { goto } from '$app/navigation';
	import { getCollections } from '$lib/utils/mimir';
	import type { EnvoiSearchResult } from '$lib/utils/envoi';
	import { createSearch, findNames, isAddress } from '$lib/market/search';
	import { collectionName, shortAddress } from '$lib/market/piece';
	import { parseMetadataObject } from '$lib/utils/collectionSort';
	import Art from '$lib/component/piece/Art.svelte';
	import Icon from './Icon.svelte';

	const LIMIT = 20;

	let dialog: HTMLDialogElement;
	let input: HTMLInputElement;
	let list = $state<HTMLElement>();
	let query = $state('');
	let answered = $state('');
	let failed = $state(false);
	let done = $state(true);
	let found = $state.raw<Result[]>([]);
	let selected = $state(0);
	/** Enter was pressed before the answer came, so open the first result when it does. */
	let openFirst = false;
	let timer: ReturnType<typeof setTimeout> | undefined;

	const text = $derived(query.trim());
	const searchable = $derived(text.length >= 2);
	const results = $derived(searchable ? found : text ? [] : recent);
	const waiting = $derived(searchable && answered !== text);
	const status = $derived(
		!searchable
			? ''
			: waiting
				? 'Searching'
				: !done
					? 'Looking for wallets'
					: failed
						? results.length
							? 'Part of the search did not finish, so something can be missing.'
							: 'Search did not finish. Try again in a moment.'
						: results.length
							? `${results.length} result${results.length === 1 ? '' : 's'}`
							: `Nothing found for "${text}".`
	);

	const search = createSearch<Collection, EnvoiSearchResult>({
		async findCollections(name) {
			if (isAddress(name)) return [];
			let ok = false;
			// The lookup hides failures as an empty list, so watch the request itself.
			const watched = async (request: Parameters<typeof fetch>[0]) => {
				const response = await fetch(request);
				ok = response.ok;
				return response;
			};
			const collections = await getCollections({ name, limit: LIMIT, fetch: watched });
			if (!ok) throw new Error('The collection search failed.');
			return collections;
		},
		async findWallets(name) {
			const address = name.toUpperCase();
			if (isAddress(name)) return [{ address, name: shortAddress(address), metadata: {} }];
			return findNames(fetch, name);
		},
		onResults(answer) {
			if (answered !== answer.query) selected = 0;
			answered = answer.query;
			failed = answer.failed;
			done = answer.done;
			found = [...answer.collections.map(collectionResult), ...answer.wallets.map(walletResult)];
			if (openFirst && found[0]) choose(found[0]);
			openFirst = false;
		}
	});

	function collectionResult(collection: Collection): Result {
		const first = parseMetadataObject(collection.firstToken?.metadata);
		const pieces = collection.totalSupply - collection.burnedSupply;
		return {
			key: `c${collection.contractId}`,
			kind: 'collection',
			href: `/collection/${collection.contractId}`,
			title: collectionName(
				collection,
				typeof first.name === 'string' ? first.name : '',
				collection.contractId
			),
			detail: `${pieces.toLocaleString('en-US')} piece${pieces === 1 ? '' : 's'}`,
			image: collection.imageUrl || (typeof first.image === 'string' ? first.image : '')
		};
	}

	function walletResult(wallet: EnvoiSearchResult): Result {
		return {
			key: `w${wallet.address}${wallet.name}`,
			kind: 'wallet',
			href: `/portfolio/${wallet.address}`,
			title: wallet.name,
			detail: shortAddress(wallet.address),
			image: wallet.metadata?.avatar ?? ''
		};
	}

	export function open() {
		if (dialog.open) return;
		dialog.showModal();
		input.select();
	}

	function reset() {
		openFirst = false;
		clearTimeout(timer);
		search.cancel();
		query = '';
		answered = '';
		failed = false;
		found = [];
		selected = 0;
	}

	function schedule() {
		openFirst = false;
		clearTimeout(timer);
		search.cancel();
		selected = 0;
		if (!searchable) {
			answered = '';
			found = [];
			return;
		}
		const next = text;
		if (next === answered && done) return;
		timer = setTimeout(() => search.run(next), 250);
	}

	async function choose(result: Result) {
		recent = [result, ...recent.filter((entry) => entry.key !== result.key)].slice(0, 5);
		dialog.close();
		await goto(result.href);
	}

	async function move(step: number) {
		if (!results.length) return;
		selected = (selected + step + results.length) % results.length;
		await tick();
		list?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
	}

	function onInputKey(event: KeyboardEvent) {
		if (event.isComposing) return;
		if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
			event.preventDefault();
			move(event.key === 'ArrowDown' ? 1 : -1);
		} else if (event.key === 'Enter') {
			event.preventDefault();
			// Old rows stay up while the next answer is on its way. Do not open one of them.
			if (waiting) openFirst = true;
			else if (results[selected]) choose(results[selected]);
		}
	}

	function onWindowKey(event: KeyboardEvent) {
		if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
		const target = event.target as HTMLElement | null;
		if (target?.closest?.('input, textarea, select, [contenteditable]')) return;
		if (event.defaultPrevented || document.querySelector('dialog[open], [aria-modal="true"]'))
			return;
		event.preventDefault();
		open();
	}

	function onRowClick(event: MouseEvent, result: Result) {
		// Leave new-tab clicks to the browser.
		if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
		event.preventDefault();
		choose(result);
	}

	onDestroy(() => {
		clearTimeout(timer);
		search.cancel();
	});
</script>

<svelte:window onkeydown={onWindowKey} />

<!-- The browser keeps focus inside, closes on Escape and returns focus to where it was. -->
<dialog
	bind:this={dialog}
	aria-label="Search"
	onclose={reset}
	onclick={(event) => event.target === dialog && dialog.close()}
	class="m-0 h-dvh max-h-none w-full max-w-none bg-ground p-0 text-ink backdrop:bg-black/50 sm:mx-auto sm:mt-[10vh] sm:h-fit sm:max-w-2xl sm:border sm:border-ink"
>
	<div class="flex max-h-dvh flex-col sm:max-h-[75vh]">
		<div class="flex items-center gap-3 pl-4 pr-1 sm:pl-5">
			<Icon name="search" />
			<!-- svelte-ignore a11y_autofocus -->
			<input
				bind:this={input}
				bind:value={query}
				oninput={schedule}
				onkeydown={onInputKey}
				autofocus
				type="search"
				role="combobox"
				aria-label="Search collections, enVoi names and wallet addresses"
				aria-autocomplete="list"
				aria-expanded={results.length > 0}
				aria-controls="search-results"
				aria-activedescendant={results.length ? `search-result-${selected}` : undefined}
				placeholder="Collection, name or address"
				autocomplete="off"
				autocapitalize="off"
				spellcheck="false"
				enterkeyhint="go"
				class="search-input h-16 min-w-0 flex-1 border-0 bg-transparent p-0 text-lg text-ink placeholder:text-ink-2 focus:ring-0 sm:text-xl"
			/>
			<button
				type="button"
				onclick={() => dialog.close()}
				aria-label="Close search"
				class="flex h-11 w-11 shrink-0 items-center justify-center text-ink hover:text-magenta"
			>
				<Icon name="close" />
			</button>
		</div>
		<div class="neatline shrink-0" aria-hidden="true"></div>

		<div class="min-h-0 flex-1 overflow-y-auto overscroll-contain">
			{#if !text && recent.length}
				<p class="px-4 pt-4 text-sm text-ink-2 sm:px-5">Opened earlier</p>
			{/if}
			<ul bind:this={list} id="search-results" role="listbox" aria-label="Results">
				{#each results as result, index (result.key)}
					<li role="presentation" class="border-b border-rule last:border-b-0">
						<a
							href={result.href}
							id="search-result-{index}"
							role="option"
							aria-selected={index === selected}
							tabindex="-1"
							onclick={(event) => onRowClick(event, result)}
							onpointermove={() => (selected = index)}
							class="flex min-h-[60px] items-center gap-3.5 border-l-4 border-transparent px-3 py-2 aria-selected:border-magenta aria-selected:bg-water sm:px-4"
						>
							<span class="h-11 w-11 shrink-0">
								<Art image={result.image} width={96} small />
							</span>
							<span class="min-w-0 flex-1">
								<span
									class="block truncate font-medium"
									class:italic={result.kind === 'collection'}
								>
									{result.title}
								</span>
								<span class="block truncate text-sm text-ink-2">{result.detail}</span>
							</span>
							<span class="text-sm text-ink-2">
								{result.kind === 'collection' ? 'Collection' : 'Wallet'}
							</span>
						</a>
					</li>
				{/each}
			</ul>
			<p
				role="status"
				class="px-4 py-5 text-ink-2 sm:px-5"
				class:sr-only={results.length > 0 && !failed && done}
			>
				{status}
			</p>
			{#if !text && !recent.length}
				<p class="px-4 pb-6 text-ink-2 sm:px-5">
					Find a collection by name, or a wallet by its enVoi name or address.
				</p>
			{/if}
		</div>
	</div>
</dialog>

<style>
	/* The field is the only thing in its row, and the caret shows where typing goes. */
	.search-input:focus-visible {
		outline: none !important;
	}
	.search-input::-webkit-search-cancel-button {
		display: none;
	}
</style>
