<script lang="ts">
	import { withEachKeys } from '$lib/utils/eachKeys';
	import { orNull } from '$lib/market/load';
	import { pieceKey, piecePath, shortAddress } from '$lib/market/piece';
	import { loadWalletLog, type WalletLog } from '$lib/market/walletLoad';
	import { groupLog, walletAction, type WalletAction } from '$lib/market/wallets';
	import { when } from '$lib/market/when';
	import Price from '$lib/component/market/Price.svelte';
	import Art from '$lib/component/piece/Art.svelte';

	let { first, wallet, now }: { first: WalletLog; wallet: string; now: number } = $props();

	const ACTIONS: Record<WalletAction, string> = {
		bought: 'Bought from',
		sold: 'Sold to',
		received: 'Received from',
		sent: 'Sent to',
		minted: 'Minted',
		burned: 'Burned'
	};

	let more = $state.raw<WalletLog[]>([]);
	let only = $state<WalletAction | ''>('');
	let loading = $state(false);
	let failed = $state(false);

	// A refresh can add entries at the top, so pages loaded after the old first page are dropped.
	$effect(() => {
		void first;
		more = [];
		failed = false;
	});

	const pages = $derived([first, ...more]);
	const names = $derived(Object.assign({}, ...pages.map((page) => page.names)));
	const pieces = $derived(Object.assign({}, ...pages.map((page) => page.pieces)));
	const next = $derived(pages[pages.length - 1].next);
	const entries = $derived(pages.flatMap((page) => page.entries));
	const groups = $derived(
		groupLog(entries.filter((entry) => !only || walletAction(entry, wallet) === only))
	);

	async function loadMore() {
		const start = first;
		loading = true;
		failed = false;
		const page = await orNull(loadWalletLog(fetch, wallet, next));
		loading = false;
		if (start !== first) return;
		if (page) more = [...more, page];
		else failed = true;
	}
</script>

{#if !entries.length}
	<p class="text-lg">Nothing is recorded for this wallet yet.</p>
{:else}
	<label class="mb-5 block w-52">
		<span class="mb-1.5 block text-sm">Show</span>
		<select bind:value={only} class="field">
			<option value="">Everything</option>
			<option value="bought">Bought</option>
			<option value="sold">Sold</option>
			<option value="received">Received</option>
			<option value="sent">Sent</option>
			<option value="minted">Minted</option>
			<option value="burned">Burned</option>
		</select>
	</label>

	{#if groups.length}
		<ol class="border-t border-ink">
			{#each withEachKeys(groups, ({ first }) => first.transactionId + pieceKey(first) + first.from) as { item: { first: entry, entries: same }, key } (key)}
				{@const action = walletAction(entry, wallet)}
				{@const piece = pieces[pieceKey(entry)]}
				{@const other = entry.from === wallet ? entry.to : entry.from}
				<li class="flex items-center gap-4 border-b border-rule py-3">
					<a href={piecePath(entry)} class="h-16 w-16 shrink-0" tabindex="-1" aria-hidden="true">
						<Art
							image={piece?.image ?? ''}
							metadataURI={piece?.metadataURI}
							width={160}
							small
							name={pieceKey(entry)}
						/>
					</a>
					<div class="grid min-w-0 flex-1 gap-x-6 sm:grid-cols-2 sm:items-center">
						<div class="min-w-0">
							<p class="flex gap-x-1.5">
								<a href={piecePath(entry)} class="truncate font-medium hover:underline"
									>{piece?.name ?? `Token ${entry.tokenId}`}</a
								>
								{#if same.length > 1}<span class="shrink-0 text-ink-2"
										>and {same.length - 1} more</span
									>{/if}
							</p>
							{#if piece}<p class="truncate italic text-ink-2">{piece.collection}</p>{/if}
						</div>
						<p class="truncate">
							{ACTIONS[action]}
							{#if action !== 'minted' && action !== 'burned'}
								<a
									href="/portfolio/{other}"
									class="underline decoration-rule underline-offset-4 hover:text-magenta hover:decoration-magenta"
									>{names[other] ?? shortAddress(other)}</a
								>
							{/if}
						</p>
					</div>
					<div class="shrink-0 text-right sm:w-44">
						{#if entry.price !== undefined && entry.unit !== null}
							<p class="font-medium tabular-nums">
								<Price atomic={entry.price} unit={entry.unit} />{same.length > 1 ? ' each' : ''}
							</p>
						{/if}
						<a
							href="https://explorer.voi.network/explorer/transaction/{entry.transactionId}"
							target="_blank"
							rel="noopener noreferrer"
							class="text-sm text-ink-2 hover:text-magenta hover:underline"
							><time datetime={new Date(entry.at * 1000).toISOString()}>{when(entry.at, now)}</time
							><span class="sr-only">, record on the Voi explorer</span></a
						>
					</div>
				</li>
			{/each}
		</ol>
	{:else}
		<p class="border-t border-ink pt-3 text-ink-2">
			{next ? 'Nothing like that in the entries loaded so far.' : 'Nothing like that is recorded.'}
		</p>
	{/if}
	{#if failed}<p role="alert" class="mt-4 text-bad">The next entries did not load.</p>{/if}
	{#if next}
		<button type="button" class="button mt-8 max-sm:w-full" onclick={loadMore} disabled={loading}
			>{loading ? 'Loading' : failed ? 'Try again' : 'Show earlier entries'}</button
		>
	{/if}
{/if}
