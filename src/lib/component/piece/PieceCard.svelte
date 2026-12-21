<script lang="ts">
	import { pieceKey, piecePath, shortAddress, type Piece } from '$lib/market/piece';
	import { formatPrice } from '$lib/market/price';
	import Art from './Art.svelte';

	type Props = {
		piece: Piece;
		/** Pixels to ask for: twice the width it is drawn at. */
		width?: number;
		eager?: boolean;
		/** The one large piece on a wall. */
		lead?: boolean;
		/** Under a heading that names the collection already. */
		grouped?: boolean;
	};

	let { piece, width = 480, eager = false, lead = false, grouped = false }: Props = $props();
</script>

<a href={piecePath(piece)} class="group flex h-full min-w-0 flex-col text-ink">
	<!-- The large picture fills what its caption leaves, without setting the height of the row. -->
	<span
		class="relative block aspect-square w-full {lead ? 'xl:aspect-auto xl:min-h-0 xl:flex-1' : ''}"
	>
		<span class="absolute inset-0">
			<Art
				image={piece.image}
				metadataURI={piece.metadataURI}
				{width}
				{eager}
				mat={lead}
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
		{#if !grouped}<span class="block truncate italic text-ink-2">{piece.collection}</span>{/if}
		{#if piece.price !== undefined}
			<span class="mt-1 block truncate font-semibold tabular-nums text-magenta">
				{piece.unit === null ? 'See price' : formatPrice(piece.price, piece.unit)}
			</span>
		{:else if piece.owner}
			<span class="mt-1 block truncate text-sm text-ink-2">
				Held by {piece.ownerName ?? shortAddress(piece.owner)}
			</span>
		{/if}
	</span>
</a>
