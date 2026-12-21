<script lang="ts">
	import type { Pictures } from '$lib/market/collectionLoad';
	import type { LogEntry, LogGroup } from '$lib/market/collections';
	import { piecePath, shortAddress } from '$lib/market/piece';
	import { formatPrice } from '$lib/market/price';
	import { when } from '$lib/market/when';
	import Art from '$lib/component/piece/Art.svelte';

	type Props = {
		contractId: number;
		groups: LogGroup[];
		names: Record<string, string>;
		pictures: Pictures;
		now: number;
	};

	let { contractId, groups, names, pictures, now }: Props = $props();

	const KINDS = { sale: 'Sold', mint: 'Minted', burn: 'Burned', transfer: 'Sent' };

	const pieceName = (entry: LogEntry) =>
		pictures[entry.tokenId]?.name ??
		`#${entry.tokenId.length > 10 ? entry.tokenId.slice(0, 6) + '…' : entry.tokenId}`;
</script>

{#snippet person(address: string)}
	<a
		href="/portfolio/{address}"
		title={address}
		class="py-1 text-ink hover:text-magenta hover:underline"
		>{names[address] ?? shortAddress(address)}</a
	>
{/snippet}

<ul class="border-t border-ink">
	{#each groups as group (group.id + '_' + group.tokenId)}
		{@const picture = pictures[group.tokenId]}
		<li class="flex items-start gap-4 border-b border-rule py-3">
			<a
				href={piecePath({ contractId, tokenId: group.tokenId })}
				class="h-16 w-16 shrink-0"
				tabindex="-1"
				aria-hidden="true"
			>
				<Art
					image={picture?.image ?? ''}
					metadataURI={picture?.metadataURI ?? ''}
					width={160}
					small
				/>
			</a>
			<div class="min-w-0 flex-1 sm:flex sm:min-h-[4rem] sm:items-center sm:gap-6">
				<div class="min-w-0 sm:flex-1">
					<p class="truncate">
						<span class="text-ink-2">{KINDS[group.kind]}</span>
						<a
							href={piecePath({ contractId, tokenId: group.tokenId })}
							class="font-medium hover:text-magenta hover:underline">{pieceName(group)}</a
						>
					</p>
					<p class="truncate text-ink-2">
						{#if group.kind === 'mint'}
							to {@render person(group.to)}
						{:else if group.kind === 'burn'}
							by {@render person(group.from)}
						{:else}
							{@render person(group.from)} to {@render person(group.to)}
						{/if}
					</p>
					{#if group.others.length}
						<details>
							<summary
								class="cursor-pointer list-none py-1 text-magenta max-sm:py-2.5 underline decoration-1 underline-offset-4 hover:decoration-2 [&::-webkit-details-marker]:hidden"
								>and {group.others.length} more</summary
							>
							<p class="flex flex-wrap gap-x-4 pb-1">
								{#each group.others as entry (entry.id + '_' + entry.tokenId)}
									<a
										href={piecePath({ contractId, tokenId: entry.tokenId })}
										class="inline-flex min-h-[44px] items-center hover:text-magenta hover:underline sm:min-h-[32px]"
										>{pieceName(entry)}</a
									>
								{/each}
							</p>
						</details>
					{/if}
				</div>
				<p class="shrink-0 max-sm:flex max-sm:flex-wrap max-sm:gap-x-3 sm:text-right">
					{#if group.price !== undefined && group.unit !== null}
						<span class="font-medium tabular-nums sm:block">
							{formatPrice(group.price, group.unit)}{group.others.length ? ' each' : ''}
						</span>
					{/if}
					<time
						datetime={new Date(group.at * 1000).toISOString()}
						class="text-ink-2 sm:block sm:text-sm">{when(group.at, now)}</time
					>
				</p>
			</div>
		</li>
	{/each}
</ul>
