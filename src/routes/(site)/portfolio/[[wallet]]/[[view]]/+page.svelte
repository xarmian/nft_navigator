<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import type { PageData } from './$types';
	import type { Token } from '$lib/data/types';
	import { selectedWallet } from '$lib/wallet';
	import { pieceKey } from '$lib/market/piece';
	import {
		WALLET_VIEWS,
		readWalletPath,
		tokenToSend,
		walletPath,
		type HeldPiece,
		type WalletView
	} from '$lib/market/wallets';
	import LoadFailed from '$lib/component/market/LoadFailed.svelte';
	import PieceCard from '$lib/component/piece/PieceCard.svelte';
	import SendTokenModal from '$lib/component/ui/SendTokenModal.svelte';
	import { latest } from '$lib/component/portfolio/latest.svelte';
	import CreatedTable from '$lib/component/portfolio/CreatedTable.svelte';
	import NoWallet from '$lib/component/portfolio/NoWallet.svelte';
	import PiecesComing from '$lib/component/portfolio/PiecesComing.svelte';
	import WalletHeader from '$lib/component/portfolio/WalletHeader.svelte';
	import WalletHoldings from '$lib/component/portfolio/WalletHoldings.svelte';
	import WalletLog from '$lib/component/portfolio/WalletLog.svelte';

	let { data }: { data: PageData } = $props();

	const wallet = $derived(data.wallet ?? '');
	const own = $derived(!!wallet && $selectedWallet?.address === wallet);
	const view = $derived<WalletView>(
		readWalletPath(`${$page.params.wallet ?? ''}/${$page.params.view ?? ''}`).view ?? 'holdings'
	);

	// A refresh keeps what is on screen until the new answer arrives. Another wallet starts over.
	const profile = latest(
		() => wallet,
		() => data.profile
	);
	const holdings = latest(
		() => wallet,
		() => data.holdings
	);
	const listed = latest(
		() => wallet,
		() => data.listed
	);
	const created = latest(
		() => wallet,
		() => data.created
	);
	const log = latest(
		() => wallet,
		() => data.log
	);
	const balance = latest(
		() => wallet,
		() => data.balance
	);

	const counts = $derived<Partial<Record<WalletView, number>>>({
		holdings: holdings.value?.pieces.length,
		forsale: listed.value?.length,
		created: created.value?.length
	});
	const prices = $derived(new Map(listed.value?.map((piece) => [pieceKey(piece), piece])));
	const pieces = $derived(
		holdings.value?.pieces.map((piece): HeldPiece => {
			const sale = prices.get(pieceKey(piece));
			return sale ? { ...piece, price: sale.price, unit: sale.unit } : piece;
		})
	);

	let choosing = $state(false);
	let chosen = $state.raw<string[]>([]);
	// The dialog keeps its own list, so a refresh of the page cannot change what is being sent.
	let sending = $state.raw<Token[] | null>(null);
	let sendOpen = $state(false);
	let sender = $state('');

	function send(list: HeldPiece[]) {
		if (!list.length) return;
		sender = wallet;
		sending = list.map((piece) => tokenToSend(piece, wallet));
		sendOpen = true;
	}

	function stopChoosing() {
		choosing = false;
		chosen = [];
	}

	function afterSend(_token: Token, unsent?: Token[]) {
		if (unsent?.length) chosen = unsent.map(pieceKey);
		else stopChoosing();
	}

	// Another wallet, on this page or in the header, must not inherit a selection.
	$effect(() => {
		void wallet;
		void own;
		stopChoosing();
	});

	$effect(() => {
		if (!data.wallet && $selectedWallet) {
			goto(walletPath($selectedWallet.address, view), { replaceState: true });
		}
	});
</script>

{#if !data.wallet}
	<NoWallet />
{:else}
	<WalletHeader
		{wallet}
		{own}
		profile={profile.value ?? data.known ?? null}
		balance={balance.value ?? null}
	/>

	<nav class="border-b border-ink" aria-label="Sections of this wallet">
		<ul class="frame flex gap-x-6 sm:gap-x-10">
			{#each Object.entries(WALLET_VIEWS) as [id, label] (id)}
				{@const count = counts[id as WalletView]}
				<li>
					<a
						href={walletPath(wallet, id as WalletView)}
						aria-current={id === view ? 'page' : undefined}
						data-sveltekit-noscroll
						class="-mb-px flex min-h-[52px] items-center gap-x-1.5 border-b-4 border-transparent pt-1 text-ink hover:text-magenta aria-[current]:border-magenta aria-[current]:font-semibold aria-[current]:text-magenta max-sm:flex-col max-sm:items-start max-sm:justify-start max-sm:pt-1.5 max-sm:text-[0.9375rem] max-sm:leading-5 sm:text-lg"
					>
						{label}
						<!-- Holds its line on phones, so nothing moves when the count arrives. -->
						<span
							class="text-sm font-normal tabular-nums text-ink-2 max-sm:min-h-[1.25rem] sm:text-base"
							>{count?.toLocaleString('en-US') ?? ''}</span
						>
					</a>
				</li>
			{/each}
		</ul>
	</nav>

	<section class="frame pb-14 pt-6 lg:pb-20 lg:pt-8" aria-label={WALLET_VIEWS[view]}>
		{#if view === 'holdings'}
			{#if holdings.value === undefined}
				<PiecesComing what="Reading what this wallet holds" />
			{:else if holdings.value === null}
				<LoadFailed what="What this wallet holds" />
			{:else}
				{#key wallet}
					<WalletHoldings
						pieces={pieces ?? []}
						partial={holdings.value.partial}
						{own}
						bind:choosing
						bind:chosen
						onsend={send}
						oncancel={stopChoosing}
					/>
				{/key}
			{/if}
		{:else if view === 'forsale'}
			{#if listed.value === undefined}
				<PiecesComing what="Reading what this wallet sells" />
			{:else if listed.value === null}
				<LoadFailed what="What this wallet sells" />
			{:else if !listed.value.length}
				<p class="text-lg">Nothing is for sale here.</p>
				<p class="mt-1 text-ink-2">
					{own
						? 'Open one of your pieces to list it.'
						: 'When this wallet lists a piece, it shows here.'}
				</p>
			{:else}
				<ul class="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-6 lg:gap-x-6">
					{#each listed.value as piece, index (pieceKey(piece))}
						<li class="min-w-0"><PieceCard {piece} eager={index < 6} /></li>
					{/each}
				</ul>
			{/if}
		{:else if view === 'created'}
			{#if created.value === undefined}
				<PiecesComing what="Reading what this wallet made" rows />
			{:else if created.value === null}
				<LoadFailed what="What this wallet made" />
			{:else if !created.value.length}
				<p class="text-lg">This wallet has not made a collection.</p>
			{:else}
				<CreatedTable rows={created.value} />
			{/if}
		{:else if log.value === undefined}
			<PiecesComing what="Reading what this wallet did" rows />
		{:else if log.value === null}
			<LoadFailed what="What this wallet did" />
		{:else}
			<WalletLog first={log.value} {wallet} now={data.now ?? 0} />
		{/if}
	</section>
{/if}

{#if sending}
	<SendTokenModal
		bind:showModal={sendOpen}
		tokens={sending}
		fromAddr={sender}
		onClose={() => (sending = null)}
		onAfterSend={afterSend}
	/>
{/if}
