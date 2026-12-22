<script lang="ts">
	import type { CollectionPiece } from '$lib/market/collectionLoad';
	import type { Unit } from '$lib/market/price';
	import PieceCard from '$lib/component/piece/PieceCard.svelte';

	type Props = {
		pieces: CollectionPiece[];
		/** Prices of the pieces that are for sale. */
		prices?: Record<string, { price?: number; unit?: Unit | null }>;
		/** Rarity ranks to show. */
		ranks?: Map<string, number> | null;
		/** The whole collection is this small, so its pieces get more room. */
		few?: boolean;
	};

	let { pieces, prices = {}, ranks = null, few = false }: Props = $props();

	const large = $derived(few && pieces.length <= 3);
	const grid = $derived(
		large
			? pieces.length === 1
				? 'max-w-[640px] grid-cols-1'
				: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
			: few
				? 'grid-cols-2 md:grid-cols-3 lg:grid-cols-4'
				: 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6'
	);

	function card(piece: CollectionPiece) {
		// Nobody holds a burned piece.
		return { ...piece, ...prices[piece.tokenId], ...(piece.burned ? { owner: undefined } : {}) };
	}

	function note(piece: CollectionPiece): string {
		const rank = ranks?.get(piece.tokenId);
		return [piece.burned ? 'Burned' : '', rank ? `Rarity rank ${rank.toLocaleString('en-US')}` : '']
			.filter(Boolean)
			.join(', ');
	}
</script>

<ul class="mt-3 grid gap-x-4 gap-y-7 lg:gap-x-6 lg:gap-y-9 {grid}">
	{#each pieces as piece, index (piece.tokenId)}
		<li class="min-w-0">
			<PieceCard
				piece={card(piece)}
				within
				note={note(piece)}
				lead={large}
				width={large ? 1200 : few ? 720 : 480}
				eager={index < 6}
			/>
		</li>
	{/each}
</ul>
