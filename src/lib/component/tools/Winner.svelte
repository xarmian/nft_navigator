<script lang="ts">
	let { name, waiting }: { name: string | null; waiting: string } = $props();
</script>

<div role="status" class="mt-6 min-h-[4.5rem] border-t border-ink pt-3">
	{#if name !== null}
		<p class="text-sm text-ink-2">Winner</p>
		<p class="break-words text-2xl font-medium">{name}</p>
	{:else}
		<p class="text-ink-2">{waiting}</p>
	{/if}
</div>
