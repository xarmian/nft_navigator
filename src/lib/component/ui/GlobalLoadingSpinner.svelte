<script lang="ts">
	import { isLoading } from '../../../stores/loading';
</script>

<!-- A line across the top while the next page loads. The current page stays usable. -->
<div role="status">
	{#if $isLoading}
		<span class="sr-only">Loading</span>
		<div class="progress" aria-hidden="true"></div>
	{/if}
</div>

<style>
	.progress {
		position: fixed;
		inset: 0 0 auto;
		z-index: 60;
		height: 3px;
		background: rgb(var(--ink));
		transform-origin: left;
		/* Wait a moment, so quick loads show nothing. */
		animation: advance 6s cubic-bezier(0.1, 0.7, 0.3, 1) 0.15s both;
	}

	@keyframes advance {
		from {
			transform: scaleX(0);
		}
		to {
			transform: scaleX(0.92);
		}
	}
</style>
