<script lang="ts">
	import type { Snippet } from 'svelte';

	let { title, children }: { title: string; children?: Snippet } = $props();
</script>

<div role="status" class="py-6">
	<div class="wait mb-5 h-2 border border-ink" aria-hidden="true"></div>
	<p class="text-xl">{title}</p>
	{#if children}
		<div class="mt-1.5 text-ink-2">{@render children()}</div>
	{/if}
</div>

<style>
	.wait {
		background: repeating-linear-gradient(
			90deg,
			rgb(var(--ink)) 0 24px,
			rgb(var(--ground)) 24px 48px
		);
		animation: drift 1.6s linear infinite;
	}
	@keyframes drift {
		to {
			background-position-x: 48px;
		}
	}
</style>
