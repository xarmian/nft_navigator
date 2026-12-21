<script lang="ts">
	import type { Pictures } from '$lib/market/collectionLoad';
	import {
		activityUrl,
		PAGE_SIZE,
		type LogGroup,
		type Month,
		type SalesFigures
	} from '$lib/market/collections';
	import { when } from '$lib/market/when';
	import LoadFailed from '$lib/component/market/LoadFailed.svelte';
	import Price from '$lib/component/market/Price.svelte';
	import ActivityLog from './ActivityLog.svelte';
	import Pager from './Pager.svelte';
	import SalesByMonth from './SalesByMonth.svelte';

	type Props = {
		/** Null for the log of every collection. */
		contractId: number | null;
		now: number;
		salesOnly: boolean;
		page: number;
		figures: SalesFigures | null;
		months: Month[] | null;
		salesFailed: boolean;
		log: {
			groups: LogGroup[];
			total: number;
			names: Record<string, string>;
			pictures: Pictures;
		} | null;
	};

	let { contractId, now, salesOnly, page, figures, months, salesFailed, log }: Props = $props();

	/** A chart of one or two sales says less than the log below it. */
	const ENOUGH = 3;
	const pages = $derived(Math.ceil((log?.total ?? 0) / PAGE_SIZE));
	const kinds = $derived([
		{ label: 'Everything', href: activityUrl(contractId, false), current: !salesOnly },
		{ label: 'Sales only', href: activityUrl(contractId, true), current: salesOnly }
	]);
	const rows = $derived<{ label: string; value?: string; price?: number }[]>(
		figures
			? [
					{ label: 'Pieces sold', value: figures.sales.toLocaleString('en-US') },
					{ label: 'Sold for in total', price: figures.volume },
					...(figures.middle === null ? [] : [{ label: 'Middle price', price: figures.middle }]),
					...(figures.highest === null ? [] : [{ label: 'Highest price', price: figures.highest }]),
					{ label: 'Last sale', value: when(figures.last, now) }
				]
			: []
	);
</script>

<section class="frame pb-8 pt-6 lg:pb-12 lg:pt-8" aria-labelledby="sales">
	<h2 id="sales" class="heading mb-4">Sales</h2>
	{#if salesFailed}
		<LoadFailed what={contractId === null ? 'The sales' : 'The sales of this collection'} />
	{:else if !figures || !months}
		<p class="text-ink-2">
			No piece {contractId === null ? '' : 'of this collection '}has been sold on a marketplace yet.
		</p>
	{:else}
		<dl class="flex flex-wrap gap-x-12 gap-y-4 border-t border-ink pt-3">
			{#each rows as row (row.label)}
				<div>
					<dt class="text-sm text-ink-2">{row.label}</dt>
					<dd class="text-lg tabular-nums sm:text-xl">
						{#if row.price !== undefined}<Price atomic={row.price} />{:else}{row.value}{/if}
					</dd>
				</div>
			{/each}
		</dl>
		{#if figures.sales >= ENOUGH && months.length > 1}
			<h3 class="mb-1 mt-9 text-lg font-medium">Sales by month</h3>
			<SalesByMonth {months} />
		{/if}
		<a
			href="/activity/sales.csv{contractId === null ? '' : `?collection=${contractId}`}"
			download
			data-sveltekit-reload
			class="action mt-2">Download every sale (CSV)</a
		>
	{/if}
</section>

<section id="log" class="scroll-mt-20 bg-water py-8 lg:py-12" aria-labelledby="log-title">
	<div class="frame">
		<div class="mb-3 flex flex-wrap items-center justify-between gap-x-8">
			<h2 id="log-title" class="heading">{salesOnly ? 'Every sale' : 'Sales and transfers'}</h2>
			{#if figures}
				<ul class="flex gap-x-6" aria-label="What the log shows">
					{#each kinds as kind (kind.label)}
						<li>
							<a
								href={kind.href}
								aria-current={kind.current ? 'true' : undefined}
								data-sveltekit-noscroll
								class="inline-flex min-h-[44px] items-center border-b-2 border-transparent hover:text-magenta aria-[current]:border-magenta aria-[current]:font-semibold aria-[current]:text-magenta"
								>{kind.label}</a
							>
						</li>
					{/each}
				</ul>
			{/if}
		</div>
		{#if !log}
			<LoadFailed what="The log" />
		{:else if !log.groups.length}
			<p class="text-ink-2">
				{page > 1 ? 'There is nothing on this page.' : 'Nothing has happened here yet.'}
			</p>
		{:else}
			<ActivityLog
				mixed={contractId === null}
				groups={log.groups}
				names={log.names}
				pictures={log.pictures}
				{now}
			/>
			<Pager
				{page}
				{pages}
				href={(to) => activityUrl(contractId, salesOnly, to) + '#log'}
				label="Pages of the log"
			/>
		{/if}
	</div>
</section>
