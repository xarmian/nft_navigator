<script lang="ts">
	import { PRIMARY, REMOVING } from './buttons';
	import type { SaleAction } from './saleAction';

	type Props = {
		action: SaleAction;
		onlist: () => void;
		oncancel: () => void;
		class?: string;
	};

	let { action, onlist, oncancel, class: extra = '' }: Props = $props();
</script>

{#if action === 'cancel'}
	<button type="button" class="{REMOVING} {extra}" onclick={() => oncancel()}>Cancel listing</button
	>
{:else}
	<button type="button" class="{PRIMARY} {extra}" onclick={() => onlist()}
		>{action === 'price' ? 'Change the price' : 'List for sale'}</button
	>
{/if}
