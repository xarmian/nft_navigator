<script lang="ts">
	import { pieceKey, piecePath, shortAddress, type Piece } from '$lib/market/piece';
	import Price from '$lib/component/market/Price.svelte';
	import Art from './Art.svelte';

	type Props = {
		piece: Piece;
		/** Pixels to ask for: twice the width it is drawn at. */
		width?: number;
		eager?: boolean;
		/** The one large piece on a wall. */
		lead?: boolean;
		/** Width divided by height of the picture, to shape the slot of a large piece to it. */
		ratio?: number | null;
		/** On the page of its own collection, where naming the collection says nothing. */
		within?: boolean;
		/** One more line, such as a rank or when the piece was minted. */
		note?: string;
	};

	let {
		piece,
		width = 480,
		eager = false,
		lead = false,
		ratio = null,
		within = false,
		note = ''
	}: Props = $props();
</script>

<a href={piecePath(piece)} class="group flex h-full min-w-0 flex-col text-ink">
	<!-- The slot has its shape before the picture arrives. Tall pictures stay inside a square. -->
	<span
		class="relative block aspect-square w-full"
		style:aspect-ratio={lead && ratio && ratio > 1 ? ratio : undefined}
	>
		<span class="absolute inset-0">
			<Art
				image={piece.image}
				metadataURI={piece.metadataURI}
				{width}
				{eager}
				name={pieceKey(piece)}
			/>
		</span>
	</span>
	<span
		class="block pt-2.5 {lead
			? 'text-lg leading-6 sm:text-xl sm:leading-7'
			: 'text-[0.9375rem] leading-5'}"
	>
		<span class="block truncate font-medium group-hover:underline" title={piece.name}
			>{piece.name}</span
		>
		{#if !within}
			<span class="block truncate italic text-ink-2">{piece.collection}</span>
		{/if}
		{#if piece.price !== undefined}
			<span class="mt-1 block truncate font-semibold tabular-nums text-magenta">
				{#if piece.unit === null}See price{:else}<Price
						atomic={piece.price}
						unit={piece.unit}
					/>{/if}
			</span>
		{:else if piece.owner}
			<span class="mt-1 block truncate text-sm text-ink-2">
				Held by {piece.ownerName ?? shortAddress(piece.owner)}
			</span>
		{/if}
		{#if note}
			<span class="block truncate text-sm text-ink-2">{note}</span>
		{/if}
	</span>
</a>
