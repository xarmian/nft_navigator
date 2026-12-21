<script lang="ts">
	import type { CollectionRow } from '$lib/market/piece';
	import Art from '$lib/component/piece/Art.svelte';

	let { rows }: { rows: CollectionRow[] } = $props();
	const number = (value: number) => value.toLocaleString('en-US');
</script>

<table class="w-full border-t border-ink text-left">
	<thead class="text-sm text-ink-2 max-sm:sr-only">
		<tr class="border-b border-rule">
			<th scope="col" class="py-2 font-normal">Collection</th>
			<th scope="col" class="w-24 py-2 text-right font-normal lg:w-36">Holders</th>
			<th scope="col" class="w-24 py-2 text-right font-normal lg:w-36">Pieces</th>
		</tr>
	</thead>
	<tbody class="tabular-nums">
		{#each rows as row (row.contractId)}
			<tr class="relative border-b border-rule">
				<th scope="row" class="w-full max-w-0 py-2.5 font-normal">
					<a
						href="/collection/{row.contractId}"
						class="flex min-w-0 items-center gap-4 after:absolute after:inset-0 hover:underline"
					>
						<span class="h-14 w-14 shrink-0"><Art image={row.image} width={120} small /></span>
						<span class="min-w-0">
							<span class="block truncate font-medium italic">{row.name}</span>
							<span class="block truncate text-sm text-ink-2 sm:hidden"
								>{number(row.pieces)} piece{row.pieces === 1 ? '' : 's'}</span
							>
						</span>
					</a>
				</th>
				<td class="py-2.5 pl-3 text-right">
					{number(row.holders)}
					<span class="block text-sm text-ink-2 sm:hidden"
						>holder{row.holders === 1 ? '' : 's'}</span
					>
				</td>
				<td class="py-2.5 pl-3 text-right max-sm:hidden">{number(row.pieces)}</td>
			</tr>
		{/each}
	</tbody>
</table>
