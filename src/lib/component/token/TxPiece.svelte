<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Token } from '$lib/data/types';
	import { tokenPiece, tokenTitle } from '$lib/market/wallets';
	import Art from '$lib/component/piece/Art.svelte';

	type Props = { token: Token; collection?: string; large?: boolean; children?: Snippet };

	let { token, collection = '', large = false, children }: Props = $props();
	const piece = $derived(tokenPiece(token, collection ? { name: collection } : null));
	const image = $derived(token.metadata?.envoiMetadata?.avatar || piece.image);
</script>

<div class="flex min-w-0 items-center gap-4">
	<span class="shrink-0 {large ? 'h-24 w-24 sm:h-28 sm:w-28' : 'h-14 w-14'}">
		<Art
			{image}
			metadataURI={image === piece.image ? piece.metadataURI : ''}
			width={240}
			small
			eager
		/>
	</span>
	<div class="min-w-0 flex-1">
		<p class="break-words font-medium {large ? 'text-xl' : ''}">{tokenTitle(token)}</p>
		{#if collection}<p class="truncate italic text-ink-2">{collection}</p>{/if}
		{@render children?.()}
	</div>
</div>
