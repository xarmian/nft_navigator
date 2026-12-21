<script lang="ts">
	import { holdersCsv, share, type Holder } from '$lib/market/collections';
	import { shortAddress } from '$lib/market/piece';
	import LoadFailed from '$lib/component/market/LoadFailed.svelte';

	type Props = {
		contractId: number;
		holders: { list: Holder[]; total: number } | null;
		pieces: number | null;
	};

	let { contractId, holders, pieces }: Props = $props();

	const BATCH = 50;
	let shown = $state(BATCH);
	let query = $state('');
	let body = $state<HTMLElement>();

	const list = $derived(holders?.list ?? []);
	const held = $derived(list.reduce((sum, holder) => sum + holder.pieces, 0));
	// A share is of every piece there is. Without that number, of what these holders have.
	const whole = $derived(pieces || held);
	const top = $derived(list.slice(0, 10).reduce((sum, holder) => sum + holder.pieces, 0));
	const wanted = $derived(query.trim().toLowerCase());
	const matching = $derived(
		wanted
			? list.filter(
					(holder) =>
						holder.address.toLowerCase().includes(wanted) ||
						holder.name?.toLowerCase().includes(wanted)
				)
			: list
	);
	const most = $derived(list[0]?.pieces ?? 1);
	const number = (value: number) => value.toLocaleString('en-US');

	function download() {
		const url = URL.createObjectURL(
			new Blob([holdersCsv(matching)], { type: 'text/csv;charset=utf-8;' })
		);
		const link = document.createElement('a');
		link.href = url;
		const day = new Date().toISOString().slice(0, 10).replace(/-/g, '');
		link.download = `collectors_${contractId}_${day}.csv`;
		link.click();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
	}

	function showMore() {
		const next = shown;
		shown += BATCH;
		// The button moves down or goes away, so put keyboard users on the first new row.
		requestAnimationFrame(() =>
			body?.querySelectorAll<HTMLElement>('a')[next]?.focus({ preventScroll: true })
		);
	}
</script>

<section class="frame pb-12 pt-5 lg:pb-16 lg:pt-7" aria-label="Holders">
	{#if !holders}
		<LoadFailed what="The list of holders" />
	{:else if !list.length}
		<p class="max-w-xl border border-dashed border-ink-2 px-5 py-6 text-lg">
			Nobody holds a piece of this collection.
		</p>
	{:else}
		<div class="mb-2 flex flex-wrap items-center justify-between gap-x-10">
			<p class="max-w-xl py-2">
				{#if list.length > 10}
					The ten largest holders have {share(top, whole)} of the pieces.
				{:else}
					{number(list.length)}
					{list.length === 1 ? 'wallet holds' : 'wallets hold'} all of it.
				{/if}
				{#if holders.total > list.length}
					Only the {number(list.length)} largest of {number(holders.total)} are listed.
				{/if}
			</p>
			<button type="button" class="action" onclick={download}>Download as CSV</button>
		</div>
		{#if list.length > 20}
			<label class="mb-5 block max-w-md">
				<span class="mb-1.5 block text-sm">Name or address</span>
				<input
					type="search"
					value={query}
					oninput={(event) => {
						query = event.currentTarget.value;
						shown = BATCH;
					}}
					autocomplete="off"
					class="field"
				/>
			</label>
			<p role="status" class="sr-only">{wanted ? `${number(matching.length)} found` : ''}</p>
		{/if}

		{#if matching.length}
			<table class="w-full table-fixed border-t border-ink text-left">
				<thead class="text-sm text-ink-2">
					<tr class="border-b border-rule">
						<th scope="col" class="w-9 py-2 font-normal sm:w-16">
							<span class="max-sm:sr-only">Rank</span>
						</th>
						<th scope="col" class="py-2 font-normal">Holder</th>
						<th scope="col" class="w-16 py-2 text-right font-normal sm:w-28 lg:w-36">Pieces</th>
						<th scope="col" class="w-[6.5rem] py-2 text-right font-normal sm:w-32 lg:w-40">Share</th
						>
						<td class="w-[34%] max-lg:hidden"></td>
					</tr>
				</thead>
				<tbody class="tabular-nums" bind:this={body}>
					{#each matching.slice(0, shown) as holder (holder.address)}
						<tr class="border-b border-rule">
							<td class="text-ink-2">{number(holder.rank)}</td>
							<th scope="row" class="font-normal">
								<a
									href="/portfolio/{holder.address}"
									title={holder.address}
									class="flex min-h-[48px] items-center gap-x-3 hover:text-magenta hover:underline"
								>
									<span class="truncate {holder.name ? 'font-medium' : ''}"
										>{holder.name ?? shortAddress(holder.address)}</span
									>
									{#if holder.name}
										<span class="shrink-0 text-sm text-ink-2 max-sm:hidden"
											>{shortAddress(holder.address)}</span
										>
									{/if}
								</a>
							</th>
							<td class="text-right">{number(holder.pieces)}</td>
							<td class="whitespace-nowrap pl-3 text-right">{share(holder.pieces, whole)}</td>
							<td class="pl-8 max-lg:hidden" aria-hidden="true">
								<span class="block h-2 bg-ink" style:width="{(holder.pieces / most) * 100}%"></span>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
			{#if shown < matching.length}
				<div class="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
					<button type="button" class="button max-sm:w-full" onclick={showMore}>
						Show {Math.min(BATCH, matching.length - shown)} more
					</button>
					<p class="text-ink-2">{number(shown)} of {number(matching.length)} shown</p>
				</div>
			{/if}
		{:else}
			<p class="max-w-xl border border-dashed border-ink-2 px-5 py-6 text-lg">
				No holder matches this.
			</p>
		{/if}
	{/if}
</section>
