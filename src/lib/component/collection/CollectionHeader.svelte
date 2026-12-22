<script lang="ts">
	import type { Minting, OutsideLink } from '$lib/market/collections';
	import { shortAddress } from '$lib/market/piece';
	import Price from '$lib/component/market/Price.svelte';
	import Art from '$lib/component/piece/Art.svelte';
	import ShareMenu from './ShareMenu.svelte';

	type Props = {
		contractId: number;
		name: string;
		lowest: number | null;
		/** Null when the collection could not be read. */
		collection: {
			cover: string;
			coverRatio: number | null;
			description: string;
			creator: { address: string; name: string | null; location: string; links: OutsideLink[] };
			burned: number;
			minted: number | null;
			minting: Minting | null;
			onHighforge: boolean;
			/** What the artist wrote in the data of the collection, already checked. */
			links: OutsideLink[];
		} | null;
	};

	let { contractId, name, lowest, collection }: Props = $props();

	/** Longer descriptions start folded: past the first on a phone, past the second everywhere. */
	const LONG = { phone: 200, any: 340 };

	let whole = $state(false);
	const length = $derived(collection?.description.length ?? 0);
	const folded = $derived(
		whole || length <= LONG.phone
			? ''
			: length <= LONG.any
				? 'max-sm:line-clamp-4'
				: 'line-clamp-4 sm:line-clamp-3'
	);
	const date = new Intl.DateTimeFormat('en-US', {
		month: 'long',
		year: 'numeric',
		timeZone: 'UTC'
	});
	const number = (value: number) => value.toLocaleString('en-US');
	const links = $derived<OutsideLink[]>([
		...(collection?.onHighforge
			? [{ label: 'Highforge', href: `https://highforge.io/project/${contractId}` }]
			: []),
		{ label: 'Nautilus', href: `https://nautilus.sh/#/collection/${contractId}` }
	]);
	// Wide covers get more room and tall ones less, so none of them takes over the page.
	const ratio = $derived(collection?.coverRatio ?? 1);
	const width = $derived(Math.round(Math.min(480, 320 * Math.sqrt(ratio))));
</script>

<header
	class="frame pb-4 pt-5 sm:pt-7 lg:pb-8 {collection?.cover
		? 'grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 sm:gap-x-6 lg:grid-rows-[1fr_auto] lg:gap-x-10'
		: ''}"
>
	{#if collection?.cover}
		<div class="cover self-end lg:row-span-2" style:--width="{width}px" style:aspect-ratio={ratio}>
			<Art image={collection.cover} width={960} eager />
		</div>
	{/if}
	<div class="min-w-0 self-end">
		<h1
			class="break-words font-normal italic leading-tight tracking-tight sm:text-4xl lg:text-[2.75rem] {collection?.cover &&
			name.length > 22
				? 'text-2xl'
				: 'text-[1.875rem]'}"
		>
			{name}
		</h1>
		{#if collection}
			<p class="flex flex-wrap items-center gap-x-4 text-ink-2">
				<span>
					By <a href="/portfolio/{collection.creator.address}/created" class="action"
						>{collection.creator.name ?? shortAddress(collection.creator.address)}</a
					>
				</span>
				{#if collection.creator.location}<span>{collection.creator.location}</span>{/if}
				{#each collection.creator.links as link (link.href)}
					<a href={link.href} target="_blank" rel="noopener noreferrer nofollow" class="action"
						>{link.label}</a
					>
				{/each}
			</p>
		{/if}
	</div>
	<div class="min-w-0 {collection?.cover ? 'max-lg:col-span-2 max-lg:mt-2' : ''}">
		{#if collection}
			{#if collection.description}
				<p class="mt-2 max-w-[68ch] whitespace-pre-line break-words {folded}">
					{collection.description}
				</p>
				{#if length > LONG.phone}
					<button
						type="button"
						class="action {length <= LONG.any ? 'sm:hidden' : ''}"
						aria-expanded={whole}
						onclick={() => (whole = !whole)}>{whole ? 'Show less' : 'Read all of it'}</button
					>
				{/if}
			{/if}

			<dl class="mt-4 flex flex-wrap gap-x-10 gap-y-3">
				{#if lowest !== null}
					<div>
						<dt class="text-sm text-ink-2">Lowest price</dt>
						<dd class="text-lg">
							<a
								href="/collection/{contractId}/forsale"
								class="-my-2 inline-block py-2 font-semibold tabular-nums text-magenta hover:underline"
								><Price atomic={lowest} /></a
							>
						</dd>
					</div>
				{/if}
				{#if collection.minted}
					<div>
						<dt class="text-sm text-ink-2">First minted</dt>
						<dd class="text-lg">{date.format(collection.minted * 1000)}</dd>
					</div>
				{/if}
				{#if collection.minting}
					<div>
						<dt class="text-sm text-ink-2">Minting now</dt>
						<dd class="text-lg tabular-nums">
							{number(collection.minting.done)} of {number(
								collection.minting.max
							)}{#if collection.minting.price}, <Price atomic={collection.minting.price} /> each{/if}
						</dd>
					</div>
				{/if}
				{#if collection.burned}
					<div>
						<dt class="text-sm text-ink-2">Burned</dt>
						<dd class="text-lg tabular-nums">{number(collection.burned)}</dd>
					</div>
				{/if}
			</dl>
		{/if}

		<div class="mt-3 flex flex-wrap items-center gap-x-6">
			<a href="/lounge/{contractId}" class="action">Lounge</a>
			{#each links as link (link.href)}
				<a href={link.href} target="_blank" rel="noopener noreferrer" class="action"
					><span class="max-sm:sr-only">View on&nbsp;</span>{link.label}</a
				>
			{/each}
			{#each collection?.links ?? [] as link (link.href)}
				<a href={link.href} target="_blank" rel="noopener noreferrer nofollow" class="action"
					>{link.label}</a
				>
			{/each}
			<ShareMenu url="https://nftnavigator.xyz/collection/{contractId}" text="{name} on Voi" />
		</div>
	</div>
</header>

<style>
	.cover {
		width: min(var(--width), 34vw);
	}
	@media (min-width: 640px) {
		.cover {
			width: calc(var(--width) * 0.6);
		}
	}
	@media (min-width: 1024px) {
		.cover {
			width: var(--width);
		}
	}
</style>
