<script lang="ts">
	import { SvelteToast } from '@zerodevx/svelte-toast';
	import { Web3Wallet, selectedWallet, openWalletPicker } from '$lib/wallet';
	import { onDestroy, tick, type Snippet } from 'svelte';
	import { algodClient, algodIndexer } from '$lib/utils/algod';
	import { pickerInstanceFor } from '$lib/utils/walletRef';
	import { shortAddress } from '$lib/market/piece';
	import Cookies from 'js-cookie';
	import { invalidateAll } from '$app/navigation';
	import { Confetti } from 'svelte-confetti';
	import { showConfetti } from '../../stores/collection';
	import { PUBLIC_WALLET_CONNECT_PROJECT_ID } from '$env/static/public';
	import { walletPickerRequest } from '../../stores/walletPicker';
	import SiteHeader from '$lib/component/frame/SiteHeader.svelte';
	import PhoneBar from '$lib/component/frame/PhoneBar.svelte';
	import SiteFooter from '$lib/component/frame/SiteFooter.svelte';
	import SearchDialog from '$lib/component/frame/SearchDialog.svelte';

	let { children }: { children: Snippet } = $props();

	const wcConfig = {
		projectId: PUBLIC_WALLET_CONNECT_PROJECT_ID,
		name: 'NFT Navigator',
		description: 'NFT Navigator',
		url: 'https://nftnavigator.xyz',
		icons: ['https://nftnavigator.xyz/android-chrome-192x192.png']
	};

	let search: SearchDialog;

	// One picker serves every width. It answers to the ID that openWalletPicker will ask for, so
	// both read the window width through the same function.
	let innerWidth = $state<number>();
	const pickerId = $derived(pickerInstanceFor(innerWidth ?? 1024));

	const unsubWallet = selectedWallet.subscribe((value) => {
		if (value) {
			Cookies.set('avm-wallet', value.address);
			invalidateAll();
		} else {
			Cookies.remove('avm-wallet');
		}
	});

	// Open the header wallet picker when a page asks for it.
	let lastPickerRequest: number | null = null;
	const unsubPicker = walletPickerRequest.subscribe(async (value) => {
		if (lastPickerRequest === null) {
			lastPickerRequest = value;
			return;
		}
		if (value === lastPickerRequest) return;
		lastPickerRequest = value;
		if (typeof window === 'undefined') return;

		window.scrollTo({ top: 0, behavior: 'smooth' });
		await tick();
		openWalletPicker();
	});

	onDestroy(() => {
		unsubWallet();
		unsubPicker();
	});
</script>

<svelte:window bind:innerWidth />

<a
	href="#main"
	class="sr-only z-50 bg-ground px-4 py-3 font-medium text-magenta focus:not-sr-only focus:fixed focus:left-2 focus:top-2"
	>Skip to content</a
>

<div class="app font-sans flex min-h-screen w-full flex-col">
	<SiteHeader onsearch={() => search.open()}>
		{#snippet wallet()}
			<Web3Wallet
				id={pickerId}
				enabledWallets={['kibisis', 'lute', 'biatec', 'voiwallet', 'walletconnect']}
				showSignInButton={true}
				{algodClient}
				indexerClient={algodIndexer}
				allowWatchAccounts={true}
				{wcConfig}
			>
				{#snippet trigger({ selectedAccount, toggle, isOpen })}
					<button
						type="button"
						onclick={toggle}
						aria-haspopup="dialog"
						aria-expanded={isOpen}
						class="flex h-11 max-w-[8.5rem] items-center border px-3 text-[0.9375rem] font-medium lg:max-w-[12rem] {selectedAccount
							? 'border-rule text-ink hover:border-magenta'
							: 'border-magenta text-magenta hover:bg-magenta hover:text-magenta-contrast'}"
					>
						{#if selectedAccount}
							<span class="sr-only">Wallet</span>
							<span class="truncate"
								>{selectedAccount.name || shortAddress(selectedAccount.address)}</span
							>
						{:else}
							Connect<span class="max-lg:sr-only">&nbsp;wallet</span>
						{/if}
					</button>
				{/snippet}
			</Web3Wallet>
		{/snippet}
	</SiteHeader>

	<main id="main" tabindex="-1" class="flex-grow overflow-x-clip">
		{@render children()}
	</main>

	<SiteFooter />
	<PhoneBar />
	<SearchDialog bind:this={search} />

	<SvelteToast options={{}} />
	{#if $showConfetti}
		<div class="pointer-events-none fixed inset-0">
			<Confetti x={[-5, 5]} y={[0, 0.1]} delay={[0, 2000]} amount={400} fallDistance="100vh" />
		</div>
	{/if}
</div>
