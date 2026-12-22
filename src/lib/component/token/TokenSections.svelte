<script lang="ts">
	import type { Token } from '$lib/data/types';
	import { zeroAddress } from '$lib/data/constants';
	import type { TokenCollection } from '$lib/market/walletLoad';
	import {
		formatShare,
		profileHandle,
		royaltyPercent,
		traitList,
		webUrl,
		type Trait
	} from '$lib/market/wallets';
	import { shortAddress } from '$lib/market/piece';
	import TokenHistory, { type History } from './TokenHistory.svelte';

	type Props = {
		token: Token;
		collection?: TokenCollection | null;
		/** Traits with how common each is. Without them the piece's own list is shown. */
		traits?: Trait[];
		rank?: Promise<number | null> | null;
		history?: Promise<History | null>;
		mintedAt?: string | null;
		spender?: string;
		now?: number;
	};

	let {
		token,
		collection = null,
		traits,
		rank = null,
		history,
		mintedAt = null,
		spender = '',
		now = Date.now()
	}: Props = $props();

	const EXPLORER = 'https://explorer.voi.network/explorer';
	const list = $derived(traits ?? traitList(token.metadata));
	const counted = $derived(list.some((trait) => trait.count !== null));
	const royalties = $derived(royaltyPercent(token.metadata?.royalties));
	const profile = $derived(token.metadata?.envoiName ? token.metadata.envoiMetadata : undefined);
	const facts = $derived(
		Object.entries(profile ?? {}).flatMap(([key, value]) => {
			if (!value || typeof value !== 'string' || key === 'avatar') return [];
			if (key === 'com.twitter' || key === 'com.github') {
				const handle = profileHandle(value);
				const site = key === 'com.twitter' ? 'https://x.com/' : 'https://github.com/';
				return [
					{
						name: key === 'com.twitter' ? 'X' : 'GitHub',
						value: handle || value,
						href: handle ? site + handle : null
					}
				];
			}
			const name = key.replace(/^com\./, '');
			return [{ name: name.charAt(0).toUpperCase() + name.slice(1), value, href: webUrl(value) }];
		})
	);
	const links = $derived([
		...(collection === null || collection.onHighforge
			? [{ name: 'High Forge', href: `https://highforge.io/project/${token.contractId}` }]
			: []),
		{
			name: 'Nautilus',
			href: `https://nautilus.sh/#/collection/${token.contractId}/token/${token.tokenId}`
		},
		{ name: 'Voi explorer', href: `${EXPLORER}/application/${token.contractId}` }
	]);
	const number = (value: number) => value.toLocaleString('en-US');
	const link =
		'text-magenta underline decoration-1 underline-offset-4 hover:decoration-2 break-words';
	const row =
		'flex flex-wrap items-baseline justify-between gap-x-6 gap-y-0.5 border-b border-rule py-3';
</script>

