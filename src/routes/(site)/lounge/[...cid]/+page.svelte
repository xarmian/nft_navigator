<script lang="ts">
	import Cookies from 'js-cookie';
	import { onMount, untrack } from 'svelte';
	import type { PageData } from './$types';
	import type { NMessage } from '$lib/data/types';
	import { loadHeldCollections } from '$lib/market/collectionLoad';
	import { loadCollections, orNull } from '$lib/market/load';
	import { topCollections, type CollectionRow } from '$lib/market/piece';
	import { selectedWallet, verifyToken } from '$lib/wallet';
	import { requestWalletPicker } from '../../../../stores/walletPicker';
	import LoungeList from '$lib/component/lounge/LoungeList.svelte';
	import NewPost from '$lib/component/lounge/NewPost.svelte';
	import Post from '$lib/component/lounge/Post.svelte';
	import Art from '$lib/component/piece/Art.svelte';

	let { data }: { data: PageData } = $props();

	const VIEWS = { all: 'Everything', public: 'Public', private: 'Private' } as const;
	type View = keyof typeof VIEWS;
	const BATCH = 25;

	const feed = $derived(data.feed);
	const collection = $derived(data.collection);
	const messages = $derived<NMessage[]>(data.server_data.messages);
	const single = $derived(!!data.server_data.messageId);
	const contractId = $derived(feed?.kind === 'collection' ? feed.contractId : null);

	// ---- The list of lounges ----

	let collections = $state.raw<CollectionRow[] | null>(null);
	let listFailed = $state(false);
	let ready = $state(false);

	const name = $derived(
		collection?.name ??
			collections?.find((row) => row.contractId === contractId)?.name ??
			`Collection ${contractId}`
	);

	async function loadList() {
		listFailed = false;
		const found = await orNull(loadCollections(fetch));
		if (found) {
			collections = topCollections(found, null, found.length).filter((row) => row.pieces > 0);
		} else listFailed = true;
	}
	onMount(() => {
		ready = true;
		void loadList();
	});

	const placeOf = (message: NMessage) =>
		collections?.find((row) => row.contractId === Number(message.collectionId))?.name ??
		`Collection ${message.collectionId}`;

	// ---- What the wallet may do. The server checks all of it again. ----

	const address = $derived($selectedWallet?.address ?? null);
	const isWatch = $derived($selectedWallet?.isWatch ?? false);
	/** Changes when the wallet signs in or out. */
	const session = $derived(`${address}:${$selectedWallet?.authenticated}`);
	let verified = $state<boolean | null>(null);
	let held = $state.raw<Set<number> | null>(null);
	let heldFailed = $state(false);

	async function check(wallet: string): Promise<boolean> {
		const token = Cookies.get(`avm-wallet-token-${wallet}`);
		if (!token) return false;
		// An expired one is an error.
		return verifyToken(wallet, token).catch(() => false);
	}

	$effect(() => {
		void session;
		let current = true;
		untrack(() => {
			verified = null;
			if (address) void check(address).then((result) => current && (verified = result));
		});
		return () => {
			current = false;
		};
	});

	let asked = 0;
	async function loadHeld(wallet: string | null) {
		const id = ++asked;
		held = null;
		heldFailed = false;
		if (!wallet) return;
		const found = await orNull(loadHeldCollections(fetch, wallet));
		if (id !== asked) return;
		held = found;
		heldFailed = !found;
	}
	$effect(() => {
		const wallet = address;
		untrack(() => void loadHeld(wallet));
	});

	const holds = $derived(contractId !== null && !!held?.has(contractId));
	const canAnswer = (message: NMessage) =>
		verified === true && !!held?.has(Number(message.collectionId));

	// ---- Posts ----

	let view = $state<View>('all');
	let limit = $state(BATCH);
	$effect(() => {
		void data.server_data.collectionId;
		untrack(() => {
			view = 'all';
			limit = BATCH;
		});
	});

	const counts = $derived({
		all: messages.length,
		public: messages.filter((message) => !message.private).length,
		private: messages.filter((message) => message.private).length
	});
	const shown = $derived(
		messages.filter((message) => view === 'all' || message.private === (view === 'private'))
	);
	const readsPrivate = $derived(verified === true && (feed?.kind === 'mine' || holds));

	function openPicker(event: MouseEvent) {
		// The picker closes on a click outside it, and this one would count.
		event.stopPropagation();
		requestWalletPicker();
	}
</script>

