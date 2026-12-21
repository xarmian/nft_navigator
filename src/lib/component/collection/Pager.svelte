<script lang="ts">
	import { pageNumbers } from '$lib/market/collections';

	type Props = { page: number; pages: number; href: (page: number) => string; label: string };

	let { page, pages, href, label }: Props = $props();

	const step =
		'inline-flex min-h-[44px] min-w-[44px] items-center justify-center px-2 tabular-nums hover:text-magenta hover:underline';
</script>

{#if pages > 1}
	<nav
		aria-label={label}
		class="mt-10 flex flex-wrap items-center gap-x-2 border-t border-rule pt-3"
	>
		{#if page > 1}<a href={href(page - 1)} rel="prev" class="action mr-3">Previous</a>{/if}
		<ul class="flex items-center">
			{#each pageNumbers(page, pages) as number, index (number ?? `gap-${index}`)}
				<li>
					{#if number === null}
						<span class="px-1 text-ink-2" aria-hidden="true">…</span>
					{:else}
						<a
							href={href(number)}
							aria-label="Page {number}"
							aria-current={number === page ? 'page' : undefined}
							class="{step} aria-[current]:font-semibold aria-[current]:text-magenta"
							>{number.toLocaleString('en-US')}</a
						>
					{/if}
				</li>
			{/each}
		</ul>
		{#if page < pages}<a href={href(page + 1)} rel="next" class="action ml-3">Next</a>{/if}
	</nav>
{/if}
