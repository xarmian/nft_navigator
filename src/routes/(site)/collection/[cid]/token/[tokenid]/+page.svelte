<script lang="ts">
	import type { PageData } from './$types';
	import TokenDetailPage from '$lib/component/ui/TokenDetailPage.svelte';
	import Share from '$lib/component/ui/Share.svelte';
	import TokenSections from '$lib/component/token/TokenSections.svelte';
	import { piecePath } from '$lib/market/piece';
	import { asCollection } from '$lib/market/walletLoad';
	import { tokenTitle } from '$lib/market/wallets';

	let { data }: { data: PageData } = $props();

	const collection = $derived(data.collection ? asCollection(data.collection) : undefined);
	const name = $derived(tokenTitle(data.token, collection));
</script>

<TokenDetailPage token={data.token} {collection} let:token let:mintDate let:approvedSpender>
	<div slot="share" class="mt-3">
		<Share
			url="https://nftnavigator.xyz{piecePath(data.token)}"
			text="{name} on NFT Navigator @voinftnavigator #Voiagers #VoiNFTs"
		/>
	</div>
	<TokenSections
		{token}
		collection={data.collection}
		traits={data.traits}
		rank={data.rank}
		history={data.history}
		now={data.now}
		mintedAt={mintDate}
		spender={approvedSpender}
	/>
</TokenDetailPage>
