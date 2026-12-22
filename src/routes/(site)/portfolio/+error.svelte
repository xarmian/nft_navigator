<script lang="ts">
	import { page } from '$app/stores';

	const missing = $derived($page.status === 404);
</script>

<div class="frame py-10 lg:py-16">
	<div class="max-w-2xl border border-dashed border-ink-2 bg-water px-6 py-10 sm:px-10 sm:py-14">
		<h1 class="text-[1.875rem] font-normal leading-tight tracking-tight sm:text-4xl">
			{missing ? 'Wallet not found' : 'This wallet did not load'}
		</h1>
		<p class="mt-3 max-w-md">
			{missing
				? 'A wallet address has 58 letters and digits. Search for a name or an address to find one.'
				: `Try again in a moment. Error ${$page.status}.`}
		</p>
		<a href="/" class="action mt-4">Go to the first page</a>
	</div>
</div>
