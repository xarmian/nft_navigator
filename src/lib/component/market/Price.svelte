<script lang="ts">
	import { shortPrice, type Unit } from '$lib/market/price';

	type Props = {
		atomic: number;
		unit?: Unit;
		/** For a price inside a link that covers its row, so pointing at it shows the full amount. */
		raised?: boolean;
	};

	let { atomic, unit, raised = false }: Props = $props();

	const price = $derived(shortPrice(atomic, unit));
</script>

<span title={price.full} class={raised && price.full ? 'relative z-10' : undefined}
	>{price.text}</span
>
