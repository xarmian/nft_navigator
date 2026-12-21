<script lang="ts">
	import { PRIMARY } from './buttons';

	type Props = {
		listed: boolean;
		onArcpay: boolean;
		onlist: () => void;
		onlistArcpay: () => void;
		class?: string;
	};

	let { listed, onArcpay, onlist, onlistArcpay, class: extra = '' }: Props = $props();
</script>

<button
	type="button"
	class="{PRIMARY} {extra}"
	onclick={() => (onArcpay ? onlistArcpay() : onlist())}
	>{onArcpay ? 'Change the Arcpay listing' : listed ? 'Change the price' : 'List for sale'}</button
>
