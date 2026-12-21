<script lang="ts">
	let { busy, onstop }: { busy: boolean; onstop: () => void } = $props();
</script>

<!-- An earlier request may still be open in the wallet, so sending again could do it twice. -->
<div role="alert" class="my-4 border border-bad px-4 py-3">
	<p>
		An earlier wallet request may still be in progress. Check your wallet and the explorer before
		trying again.
	</p>
	{#if busy}
		<button type="button" class="action" onclick={onstop}>Stop waiting</button>
	{/if}
</div>