{#snippet empty()}
	<div class="mt-5 max-w-xl border border-dashed border-ink-2 px-5 py-6">
		{#if single}
			<p class="text-lg">This post is private, or it does not exist.</p>
			<p class="mt-1 text-ink-2">Holders who are signed in can read private posts.</p>
		{:else if feed?.kind === 'mine' && ready && !address}
			<p class="text-lg">Connect a wallet to see posts about what it holds.</p>
			<button type="button" class="button mt-3" onclick={openPicker}>Connect a wallet</button>
		{:else if view === 'private'}
			<p class="text-lg">
				{readsPrivate
					? 'There are no private posts yet.'
					: 'Only holders who are signed in see these.'}
			</p>
		{:else}
			<p class="text-lg">Nobody has posted here yet.</p>
			{#if holds && verified}<p class="mt-1 text-ink-2">You can write the first post.</p>{/if}
		{/if}
	</div>
{/snippet}

{#snippet membership()}
	{#if ready && contractId !== null}
		{#if !address}
			<p>Holders of a piece can write here and read private posts.</p>
			<button type="button" class="button mt-3" onclick={openPicker}>Connect a wallet</button>
		{:else if isWatch}
			<p>This wallet is watch only, so it cannot sign in to write or read private posts.</p>
		{:else if verified === false}
			<p>
				Sign in to write, react and read private posts. Open your wallet and choose Sign in next to
				its name. You sign a message, and nothing is sent.
			</p>
			<button type="button" class="button mt-3" onclick={openPicker}>Open your wallet</button>
		{:else if heldFailed}
			<p role="alert">It is not known what this wallet holds, so you cannot write yet.</p>
			<button type="button" class="action" onclick={() => loadHeld(address)}>Try again</button>
		{:else if verified && held && !holds}
			<p>
				Only holders write here. This wallet has no piece of <span class="italic">{name}</span>.
			</p>
			<a href="/collection/{contractId}/forsale" class="action">See what is for sale</a>
		{:else if verified && holds}
			{#key `${contractId}:${address}`}
				<NewPost {contractId} {name} startPrivate={view === 'private'} />
			{/key}
		{:else}
			<p role="status" class="text-ink-2">Checking your wallet</p>
		{/if}
	{/if}
{/snippet}

<div
	class="frame grid gap-x-12 pb-14 pt-5 sm:pt-7 lg:grid-cols-[15rem_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:pb-20 xl:gap-x-16"
>
	<div class="lg:col-start-2">
		{#if data.missing}
			<h1
				class="text-[1.875rem] font-normal leading-tight tracking-tight sm:text-4xl lg:text-[2.75rem]"
			>
				Lounge not found
			</h1>
			<p class="mt-2 text-ink-2">No collection has this number.</p>
			<a href="/lounge/all" class="button mt-5">Go to the lounge</a>
		{:else if feed?.kind === 'collection'}
			<div class="flex items-end gap-4 sm:gap-6">
				{#if collection?.image}
					<span class="h-16 w-16 shrink-0 sm:h-24 sm:w-24"
						><Art image={collection.image} width={240} eager /></span
					>
				{/if}
				<div class="min-w-0">
					<h1
						class="break-words text-[1.875rem] font-normal leading-tight tracking-tight sm:text-4xl lg:text-[2.75rem]"
					>
						<span class="italic">{name}</span> lounge
					</h1>
					<p class="flex flex-wrap gap-x-5">
						<a href="/collection/{contractId}" class="action"
							>{collection
								? `${collection.pieces.toLocaleString('en-US')} ${collection.pieces === 1 ? 'piece' : 'pieces'}`
								: 'The collection'}</a
						>
						{#if collection}
							<a href="/collection/{contractId}/holders" class="action"
								>{collection.holders.toLocaleString('en-US')}
								{collection.holders === 1 ? 'holder' : 'holders'}</a
							>
						{/if}
					</p>
				</div>
			</div>
		{:else}
			<h1
				class="text-[1.875rem] font-normal leading-tight tracking-tight sm:text-4xl lg:text-[2.75rem]"
			>
				Lounge
			</h1>
			<p class="mt-1 text-ink-2">
				{feed?.kind === 'mine'
					? 'Posts about the collections you hold a piece of.'
					: 'Public posts about every collection. Choose a collection to write in its lounge.'}
			</p>
		{/if}
	</div>

	<details class="mt-4 border-y border-rule lg:hidden">
		<summary
			class="flex min-h-[48px] cursor-pointer list-none items-center font-medium text-magenta underline decoration-1 underline-offset-4 [&::-webkit-details-marker]:hidden"
			>Choose a lounge</summary
		>
		<div class="pb-4">
			<LoungeList {feed} {collections} failed={listFailed} {held} onretry={loadList} />
		</div>
	</details>
	<aside class="hidden lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:block lg:pt-3">
		<LoungeList {feed} {collections} failed={listFailed} {held} onretry={loadList} />
	</aside>

	{#if !data.missing}
		<div class="mt-5 min-w-0 lg:col-start-2">
			{#if single}
				<a href="/lounge/{contractId}" class="action">All posts in this lounge</a>
			{:else}
				{@render membership()}
				{#if feed?.kind !== 'all' && messages.length}
					<div role="group" aria-label="Which posts" class="mt-5 flex gap-x-6">
						{#each Object.entries(VIEWS) as [id, label] (id)}
							<button
								type="button"
								aria-pressed={view === id}
								onclick={() => (view = id as View)}
								class="flex min-h-[44px] items-center gap-1.5 border-b-2 border-transparent hover:text-magenta aria-pressed:border-magenta aria-pressed:font-semibold aria-pressed:text-magenta"
							>
								{label}
								<span class="text-sm font-normal tabular-nums text-ink-2"
									>{id === 'private' && !readsPrivate ? '' : counts[id as View]}</span
								>
							</button>
						{/each}
					</div>
				{/if}
			{/if}

			{#if shown.length}
				<div class="mt-3 border-t border-ink">
					{#each shown.slice(0, limit) as message (message.id)}
						<Post
							{message}
							people={data.people}
							now={data.now}
							canAnswer={canAnswer(message)}
							signedIn={verified === true}
							place={feed?.kind !== 'collection' && (collections || listFailed)
								? placeOf(message)
								: undefined}
						/>
					{/each}
				</div>
				{#if shown.length > limit}
					<button type="button" class="button mt-6 max-sm:w-full" onclick={() => (limit += BATCH)}
						>Show earlier posts</button
					>
				{/if}
			{:else}
				{@render empty()}
			{/if}
		</div>
	{/if}
</div>