<div class="grid gap-10 lg:grid-cols-2 lg:gap-x-12">
	<section aria-labelledby="traits-{token.tokenId}">
		<div class="mb-4 flex flex-wrap items-baseline justify-between gap-x-6">
			<h2 id="traits-{token.tokenId}" class="heading">{profile ? 'Profile' : 'Traits'}</h2>
			{#if !profile && rank}
				{#await rank then place}
					{#if place && collection}
						<p class="tabular-nums">
							Rank {number(place)} of {number(collection.supply)} by rarity
						</p>
					{/if}
				{/await}
			{/if}
		</div>
		{#if profile}
			{#if facts.length}
				<dl class="border-t border-ink">
					{#each facts as fact}
						<div class={row}>
							<dt class="text-ink-2">{fact.name}</dt>
							<dd class="min-w-0 break-words">
								{#if fact.href}
									<a href={fact.href} target="_blank" rel="noopener noreferrer" class={link}
										>{fact.value}</a
									>
								{:else}{fact.value}{/if}
							</dd>
						</div>
					{/each}
				</dl>
			{:else}
				<p class="border-t border-ink pt-3 text-ink-2">This name has no profile yet.</p>
			{/if}
		{:else if list.length}
			<table class="w-full border-t border-ink text-left">
				<thead class="text-sm text-ink-2 {counted ? '' : 'sr-only'}">
					<tr class="border-b border-rule">
						<th scope="col" class="py-2 pr-4 font-normal">Trait</th>
						<th scope="col" class="py-2 font-normal">Value</th>
						{#if counted}
							<th scope="col" class="py-2 pl-4 text-right font-normal">Shared by</th>
						{/if}
					</tr>
				</thead>
				<tbody>
					{#each list as trait}
						<tr class="border-b border-rule align-baseline">
							<th scope="row" class="break-words py-2.5 pr-4 font-normal text-ink-2"
								>{trait.name}</th
							>
							<td class="break-words py-2.5 font-medium [overflow-wrap:anywhere]">
								{#if webUrl(trait.value)}
									<a
										href={webUrl(trait.value)}
										target="_blank"
										rel="noopener noreferrer"
										class={link}>{trait.value}</a
									>
								{:else}{trait.value}{/if}
							</td>
							{#if counted}
								<td class="whitespace-nowrap py-2.5 pl-4 text-right tabular-nums">
									{#if trait.count !== null && trait.share !== null}
										<span class="text-sm text-ink-2 max-sm:block"
											>{number(trait.count)} piece{trait.count === 1 ? '' : 's'}</span
										>
										<span class="inline-block min-w-[3.5rem]">{formatShare(trait.share)}</span>
									{/if}
								</td>
							{/if}
						</tr>
					{/each}
				</tbody>
			</table>
		{:else}
			<p class="border-t border-ink pt-3 text-ink-2">This piece has no traits.</p>
		{/if}
	</section>

	<section aria-labelledby="chain-{token.tokenId}">
		<h2 id="chain-{token.tokenId}" class="heading mb-4">On the chain</h2>
		<dl class="border-t border-ink tabular-nums">
			<div class={row}>
				<dt class="text-ink-2">Contract</dt>
				<dd>
					<a
						href="{EXPLORER}/application/{token.contractId}"
						target="_blank"
						rel="noopener noreferrer"
						class={link}>{token.contractId}</a
					>
				</dd>
			</div>
			<div class={row}>
				<dt class="text-ink-2">Token ID</dt>
				<dd class="min-w-0 break-all">{token.tokenId}</dd>
			</div>
			{#if collection}
				<div class={row}>
					<dt class="text-ink-2">Pieces in the collection</dt>
					<dd>{number(collection.pieces)}</dd>
				</div>
				{#if collection.creator}
					<div class={row}>
						<dt class="text-ink-2">Made by</dt>
						<dd>
							<a href="/portfolio/{collection.creator}/created" class={link}
								>{shortAddress(collection.creator)}</a
							>
						</dd>
					</div>
				{/if}
			{/if}
			{#if token.mintRound}
				<div class={row}>
					<dt class="text-ink-2">Minted</dt>
					<dd class="text-right">
						{mintedAt ? `${mintedAt}, ` : ''}<a
							href="{EXPLORER}/block/{token.mintRound}/transactions"
							target="_blank"
							rel="noopener noreferrer"
							class={link}>round {number(token.mintRound)}</a
						>
					</dd>
				</div>
			{/if}
			<div class={row}>
				<dt class="text-ink-2">Creator royalties</dt>
				<dd>{royalties > 0 ? `${royalties}% of each sale` : 'None'}</dd>
			</div>
			{#if token.approved && token.approved !== zeroAddress}
				<div class={row}>
					<dt class="text-ink-2">May move it for the holder</dt>
					<dd>
						<a
							href="{EXPLORER}/account/{token.approved}"
							target="_blank"
							rel="noopener noreferrer"
							class={link}>{spender.endsWith('.voi') ? spender : shortAddress(token.approved)}</a
						>
					</dd>
				</div>
			{/if}
		</dl>
		<ul class="mt-2 flex flex-wrap gap-x-6">
			<li><a href="/lounge/{token.contractId}" class="action">Lounge</a></li>
			{#each links as place (place.name)}
				<li>
					<a href={place.href} target="_blank" rel="noopener noreferrer" class="action"
						>{place.name}</a
					>
				</li>
			{/each}
		</ul>
	</section>
</div>

<TokenHistory {token} {history} {now} />
