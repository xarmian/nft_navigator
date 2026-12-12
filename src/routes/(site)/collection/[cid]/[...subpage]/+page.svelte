<script lang="ts">
	import type { PageData } from './$types';
	import CollectionView from './CollectionView.svelte';

	export let data: PageData;
</script>

<!-- Navigation between collections reuses this page, so the key gives each collection its own
     view with fresh state. A tab change keeps the same contractId and does not remount it. -->
{#key data.contractId}
	<CollectionView {data} />
{/key}
