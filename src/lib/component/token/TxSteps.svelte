<script lang="ts">
	let { steps, current }: { steps: string[]; current: number } = $props();
</script>

<!-- Where the transaction is, on the same scale bar the rest of the site uses. -->
<ol class="mb-5 grid auto-cols-fr grid-flow-col">
	{#each steps as step, index (step)}
		<li
			aria-current={index === current ? 'step' : undefined}
			class="group min-w-0 pt-2 text-sm text-ink-2 aria-[current]:font-semibold aria-[current]:text-ink"
		>
			<span
				class="mb-1.5 block h-2 border-y border-ink {index > 0 ? '' : 'border-l'} border-r {index <=
				current
					? 'bg-ink'
					: ''}"
				aria-hidden="true"
			></span>
			{step}
		</li>
	{/each}
</ol>
