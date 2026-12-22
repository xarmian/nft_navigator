<script lang="ts">
	import { PRIMARY } from './buttons';

	type Props = {
		/** A wallet that can sign is connected. */
		ready: boolean;
		bid: boolean;
		price: string | null;
		onconnect: () => void;
		onbuy: (event: MouseEvent) => void;
		class?: string;
	};

	let { ready, bid, price, onconnect, onbuy, class: extra = '' }: Props = $props();

	function connect(event: MouseEvent) {
		event.stopPropagation();
		onconnect();
	}
</script>

{#if ready}
	<button type="button" class="{PRIMARY} {extra}" onclick={onbuy}
		>{bid ? 'Place a bid' : price ? `Buy for ${price}` : 'Buy'}</button
	>
{:else}
	<button type="button" class="{PRIMARY} {extra}" onclick={connect}
		>Connect a wallet to {bid ? 'bid' : 'buy'}</button
	>
{/if}
