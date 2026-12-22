<script lang="ts">
	import { tick } from 'svelte';
	import { EMOJI } from '$lib/market/lounge';

	type Props = { value: string; field: HTMLTextAreaElement | undefined };

	let { value = $bindable(), field }: Props = $props();

	let open = $state(false);
	let root = $state<HTMLElement>();
	let button = $state<HTMLButtonElement>();

	/** Puts it where the cursor is, and leaves the cursor behind it. */
	async function add(emoji: string) {
		const start = field?.selectionStart ?? value.length;
		const end = field?.selectionEnd ?? start;
		value = value.slice(0, start) + emoji + value.slice(end);
		open = false;
		await tick();
		field?.focus();
		field?.setSelectionRange(start + emoji.length, start + emoji.length);
	}
</script>

<svelte:window
	onclick={(event) => {
		if (open && !root?.contains(event.target as Node)) open = false;
	}}
	onkeydown={(event) => {
		if (!open || event.key !== 'Escape') return;
		open = false;
		button?.focus();
	}}
/>

<div class="relative" bind:this={root}>
	<button
		type="button"
		class="action"
		bind:this={button}
		aria-expanded={open}
		onclick={() => (open = !open)}>Emoji</button
	>
	{#if open}
		<div
			class="absolute left-0 top-full z-20 grid w-[19.25rem] max-w-[calc(100vw-2rem)] grid-cols-7 border border-ink bg-ground"
		>
			{#each EMOJI as emoji (emoji)}
				<button
					type="button"
					class="flex h-11 items-center justify-center text-xl hover:bg-water"
					onclick={() => add(emoji)}>{emoji}</button
				>
			{/each}
		</div>
	{/if}
</div>
