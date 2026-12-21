<script lang="ts">
	import { toast } from '@zerodevx/svelte-toast';
	import { shortAddress } from '$lib/market/piece';
	import type { Profile } from '$lib/market/walletLoad';
	import { uniqueLinks } from '$lib/market/collections';
	import { profileHandle, webUrl } from '$lib/market/wallets';
	import Art from '$lib/component/piece/Art.svelte';

	type Props = { wallet: string; own: boolean; profile: Profile | null; balance: number | null };

	let { wallet, own, profile, balance }: Props = $props();

	const voi = $derived(Math.floor((balance ?? 0) / 1e6));
	const about = $derived(profile?.metadata);
	const x = $derived(profileHandle(about?.['com.twitter']));
	const github = $derived(profileHandle(about?.['com.github']));
	const site = $derived(webUrl(about?.url));
	const links = $derived(
		uniqueLinks([
			...(site ? [{ name: new URL(site).host.replace(/^www\./, ''), href: site }] : []),
			...(x ? [{ name: `@${x} on X`, href: `https://x.com/${x}` }] : []),
			...(github ? [{ name: `${github} on GitHub`, href: `https://github.com/${github}` }] : []),
			{ name: 'Voi explorer', href: `https://explorer.voi.network/explorer/account/${wallet}` },
			{ name: 'Voi Rewards', href: `https://voirewards.com/wallet/${wallet}` }
		])
	);

	async function copyAddress() {
		try {
			await navigator.clipboard.writeText(wallet);
			toast.push('Address copied.');
		} catch {
			toast.push('The address could not be copied.');
		}
	}
</script>

<header class="frame flex items-start gap-4 pb-5 pt-5 sm:gap-6 sm:pt-7 lg:pb-7">
	{#if about?.avatar}
		<span class="h-16 w-16 shrink-0 sm:h-28 sm:w-28">
			<Art image={about.avatar} width={240} small eager />
		</span>
	{/if}
	<div class="min-w-0 flex-1">
		<h1
			class="break-words text-[1.875rem] font-normal leading-tight tracking-tight sm:text-4xl lg:text-[2.75rem]"
		>
			{profile?.name ?? shortAddress(wallet)}
		</h1>
		<p class="flex flex-wrap items-center gap-x-4">
			{#if own}<span>Your wallet</span>{/if}
			{#if profile}<span class="text-ink-2" title={wallet}>{shortAddress(wallet)}</span>{/if}
			<button type="button" class="action" onclick={copyAddress}>Copy address</button>
			{#if voi}<span class="tabular-nums">Has {voi.toLocaleString('en-US')} VOI</span>{/if}
			{#if about?.location}<span class="text-ink-2">{about.location}</span>{/if}
		</p>
		<ul
			class="flex flex-wrap gap-x-5 text-[0.9375rem] max-sm:-ml-20 {about?.avatar
				? ''
				: 'max-sm:ml-0'}"
		>
			{#each links as link (link.href)}
				<li>
					<a href={link.href} target="_blank" rel="noopener noreferrer" class="action"
						>{link.name}</a
					>
				</li>
			{/each}
		</ul>
	</div>
</header>
