<script module lang="ts">
	import { withEachKeys } from '$lib/utils/eachKeys';
	import type { LogEntry } from '$lib/market/wallets';

	export type History = { entries: LogEntry[]; names: Record<string, string> };
</script>

<script lang="ts">
	import { untrack } from 'svelte';
	import type { Token } from '$lib/data/types';
	import { orNull } from '$lib/market/load';
	import { shortAddress } from '$lib/market/piece';
	import { formatPrice } from '$lib/market/price';
	import { loadTokenHistory } from '$lib/market/walletLoad';
	import { when } from '$lib/market/when';

	type Props = { token: Token; history?: Promise<History | null>; now: number };

	let { token, history, now }: Props = $props();

	const FIRST = 10;
	const KINDS = { minted: 'Minted', burned: 'Burned', sold: 'Sold', sent: 'Sent' };

	let found = $state.raw<History | null>();
	let all = $state(false);
	let latest = 0;
	const piece = $derived(`${token.contractId}_${token.tokenId}`);
	const holder = $derived(token.owner);
	const entries = $derived(found ? (all ? found.entries : found.entries.slice(0, FIRST)) : []);

	async function follow(request: Promise<History | null>) {
		const run = ++latest;
		const value = await request;
		if (run === latest) found = value;
	}

	const read = () => orNull(loadTokenHistory(fetch, token.contractId, token.tokenId));

	// Another piece starts over. The same piece keeps its log on screen until the new one arrives.
	$effect(() => {
		void piece;
		all = false;
		found = undefined;
	});
	$effect(() => {
		void piece;
		const given = history;
		untrack(() => follow(given ?? read()));
	});
	// A purchase or a transfer on this page changes the holder before the page reloads.
	let seen: { piece: string; holder: string } | undefined;
	$effect(() => {
		const current = { piece, holder };
		if (seen?.piece === current.piece && seen.holder !== current.holder)
			untrack(() => follow(read()));
		seen = current;
	});
</script>

{#snippet person(address: string)}
	<a
		href="/portfolio/{address}"
		class="text-ink underline decoration-rule underline-offset-4 hover:text-magenta hover:decoration-magenta"
		>{found?.names[address] ?? shortAddress(address)}</a
	>
{/snippet}

<section class="mt-10 lg:mt-14" aria-labelledby="history-{token.tokenId}">
	<h2 id="history-{token.tokenId}" class="heading mb-4">History</h2>
	{#if found === undefined}
		<div class="border-t border-ink">
			<p role="status" class="border-b border-rule py-3 text-ink-2">Reading the log</p>
		</div>
	{:else if found === null}
		<div class="border border-dashed border-ink-2 px-5 py-6">
			<p role="alert">The history did not load. The rest of the page still works.</p>
			<button type="button" class="action" onclick={() => ((found = undefined), follow(read()))}
				>Try again</button
			>
		</div>
	{:else if !found.entries.length}
		<p class="border-t border-ink pt-3 text-ink-2">Nothing is recorded for this piece yet.</p>
	{:else}
		<ol class="border-t border-ink">
			{#each withEachKeys(entries, (entry) => entry.transactionId + entry.from + entry.to) as { item: entry, key } (key)}
				<li
					class="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 border-b border-rule py-3 sm:grid-cols-[9rem_minmax(0,1fr)_auto_5.5rem]"
				>
					<time
						datetime={new Date(entry.at * 1000).toISOString()}
						class="text-ink-2 max-sm:order-3 max-sm:text-sm">{when(entry.at, now)}</time
					>
					<p class="min-w-0 break-words">
						<span class="font-medium">{KINDS[entry.kind]}</span>
						{#if entry.kind !== 'minted'}by {@render person(entry.from)}{/if}
						{#if entry.kind !== 'burned'}to
							{@render person(entry.to)}{/if}
					</p>
					<p class="text-right font-medium tabular-nums">
						{#if entry.price !== undefined && entry.unit !== null}{formatPrice(
								entry.price,
								entry.unit
							)}{/if}
					</p>
					<a
						href="https://explorer.voi.network/explorer/transaction/{entry.transactionId}"
						target="_blank"
						rel="noopener noreferrer"
						class="text-right text-sm text-ink-2 underline underline-offset-4 hover:text-magenta max-sm:order-4"
						>Record<span class="sr-only"> of this on the Voi explorer</span></a
					>
				</li>
			{/each}
		</ol>
		{#if found.entries.length > FIRST && !all}
			<button type="button" class="action mt-2" onclick={() => (all = true)}
				>All {found.entries.length} entries</button
			>
		{/if}
	{/if}
</section>
