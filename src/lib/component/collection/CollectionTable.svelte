<script lang="ts">
	import type { CollectionEntry, IndexSort } from '$lib/market/collections';
	import Price from '$lib/component/market/Price.svelte';
	import Art from '$lib/component/piece/Art.svelte';

	type Props = {
		rows: CollectionEntry[];
		sort: IndexSort;
		sortHref: (sort: IndexSort) => string;
		label: string;
	};

	let { rows, sort, sortHref, label }: Props = $props();

	const number = (value: number) => value.toLocaleString('en-US');
	const columns: { sort: IndexSort; label: string; class: string }[] = [
		{ sort: 'name', label: 'Collection', class: '' },
		{ sort: 'holders', label: 'Holders', class: 'w-24 text-right lg:w-36' },
		{ sort: 'pieces', label: 'Pieces', class: 'w-24 text-right max-sm:hidden lg:w-36' },
		{ sort: 'forsale', label: 'For sale', class: 'w-24 text-right max-sm:hidden lg:w-36' },
		{ sort: 'price', label: 'Lowest price', class: 'w-36 text-right max-sm:hidden lg:w-52' }
	];
</script>

<table
	class="w-full table-fixed border-t border-ink text-left max-sm:table-auto"
	aria-label={label}
>
	<thead class="text-sm text-ink-2 max-sm:sr-only">
		<tr class="border-b border-rule">
			{#each columns as column (column.sort)}
				<th
					scope="col"
					class="font-normal {column.class}"
					aria-sort={sort !== column.sort
						? undefined
						: sort === 'name' || sort === 'price'
							? 'ascending'
							: 'descending'}
				>
					<!-- On a phone the order is chosen above the list, so these take no focus there. -->
					<a
						href={sortHref(column.sort)}
						data-sveltekit-noscroll
						data-sveltekit-replacestate
						class="inline-flex min-h-[40px] items-center hover:text-magenta hover:underline max-sm:hidden {sort ===
						column.sort
							? 'font-semibold text-ink'
							: ''}">{column.label}</a
					>
					<span class="sm:hidden">{column.label}</span>
				</th>
			{/each}
		</tr>
	</thead>
	<tbody class="tabular-nums">
		{#each rows as row (row.contractId)}
			<tr class="relative border-b border-rule">
				<th scope="row" class="py-2.5 font-normal max-sm:w-full max-sm:max-w-0">
					<a
						href="/collection/{row.contractId}"
						class="flex min-w-0 items-center gap-4 after:absolute after:inset-0 hover:underline"
					>
						<span class="h-14 w-14 shrink-0"><Art image={row.image} width={128} small /></span>
						<span class="min-w-0">
							<span class="block truncate font-medium italic" title={row.name}>{row.name}</span>
							<span class="block truncate text-sm text-ink-2 sm:hidden">
								{number(row.pieces)}
								{row.pieces === 1 ? 'piece' : 'pieces'}{#if row.from !== null}, from <Price
										atomic={row.from}
										raised
									/>{/if}
							</span>
						</span>
					</a>
				</th>
				<td class="py-2.5 pl-3 text-right">
					{number(row.holders)}
					<span class="block text-sm text-ink-2 sm:hidden">
						{row.holders === 1 ? 'holder' : 'holders'}
					</span>
				</td>
				<td class="py-2.5 text-right max-sm:hidden">{number(row.pieces)}</td>
				<td class="py-2.5 text-right max-sm:hidden">
					{row.forSale === null ? '' : number(row.forSale)}
				</td>
				<td class="py-2.5 pl-3 text-right max-sm:hidden">
					{#if row.from !== null}
						<!-- Above the link that covers the row, so pointing at a rounded price shows all of it. -->
						<a href="/collection/{row.contractId}" tabindex="-1" class="relative z-10"
							><Price atomic={row.from} /></a
						>
					{/if}
				</td>
			</tr>
		{/each}
	</tbody>
</table>
