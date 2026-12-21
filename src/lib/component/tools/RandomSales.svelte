<script lang="ts">
	import type { Sale } from '$lib/data/types';
	import { algodClient } from '$lib/utils/algod';
	import { indexerBaseURL } from '$lib/utils/indexer';
	import { healthByAddress, pickOne, qualifies } from '$lib/market/draw';
	import { orNull } from '$lib/market/load';
	import { shortAddress } from '$lib/market/piece';
	import { formatPrice } from '$lib/market/price';
	import { PRIMARY } from '$lib/component/token/buttons';
	import Winner from './Winner.svelte';

	const NODES = 'https://analytics.testnet.voi.nodly.io/v0/network/nodes/day';
	const TIMEOUT = 15000;

	let day = $state('');
	let onlyUnique = $state(false);
	let loading = $state(false);
	let failed = $state<'sales' | 'status' | 'health' | null>(null);
	/** Null until a day was read. */
	let sales = $state.raw<Sale[] | null>(null);
	let status = $state.raw(new Map<string, string>());
	let health = $state.raw(new Map<string, boolean>());
	let winner = $state<string | null>(null);
	let run = 0;

	const every = $derived((sales ?? []).map((sale) => sale.seller));
	const sellers = $derived([...new Set(every)]);
	const good = (seller: string) => qualifies(seller, status, health);
	const pool = $derived((onlyUnique ? sellers : every).filter(good));
	/** Without both answers nobody can be said to count, or not to. */
	const unknown = $derived(loading || failed !== null);
	const figures = $derived([
		{ label: 'Sales', value: every.length },
		{ label: 'Sellers', value: sellers.length },
		...(unknown
			? []
			: [
					{ label: 'Sales that count', value: every.filter(good).length },
					{ label: 'Sellers that count', value: sellers.filter(good).length }
				])
	]);
	const time = new Intl.DateTimeFormat('en-US', { timeStyle: 'short', timeZone: 'UTC' });

	async function read(url: string) {
		const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT) });
		if (!response.ok) throw new Error(`${response.status} for ${url}`);
		return response.json();
	}

	async function load() {
		const id = ++run;
		winner = null;
		failed = null;
		sales = null;
		loading = !!day;
		if (!day) return;
		const start = Date.parse(`${day}T00:00:00.000Z`) / 1000;
		const end = Date.parse(`${day}T23:59:59.999Z`) / 1000;
		const found = await orNull<{ sales: Sale[] }>(
			read(`${indexerBaseURL}/mp/sales/?min-time=${start}&max-time=${end}`)
		);
		if (id !== run) return;
		if (!found) {
			failed = 'sales';
			loading = false;
			return;
		}
		sales = found.sales;
		const asked = [...new Set(found.sales.map((sale) => sale.seller))];
		if (!asked.length) {
			loading = false;
			return;
		}
		const [accounts, nodes] = await Promise.all([
			orNull(
				Promise.all(
					asked.map(async (seller) => {
						const { status } = await algodClient.accountInformation(seller).do();
						return [seller, status] as const;
					})
				)
			),
			orNull<{ data: unknown[][] }>(read(NODES))
		]);
		if (id !== run) return;
		status = new Map(accounts ?? []);
		health = healthByAddress(nodes?.data ?? []);
		failed = !accounts ? 'status' : !nodes ? 'health' : null;
		loading = false;
	}
</script>

