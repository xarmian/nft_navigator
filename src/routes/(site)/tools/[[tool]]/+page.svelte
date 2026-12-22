<script lang="ts">
	import type { PageData } from './$types';
	import { TOOLS } from '$lib/market/draw';
	import Randomizer from '$lib/component/tools/Randomizer.svelte';
	import RandomSales from '$lib/component/tools/RandomSales.svelte';
	import Wheel from '$lib/component/tools/Wheel.svelte';

	let { data }: { data: PageData } = $props();

	// The wheel and the randomizer draw from the same list, so it stays when changing between them.
	let names = $state('');
</script>

<div class="frame pb-3 pt-5 sm:pt-7">
	<h1
		class="text-[1.875rem] font-normal leading-tight tracking-tight sm:text-4xl lg:text-[2.75rem]"
	>
		Tools
	</h1>
	<p class="mt-1 text-ink-2">Three ways to draw a winner.</p>
</div>

<nav aria-label="Tools" class="border-b border-ink">
	<ul class="frame flex gap-x-6 sm:gap-x-10">
		{#each Object.entries(TOOLS) as [id, label] (id)}
			<li>
				<a
					href="/tools/{id}"
					aria-current={id === data.tool ? 'page' : undefined}
					data-sveltekit-noscroll
					class="-mb-px flex min-h-[52px] items-center border-b-4 border-transparent pt-1 hover:text-magenta aria-[current]:border-magenta aria-[current]:font-semibold aria-[current]:text-magenta sm:text-lg"
					>{label}</a
				>
			</li>
		{/each}
	</ul>
</nav>

<div class="frame pb-14 pt-6 lg:pb-20 lg:pt-8">
	{#if data.tool === 'wheel'}
		<Wheel bind:text={names} />
	{:else if data.tool === 'randomizer'}
		<Randomizer bind:text={names} />
	{:else}
		<RandomSales />
	{/if}
</div>
