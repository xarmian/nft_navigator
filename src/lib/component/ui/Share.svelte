<script lang="ts">
	import { toast } from '@zerodevx/svelte-toast';

	type Props = { url: string; text: string };

	let { url, text }: Props = $props();
	let open = $state(false);
	let root: HTMLElement;

	const places = $derived([
		{
			name: 'X',
			href: `https://twitter.com/intent/tweet?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`
		},
		{
			name: 'Telegram',
			href: `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`
		}
	]);
	const row =
		'flex min-h-[44px] w-full items-center whitespace-nowrap px-4 text-left text-ink hover:bg-water hover:text-magenta';

	async function copyLink() {
		open = false;
		try {
			await navigator.clipboard.writeText(url);
			toast.push('Link copied.');
		} catch {
			toast.push('The link could not be copied.');
		}
	}

	function onfocusout(event: FocusEvent) {
		if (event.relatedTarget && !root.contains(event.relatedTarget as Node)) open = false;
	}
</script>

<svelte:window onclick={(event) => root.contains(event.target as Node) || (open = false)} />

<div bind:this={root} class="relative inline-block" {onfocusout}>
	<button type="button" class="action" aria-expanded={open} onclick={() => (open = !open)}
		>Share</button
	>
	{#if open}
		<ul class="absolute left-0 top-full z-20 border border-ink bg-ground">
			{#each places as place (place.name)}
				<li class="border-b border-rule">
					<a
						href={place.href}
						target="_blank"
						rel="noopener noreferrer"
						class={row}
						onclick={() => (open = false)}>{place.name}</a
					>
				</li>
			{/each}
			<li><button type="button" class={row} onclick={copyLink}>Copy link</button></li>
		</ul>
	{/if}
</div>
