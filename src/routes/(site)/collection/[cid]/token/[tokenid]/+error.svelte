<script lang="ts">
	import { page } from '$app/stores';
	import { invalidateAll } from '$app/navigation';

	$: notFound = $page.status === 404;
	$: cid = $page.params.cid;
	$: heading = notFound ? 'Token not found' : 'Something went wrong';
</script>

<div class="max-w-lg mx-auto my-12 px-4">
	<div class="bg-white dark:bg-gray-800 rounded-xl shadow-sm p-8 text-center">
		{#if notFound}
			<h1 class="text-2xl font-bold text-gray-900 dark:text-white mb-2">{heading}</h1>
			<p class="text-gray-600 dark:text-gray-300 mb-6">This token could not be found in this collection.</p>
		{:else}
			<h1 class="text-2xl font-bold text-gray-900 dark:text-white mb-2">{heading}</h1>
			<p class="text-gray-600 dark:text-gray-300 mb-2">Token details could not be loaded. Please try again.</p>
			<p class="text-xs text-gray-500 dark:text-gray-400 mb-6">Error {$page.status}{$page.error?.message ? `: ${$page.error.message}` : ''}</p>
		{/if}
		<div class="flex flex-wrap justify-center gap-3">
			<a href="/collection/{cid}" class="inline-flex items-center px-4 py-2 rounded-lg bg-blue-500 hover:bg-blue-600 text-white font-medium transition-colors">
				Back to the collection
			</a>
			{#if !notFound}
				<button type="button" on:click={() => invalidateAll()} class="inline-flex items-center px-4 py-2 rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 font-medium transition-colors">
					Try again
				</button>
			{/if}
		</div>
	</div>
</div>
