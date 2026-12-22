<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import {
		atPointer,
		readNames,
		slices,
		spinTime,
		turnAfter,
		WHEEL_RADIUS,
		type Slice
	} from '$lib/market/draw';
	import { PRIMARY } from '$lib/component/token/buttons';
	import NamesField from './NamesField.svelte';
	import Winner from './Winner.svelte';

	let { text = $bindable() }: { text: string } = $props();

	const EDGE = WHEEL_RADIUS + 12;
	const wheel = $derived(slices(readNames(text)));
	let disc = $state<SVGGElement>();
	let turning = $state<Animation | null>(null);
	let winner = $state<string | null>(null);

	function reset() {
		turning?.cancel();
		turning = null;
		winner = null;
	}

	function spin() {
		reset();
		if (!disc || !wheel.length) return;
		const time = spinTime();
		const degrees = turnAfter(time);
		const drawn = atPointer(wheel, degrees);
		const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
		const animation = disc.animate(
			[{ transform: 'rotate(0deg)' }, { transform: `rotate(${degrees}deg)` }],
			// How it slows down does not change where it stops.
			{ duration: still ? 0 : time, easing: 'cubic-bezier(0.2, 0.5, 0.3, 1)', fill: 'forwards' }
		);
		turning = animation;
		disc.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' });
		animation.onfinish = () => {
			if (turning === animation) winner = drawn;
		};
	}

	// Another list makes another wheel, so the last result does not belong to it.
	$effect(() => {
		void wheel;
		untrack(reset);
	});
	onDestroy(() => turning?.cancel());

	const spinning = $derived(!!turning && winner === null);

	/** Neighbors differ, also where the last one meets the first. */
	function tone(index: number): string {
		if (wheel.length > 1 && index === wheel.length - 1 && index % 2 === 0) return 'water';
		return index % 2 ? 'ground' : 'ink';
	}

	const middle = (slice: Slice) => (((slice.from + slice.to) / 2) * 180) / Math.PI - 90;
	const size = (slice: Slice) => Math.min(19, (slice.to - slice.from) * WHEEL_RADIUS * 0.6);
	const short = (name: string) =>
		name.length > 16 ? `${name.slice(0, 8)}…${name.slice(-4)}` : name;
</script>

<div class="grid gap-x-16 gap-y-8 lg:grid-cols-[22rem_minmax(0,1fr)]">
	<div>
		<NamesField bind:text locked={spinning} />
		<div class="mt-4 flex items-center gap-5">
			<button type="button" class={PRIMARY} disabled={!wheel.length || spinning} onclick={spin}
				>{spinning ? 'Spinning' : winner === null ? 'Spin the wheel' : 'Spin again'}</button
			>
			{#if turning}<button type="button" class="action" onclick={reset}>Reset</button>{/if}
		</div>
		<Winner
			name={winner}
			waiting={spinning
				? 'It stops after 10 to 12 seconds.'
				: wheel.length
					? 'The name at the pointer wins.'
					: 'Add names to fill the wheel.'}
		/>
	</div>

	<svg
		viewBox="{-EDGE} {-EDGE} {EDGE * 2 + 30} {EDGE * 2}"
		class="max-h-[36rem] w-full max-lg:order-first max-lg:max-h-[22rem]"
		class:max-lg:hidden={!wheel.length}
		aria-hidden="true"
	>
		<g bind:this={disc} class="scroll-mb-24 scroll-mt-24">
			<circle r={WHEEL_RADIUS} class="fill-water" />
			{#each wheel as slice, index (slice.name)}
				<path d={slice.path} class="slice {tone(index)}" />
				{#if size(slice) >= 5}
					<text
						transform="rotate({middle(slice)}) translate({WHEEL_RADIUS - 12} 0)"
						text-anchor="end"
						dominant-baseline="central"
						font-size={size(slice)}
						class={tone(index) === 'ink' ? 'fill-ground' : 'fill-ink'}>{short(slice.name)}</text
					>
				{/if}
			{/each}
			<!-- The edge is marked like a compass card, so it is easy to see it turn. -->
			<circle r={WHEEL_RADIUS + 5} pathLength="72" class="edge" />
			<circle r={WHEEL_RADIUS + 1} class="line" />
			<circle r={WHEEL_RADIUS + 9} class="line" />
			<circle r="9" class="hub" />
		</g>
		<path d="M{EDGE - 8} 0l34 -13v26z" class="fill-ink stroke-ground" stroke-width="2" />
	</svg>
</div>

<style>
	.slice {
		stroke: rgb(var(--ink));
		stroke-width: 1;
	}
	.slice.ink {
		fill: rgb(var(--ink));
		stroke: rgb(var(--ground));
	}
	.slice.ground,
	.hub {
		fill: rgb(var(--ground));
	}
	.slice.water {
		fill: rgb(var(--water));
	}
	.edge,
	.line {
		fill: none;
		stroke: rgb(var(--ink));
	}
	.edge {
		stroke-width: 8;
		stroke-dasharray: 1;
	}
	.hub {
		stroke: rgb(var(--ink));
		stroke-width: 2;
	}
</style>
