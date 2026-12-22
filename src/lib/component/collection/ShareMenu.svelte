<script lang="ts">
	let { url, text }: { url: string; text: string } = $props();

	const item =
		'flex min-h-[44px] w-full items-center px-4 text-left hover:bg-water hover:text-magenta';

	let open = $state(false);
	let copied = $state<'yes' | 'no' | null>(null);
	let root = $state<HTMLElement>();
	let button = $state<HTMLButtonElement>();

	const places = $derived([
		{
			label: 'Post on X',
			href: `https://x.com/intent/tweet?${new URLSearchParams({ url, text })}`
		},
		{
			label: 'Send on Telegram',
			href: `https://t.me/share/url?${new URLSearchParams({ url, text })}`
		}
	]);

	async function copy() {
		try {
			await navigator.clipboard.writeText(url);
			copied = 'yes';
		} catch {
			copied = 'no';
		}
	}

	function close() {
		open = false;
		copied = null;
	}
</script>

<svelte:window
	onclick={(event) => {
		if (open && !root?.contains(event.target as Node)) close();
	}}
	onkeydown={(event) => {
		if (!open || event.key !== 'Escape') return;
		close();
		button?.focus();
	}}
/>

<div class="relative" bind:this={root}>
	<button
		type="button"
		class="action"
		bind:this={button}
		aria-expanded={open}
		onclick={() => (open ? close() : (open = true))}>Share</button
	>
	{#if open}
		<div
			class="absolute left-0 top-full max-sm:left-auto max-sm:right-0 z-20 w-60 border border-ink bg-ground py-1"
		>
			<button type="button" class={item} onclick={copy}>Copy link</button>
			{#each places as place (place.label)}
				<a href={place.href} target="_blank" rel="noopener noreferrer" class={item} onclick={close}
					>{place.label}</a
				>
			{/each}
			<p role="status" class="px-4 text-sm {copied === 'no' ? 'text-bad' : 'text-good'}">
				{#if copied === 'yes'}
					<span class="block py-2">Link copied.</span>
				{:else if copied === 'no'}
					<span class="block py-2">The link could not be copied.</span>
				{/if}
			</p>
		</div>
	{/if}
</div>
