<script lang="ts">
	import { page } from '$app/stores';

	const missing = $derived($page.status === 404);
</script>

<svelte:head
	><title>{missing ? 'Collection not found' : 'Error'} | NFT Navigator</title></svelte:head
>

<div class="frame py-10 lg:py-14">
	<h1
		class="text-[1.875rem] font-normal leading-tight tracking-tight sm:text-4xl lg:text-[2.75rem]"
	>
		{missing ? 'Collection not found' : 'This page did not load'}
	</h1>
	<p class="mt-3 max-w-xl text-ink-2">
		{missing
			? `${$page.error?.message ?? ''} Check the address, or look for the collection by name.`
			: 'Something went wrong on the way. Try again in a moment.'}
	</p>
	<a href="/collection" class="button mt-6">See all collections</a>
</div>
