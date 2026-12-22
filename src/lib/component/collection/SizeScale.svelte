<script lang="ts">
	import { SIZES, type SizeGroup } from '$lib/market/collections';

	type Props = {
		/** Collections in each group. */
		counts: Record<SizeGroup, number>;
		size: SizeGroup | null;
		href: (size: SizeGroup | null) => string;
	};

	let { counts, size, href }: Props = $props();

	const short: Record<SizeGroup, string> = {
		sets: '10+',
		small: '2 to 9',
		single: 'Single',
		other: 'Names'
	};
	const steps = $derived([
		{
			id: null,
			label: 'All sizes',
			short: 'All',
			count: Object.values(counts).reduce((a, b) => a + b, 0)
		},
		...(Object.keys(SIZES) as SizeGroup[]).map((id) => ({
			id,
			label: SIZES[id],
			short: short[id],
			count: counts[id]
		}))
	]);
	const chosen = $derived(steps.findIndex((step) => step.id === size));
</script>

<!-- The scale bar of the for sale page, with one part marked instead of a reach. -->
<nav aria-label="Size of collection">
	<div class="scale" aria-hidden="true">
		<div class="chosen" style:left="{chosen * 20}%"></div>
	</div>
	<ul class="grid grid-cols-5">
		{#each steps as step (step.id)}
			<li class="min-w-0">
				<a
					href={href(step.id)}
					aria-current={step.id === size ? 'true' : undefined}
					data-sveltekit-noscroll
					data-sveltekit-replacestate
					class="step group flex min-h-[60px] flex-col items-end justify-between border-r border-ink pb-1 pr-1.5 pt-2 text-right text-ink hover:text-magenta aria-[current]:text-magenta"
				>
					<span
						class="text-sm font-medium leading-tight group-hover:underline group-aria-[current]:font-bold sm:text-lg"
					>
						<span class="max-md:hidden">{step.label}</span>
						<span class="md:hidden">{step.short}</span>
					</span>
					<span class="text-xs tabular-nums text-ink-2 sm:text-sm">
						{step.count}
						<span class="max-md:sr-only">collection{step.count === 1 ? '' : 's'}</span>
					</span>
				</a>
			</li>
		{/each}
	</ul>
</nav>

<style>
	.scale {
		position: relative;
		height: 12px;
		border: 1px solid rgb(var(--ink));
		background: repeating-linear-gradient(90deg, rgb(var(--ink)) 0 20%, rgb(var(--ground)) 20% 40%);
	}
	.chosen {
		position: absolute;
		inset-block: -1px;
		width: 20%;
		background: rgb(var(--magenta));
		transition: left 0.2s ease-out;
	}
	li:first-child .step {
		border-left: 1px solid rgb(var(--ink));
	}
</style>