{#snippet account(address: string)}
	<a
		href="/portfolio/{address}"
		title={address}
		class="inline-block py-1 hover:text-magenta hover:underline">{shortAddress(address)}</a
	>
{/snippet}

<div class="max-w-3xl">
	<p>
		Draws the seller of one of the sales of a day. A seller counts when their account is online and
		runs a healthy node.
	</p>
	<div class="mt-5 flex flex-wrap items-end gap-x-6 gap-y-3">
		<label class="block w-52">
			<span class="mb-1.5 block text-sm">Day, in UTC</span>
			<input type="date" bind:value={day} onchange={load} class="field" />
		</label>
		<label class="flex min-h-[44px] items-center gap-2.5">
			<input
				type="checkbox"
				bind:checked={onlyUnique}
				onchange={() => (winner = null)}
				class="h-5 w-5 border-ink-2 bg-ground text-magenta focus:ring-0"
			/>
			One chance for each seller
		</label>
		<button
			type="button"
			class={PRIMARY}
			disabled={loading || !pool.length}
			onclick={() => (winner = pickOne(pool))}>{winner ? 'Pick again' : 'Pick a winner'}</button
		>
	</div>
	<Winner
		name={winner}
		waiting={loading
			? 'Reading the sales and who can win.'
			: !day
				? 'Choose a day to see its sales.'
				: pool.length
					? onlyUnique
						? 'Every seller that counts has one chance.'
						: 'Every sale that counts is one chance.'
					: failed
						? 'Nobody can be drawn now.'
						: sales?.length
							? 'No seller of this day counts, so nobody can be drawn.'
							: 'There were no sales on this day.'}
	/>
	{#if failed}
		<div class="border border-dashed border-ink-2 px-5 py-4">
			<p role="alert">
				{failed === 'sales'
					? 'The sales did not load.'
					: failed === 'status'
						? 'The accounts of the sellers did not load, so it is unknown who is online.'
						: 'The list of nodes did not load, so it is unknown who runs a healthy one.'}
			</p>
			<button type="button" class="action" onclick={load}>Try again</button>
		</div>
	{/if}
</div>

{#if sales?.length}
	<dl class="mt-8 flex flex-wrap gap-x-12 gap-y-4 border-t border-ink pt-3">
		{#each figures as figure (figure.label)}
			<div>
				<dt class="text-sm text-ink-2">{figure.label}</dt>
				<dd class="text-lg tabular-nums sm:text-xl">{figure.value}</dd>
			</div>
		{/each}
	</dl>
	<div class="mt-6 overflow-x-auto">
		<table class="w-full min-w-[44rem] border-t border-ink text-left">
			<caption class="sr-only">Sales on {day}</caption>
			<thead class="text-sm text-ink-2">
				<tr class="border-b border-rule">
					{#each ['Time', 'Seller', 'Buyer'] as name (name)}
						<th scope="col" class="py-2 pr-4 font-normal">{name}</th>
					{/each}
					<th scope="col" class="py-2 pr-6 text-right font-normal">Price</th>
					<th scope="col" class="py-2 pr-4 font-normal">Account</th>
					<th scope="col" class="py-2 pr-4 font-normal">Healthy node</th>
					<th scope="col" class="py-2 font-normal">Counts</th>
				</tr>
			</thead>
			<tbody>
				{#each sales as sale (sale.transactionId + '_' + sale.collectionId + '_' + sale.tokenId)}
					<tr class="border-b border-rule {sale.seller === winner ? 'bg-water font-medium' : ''}">
						<td class="whitespace-nowrap py-2 pr-4">
							<a
								href="https://explorer.voi.network/explorer/transaction/{sale.transactionId}"
								target="_blank"
								rel="noopener noreferrer"
								class="inline-block py-1 hover:text-magenta hover:underline"
								>{time.format(sale.timestamp * 1000)}</a
							>
						</td>
						<td class="py-2 pr-4">{@render account(sale.seller)}</td>
						<td class="py-2 pr-4">{@render account(sale.buyer)}</td>
						<td class="whitespace-nowrap py-2 pr-6 text-right tabular-nums"
							>{formatPrice(sale.price)}</td
						>
						<td class="py-2 pr-4">{status.get(sale.seller) ?? '-'}</td>
						<td class="py-2 pr-4">
							{health.has(sale.seller) ? (health.get(sale.seller) ? 'Yes' : 'No') : '-'}
						</td>
						<td class="py-2"
							>{unknown
								? '-'
								: sale.seller === winner
									? 'Winner'
									: good(sale.seller)
										? 'Yes'
										: 'No'}</td
						>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
{/if}
