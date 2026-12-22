<script lang="ts">
	let { what, rows = false }: { what: string; rows?: boolean } = $props();
</script>

<p role="status" class="mb-5 text-ink-2">{what}</p>
{#if rows}
	<div class="border-t border-ink" aria-hidden="true">
		{#each [0, 1, 2, 3, 4, 5] as index (index)}
			<div class="flex items-center gap-4 border-b border-rule py-3">
				<span class="h-12 w-12 shrink-0 bg-water"></span>
				<span class="h-4 w-40 bg-water"></span>
			</div>
		{/each}
	</div>
{:else}
	<div
		class="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-6 lg:gap-x-6"
		aria-hidden="true"
	>
		{#each [0, 1, 2, 3, 4, 5] as index (index)}
			<div>
				<div class="aspect-square bg-water"></div>
				<div class="mt-3 h-4 w-2/3 bg-water"></div>
			</div>
		{/each}
	</div>
{/if}
