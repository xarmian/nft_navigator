<script lang="ts">
	import { page } from '$app/stores';
	import { invalidateAll } from '$app/navigation';

	let trying = $state(false);
	const missing = $derived($page.status === 404);

	async function retry() {
		trying = true;
		try {
			await invalidateAll();
		} finally {
			trying = false;
		}
	}
</script>

<div class="frame py-10 lg:py-16">
	<div class="max-w-2xl border border-dashed border-ink-2 bg-water px-6 py-10 sm:px-10 sm:py-14">
		<h1 class="text-[1.875rem] font-normal leading-tight tracking-tight sm:text-4xl">
			{missing ? 'Piece not found' : 'This piece did not load'}
		</h1>
		<p class="mt-3 max-w-md">
			{missing
				? 'This collection has no piece with that number.'
				: 'Its details could not be read. Try again in a moment.'}
		</p>
		{#if !missing}
			<p class="mt-1 text-sm text-ink-2">
				Error {$page.status}{$page.error?.message ? `: ${$page.error.message}` : ''}
			</p>
		{/if}
		<div class="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2">
			{#if !missing}
				<button type="button" class="button" onclick={retry} disabled={trying}
					>{trying ? 'Trying again' : 'Try again'}</button
				>
			{/if}
			{#if /^\d+$/.test($page.params.cid ?? '')}
				<a href="/collection/{$page.params.cid}" class="action">Back to the collection</a>
			{:else}
				<a href="/collection" class="action">See the collections</a>
			{/if}
		</div>
	</div>
</div>
