<script lang="ts">
	import { BUDGET_STOPS, budgetPosition } from '$lib/market/price';

	type Props = {
		/** Pieces within each stop, in the same order, then all of them. */
		counts: number[];
		max: number | null;
		href: (max: number | null) => string;
		onselect?: (max: number | null) => void;
		/** Nothing is marked as chosen, for a scale that only leads elsewhere. */
		plain?: boolean;
		/** Lower on a phone, for a page that starts with it. */
		compact?: boolean;
	};

	let { counts, max, href, onselect, plain = false, compact = false }: Props = $props();

	const steps: (number | null)[] = [...BUDGET_STOPS, null];
	const reach = $derived(max === null ? 0 : budgetPosition(max) * 100);

	function onclick(event: MouseEvent, step: number | null) {
		if (!onselect || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
		event.preventDefault();
		onselect(step);
	}
</script>

<!-- Drawn as the scale bar of a chart: each step ends at the most you want to spend. -->
<div>
	<div class="scale" aria-hidden="true">
		<div class="reach" style:clip-path="inset(0 {100 - reach}% 0 0)"></div>
	</div>
	<ul class="grid grid-cols-5">
		{#each steps as step, index (step)}
			<li class="min-w-0">
				<a
					href={href(step)}
					onclick={(event) => onclick(event, step)}
					aria-current={!plain && step === max ? 'true' : undefined}
					data-sveltekit-noscroll={onselect ? '' : undefined}
					class="step group flex min-h-[60px] flex-col items-end border-r border-ink pb-1 pr-1.5 pt-2 text-right text-ink hover:text-magenta aria-[current]:text-magenta {compact
						? 'max-sm:min-h-[44px] max-sm:pb-0 max-sm:pt-1 max-sm:leading-5'
						: ''}"
				>
					<span
						class="text-[0.9375rem] font-medium tabular-nums group-hover:underline group-aria-[current]:font-bold sm:text-lg"
					>
						{#if step === null}
							Any{' '}<span class="max-sm:sr-only">price</span>
						{:else}
							<span class="sr-only">Up to</span>
							{step.toLocaleString('en-US')}
							<span class="max-sm:sr-only">VOI</span>
						{/if}
					</span>
					<span class="text-xs tabular-nums text-ink-2 sm:text-sm">
						{counts[index].toLocaleString('en-US')}
						<span class="max-sm:sr-only">piece{counts[index] === 1 ? '' : 's'}</span>
					</span>
				</a>
			</li>
		{/each}
	</ul>
</div>

<style>
	.scale {
		--bar: rgb(var(--ink));
		position: relative;
		height: 12px;
		border: 1px solid var(--bar);
	}
	.scale,
	.reach {
		background: repeating-linear-gradient(90deg, var(--bar) 0 20%, rgb(var(--ground)) 20% 40%);
	}
	.reach {
		--bar: rgb(var(--magenta));
		position: absolute;
		inset: -1px;
		border: 1px solid var(--bar);
		transition: clip-path 0.2s ease-out;
	}
	li:first-child .step {
		border-left: 1px solid rgb(var(--ink));
	}
</style>
