<script lang="ts">
	import { scaleLinear } from 'd3-scale';
	import type { Month } from '$lib/market/collections';
	import { formatPrice } from '$lib/market/price';

	let { months }: { months: Month[] } = $props();

	const long = new Intl.DateTimeFormat('en-US', {
		month: 'long',
		year: 'numeric',
		timeZone: 'UTC'
	});
	const short = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' });
	const dateOf = (month: string) => new Date(`${month}-01T00:00:00Z`);
	const name = (entry: Month) => long.format(dateOf(entry.month));
	const number = (value: number) => value.toLocaleString('en-US');
	const amount = (value: number) => `${number(value)} ${value === 1 ? 'sale' : 'sales'}`;
	const voi = (value: number) => formatPrice(Math.round(value / 1e6) * 1e6);

	const active = $derived(months.filter((entry) => entry.sales));
	const best = $derived(
		months.reduce((top, entry) => (entry.sales > top.sales ? entry : top), months[0])
	);
	const scale = $derived(scaleLinear().domain([0, best.sales]).nice(4));
	const top = $derived(scale.domain()[1]);
	const ticks = $derived(scale.ticks(4).filter((tick) => tick > 0 && Number.isInteger(tick)));

	let pointed = $state<Month | null>(null);

	/** The first month and every January carry the year. */
	const yearAt = (entry: Month, index: number) =>
		entry.month.endsWith('-01') || (index === 0 && !['11', '12'].includes(entry.month.slice(5)))
			? entry.month.slice(0, 4)
			: '';
</script>

<figure>
	<figcaption class="mb-4 min-h-[3rem] text-ink-2 sm:min-h-[1.5rem]">
		{#if pointed}
			<span class="font-medium text-ink">{name(pointed)}:</span>
			{pointed.sales ? `${amount(pointed.sales)}, ${voi(pointed.volume)}` : 'no sales'}
		{:else}
			Sales in {active.length} of {months.length} months. The most were {number(best.sales)} in {name(
				best
			)}.
		{/if}
	</figcaption>

	<div class="pl-8" aria-hidden="true">
		<div class="relative h-44 lg:h-56">
			{#each ticks as tick (tick)}
				<div class="absolute inset-x-0 border-t border-rule" style:bottom="{(tick / top) * 100}%">
					<span
						class="absolute -left-8 w-6 -translate-y-1/2 text-right text-xs tabular-nums text-ink-2"
						>{tick}</span
					>
				</div>
			{/each}
			<div
				class="absolute inset-0 flex"
				role="presentation"
				onpointerleave={() => (pointed = null)}
			>
				{#each months as entry (entry.month)}
					<div
						class="flex h-full min-w-0 flex-1 items-end px-px sm:px-[2px] {pointed === entry
							? 'bg-water'
							: ''}"
						role="presentation"
						onpointerenter={() => (pointed = entry)}
						onpointerdown={() => (pointed = entry)}
					>
						<div
							class="w-full max-w-[4rem] bg-ink"
							style:height="{(entry.sales / top) * 100}%"
						></div>
					</div>
				{/each}
			</div>
		</div>
		<!-- The time line is the checkered edge of a chart, one part for each month. -->
		<div class="flex border-y border-ink">
			{#each months as entry, index (entry.month)}
				<div class="h-[5px] flex-1 {index % 2 ? '' : 'bg-ink'}"></div>
			{/each}
		</div>
		<div class="flex text-xs text-ink-2">
			{#each months as entry, index (entry.month)}
				<div class="min-w-0 flex-1 pt-1.5 leading-4">
					{#if months.length <= 14}
						<span class="block max-sm:hidden">{short.format(dateOf(entry.month))}</span>
					{/if}
					<span class="block whitespace-nowrap font-medium text-ink">{yearAt(entry, index)}</span>
				</div>
			{/each}
		</div>
	</div>

	<details class="mt-2">
		<summary class="action cursor-pointer list-none [&::-webkit-details-marker]:hidden"
			>Months as a table</summary
		>
		<table class="mt-2 w-full max-w-xl border-t border-ink text-left tabular-nums">
			<thead class="text-sm text-ink-2">
				<tr class="border-b border-rule">
					<th scope="col" class="py-2 font-normal">Month</th>
					<th scope="col" class="py-2 text-right font-normal">Sales</th>
					<th scope="col" class="py-2 text-right font-normal">Total</th>
				</tr>
			</thead>
			<tbody>
				{#each active.toReversed() as entry (entry.month)}
					<tr class="border-b border-rule">
						<th scope="row" class="py-2 font-normal">{name(entry)}</th>
						<td class="py-2 text-right">{number(entry.sales)}</td>
						<td class="py-2 text-right">{voi(entry.volume)}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</details>
</figure>
