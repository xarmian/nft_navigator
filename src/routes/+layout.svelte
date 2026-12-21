<script lang="ts">
	// import need to init tailwind
	import '../app.css';
	import { page } from '$app/stores';
	import '@fortawesome/fontawesome-free/css/all.min.css'
	import { onMount } from 'svelte';
	import { invalidate, onNavigate } from '$app/navigation';
	import { navigating } from '$app/stores';
	import { isCollectionTabChange } from '$lib/utils/collectionTabs';
	import { isLoading } from '../stores/loading';
	import GlobalLoadingSpinner from '$lib/component/ui/GlobalLoadingSpinner.svelte';
	import { growPiece } from '$lib/component/piece/growPiece';
	import { handleIpfsImageError } from '$lib/utils/ipfsImageFallback';

	// Image error events do not bubble, so listen in the capture phase to retry
	// failed IPFS images on the next gateway before a component's own onerror runs.
	onMount(() => {
		document.addEventListener('error', handleIpfsImageError, { capture: true });
		return () => document.removeEventListener('error', handleIpfsImageError, { capture: true });
	});

	onNavigate(growPiece);

	// Keep the collection tabs clickable while another tab is loading.
	$: isLoading.set(!!$navigating && !isCollectionTabChange($navigating.from, $navigating.to));

	/*let { supabase, session } = data;
	$: ({ supabase, session } = data);

	onMount(() => {
		const { data } = supabase.auth.onAuthStateChange((event, _session) => {
			if (_session?.expires_at !== session?.expires_at) {
				invalidate('supabase:auth');
			}
		});

		return () => data.subscription.unsubscribe();
	});*/


	$: metadata = $page.data.pageMetaTags ?? {};
	$: pageName = metadata.title ?? 'Home | NFT Navigator';
	$: description = metadata.description ?? 'Discover, collect, and trade unique NFTs on Voi Network. Join a vibrant community of creators and collectors.';
	$: imageUrl = metadata.imageUrl ?? 'https://nftnavigator.xyz/android-chrome-192x192.png';
	//const twitterHandle = metadata.twitterHandle;
	$: siteName = metadata.siteName ?? ' NFT Navigator';
	$: cardType = metadata.cardType ?? 'summary';
</script>

<GlobalLoadingSpinner />

<svelte:head>
	<title>{pageName} | NFT Navigator</title>
	<meta name="description" content="{description}" />
	<meta name="og:title" content="{pageName}" />
	<meta name="og:description" content="{description}" />
	<meta name="og:image" content="{imageUrl}" />
	<meta name="og:site_name" content="{siteName}" />
	<meta name="og:image:alt" content="{description}" />
	<meta name="twitter:card" content="{cardType}" />
	<meta name="twitter:title" content="{pageName}" />
	<meta name="twitter:description" content="{description}" />
	<meta name="twitter:image" content="{imageUrl}" />
	<meta name="twitter:image:alt" content="{description}" />
	<!--<meta name="twitter:site" content="{twitterHandle}" />
	<meta name="twitter:creator" content="{twitterHandle}" />-->
</svelte:head>
<slot />
