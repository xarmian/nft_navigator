<script lang="ts">
	import { requestWalletPicker } from '../../../stores/walletPicker';
	import { PRIMARY } from '$lib/component/token/buttons';

	function openPicker(event: MouseEvent) {
		// The picker closes on a click outside it, and this one would count.
		event.stopPropagation();
		requestWalletPicker();
	}

	const parts = [
		['Holdings', 'Every piece in the wallet, by collection. Send one, or several at once.'],
		['For sale', 'What the wallet has listed, and for how much.'],
		['Created', 'The collections the wallet made, and how many people hold them.'],
		['Activity', 'What it bought, sold, sent and received.']
	];
</script>

<div class="frame grid gap-8 py-8 lg:grid-cols-2 lg:gap-16 lg:py-16">
	<div>
		<h1
			class="text-[1.875rem] font-normal leading-tight tracking-tight sm:text-4xl lg:text-[2.75rem]"
		>
			Your pieces
		</h1>
		<p class="mt-2 max-w-md text-lg">
			Connect a wallet to see what it holds. Looking does not move anything. Your wallet asks you
			before every transaction.
		</p>
		<button type="button" class="{PRIMARY} mt-6 max-sm:w-full" onclick={openPicker}
			>Connect a wallet</button
		>
		<p class="mt-5 max-w-md text-ink-2">
			To look at somebody else's wallet, search for its name or address.
		</p>
	</div>
	<dl class="self-start border-t border-ink">
		{#each parts as [name, text] (name)}
			<div class="grid gap-x-4 border-b border-rule py-3.5 sm:grid-cols-[8rem_1fr]">
				<dt class="font-medium">{name}</dt>
				<dd class="text-ink-2">{text}</dd>
			</div>
		{/each}
	</dl>
</div>
