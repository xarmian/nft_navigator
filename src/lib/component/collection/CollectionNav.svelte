<script lang="ts">
	import { VIEWS, viewPath, type View } from '$lib/market/collections';

	type Props = {
		contractId: number;
		view: View;
		/** Null when the number could not be loaded. */
		counts: Record<Exclude<View, 'activity'>, number | null>;
	};

	let { contractId, view, counts }: Props = $props();

	const views = Object.keys(VIEWS) as View[];
</script>

<nav aria-label="Parts of this collection" class="border-b border-ink">
	<ul class="frame flex gap-x-6 sm:gap-x-10">
		{#each views as id (id)}
			{@const count = id === 'activity' ? null : counts[id]}
			<li>
				<a
					href={viewPath(contractId, id)}
					aria-current={id === view ? 'page' : undefined}
					data-sveltekit-noscroll
					data-sveltekit-preload-data="hover"
					class="-mb-px flex min-h-[52px] items-center gap-x-1.5 border-b-4 border-transparent pt-1 text-ink hover:text-magenta aria-[current]:border-magenta aria-[current]:font-semibold aria-[current]:text-magenta max-sm:flex-col max-sm:items-start max-sm:justify-start max-sm:pt-1.5 max-sm:text-[0.9375rem] max-sm:leading-5 sm:text-lg"
				>
					{VIEWS[id]}
					{#if count !== null}
						<span class="text-sm font-normal tabular-nums text-ink-2 sm:text-base"
							>{count.toLocaleString('en-US')}</span
						>
					{/if}
				</a>
			</li>
		{/each}
	</ul>
</nav>
