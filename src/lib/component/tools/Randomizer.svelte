<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import { readNames, shuffle, STEP, walkSeconds } from '$lib/market/draw';
	import { PRIMARY } from '$lib/component/token/buttons';
	import NamesField from './NamesField.svelte';
	import Winner from './Winner.svelte';

	let { text = $bindable() }: { text: string } = $props();

	let list = $state.raw<string[]>([]);
	let selected = $state<number | null>(null);
	let done = $state(false);
	let still = $state(false);
	let box = $state<HTMLElement>();
	let step: ReturnType<typeof setInterval> | undefined;
	let end: ReturnType<typeof setTimeout> | undefined;

	const running = $derived(selected !== null && !done);

	function stop() {
		clearInterval(step);
		clearTimeout(end);
		selected = null;
		done = false;
	}

	// Every change of the list mixes it again.
	$effect(() => {
		const names = readNames(text);
		untrack(() => {
			stop();
			list = shuffle(names);
		});
	});
	onDestroy(() => {
		clearInterval(step);
		clearTimeout(end);
	});

	function run() {
		stop();
		still = matchMedia('(prefers-reduced-motion: reduce)').matches;
		selected = 0;
		let next = 0;
		step = setInterval(() => {
			selected = next;
			next = (next + 1) % list.length;
			if (!still) follow();
		}, STEP);
		end = setTimeout(() => {
			clearInterval(step);
			done = true;
			follow();
		}, walkSeconds() * 1000);
	}

	/** Moves only the list, so the page stays where it is. */
	function follow() {
		const row = box?.children[selected ?? 0] as HTMLElement | undefined;
		if (!row || !box) return;
		if (row.offsetTop < box.scrollTop) box.scrollTop = row.offsetTop;
		const below = row.offsetTop + row.offsetHeight - box.clientHeight;
		if (below > box.scrollTop) box.scrollTop = below;
	}
</script>

<div class="grid gap-x-16 gap-y-8 lg:grid-cols-[22rem_minmax(0,1fr)]">
	<div>
		<NamesField bind:text locked={running} />
		<button type="button" class="{PRIMARY} mt-4" disabled={!list.length || running} onclick={run}
			>{running ? 'Picking' : done ? 'Pick again' : 'Pick a name'}</button
		>
		<Winner
			name={done && selected !== null ? list[selected] : null}
			waiting={running
				? 'It stops after 3 to 10 seconds.'
				: list.length
					? 'The marker runs down the mixed list and stops on the winner.'
					: 'Add names to pick from.'}
		/>
	</div>
	{#if list.length}
		<div class="min-w-0">
			<h2 class="mb-1.5 text-sm">Mixed order</h2>
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<ol
				bind:this={box}
				tabindex="0"
				aria-label="Names in mixed order"
				class="relative max-h-[32rem] overflow-y-auto border-t border-ink"
			>
				{#each list as name, index (index)}
					{@const marked = index === selected && (done || !still)}
					<li
						class="flex min-h-[40px] items-center gap-4 border-b border-l-4 border-b-rule pl-3 {marked
							? 'border-l-ink bg-water font-medium'
							: 'border-l-transparent'}"
					>
						<span class="w-10 shrink-0 text-right text-sm tabular-nums text-ink-2">{index + 1}</span
						>
						<span class="truncate" title={name}>{name}</span>
					</li>
				{/each}
			</ol>
		</div>
	{/if}
</div>
