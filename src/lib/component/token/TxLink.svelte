<script lang="ts">
	let { id, short = false }: { id: string; short?: boolean } = $props();
</script>

{#if id}
	<a
		href="https://explorer.voi.network/explorer/transaction/{id}"
		target="_blank"
		rel="noopener noreferrer"
		class="break-all text-magenta underline decoration-1 underline-offset-4 hover:decoration-2"
		>{short ? `${id.slice(0, 8)}…${id.slice(-8)}` : id}<span class="sr-only">
			(opens in a new tab)</span
		></a
	>
{:else}
	<span class="text-ink-2">Unknown</span>
{/if}
