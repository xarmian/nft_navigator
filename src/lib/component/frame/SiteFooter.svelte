<script lang="ts">
	import { FOOTER_PLACES } from './navigation';
	import ThemeToggle from './ThemeToggle.svelte';
</script>

<footer class="bg-water pb-[var(--bottom-bar)]">
	<div class="neatline" aria-hidden="true"></div>
	<div class="frame flex flex-col gap-4 py-8 lg:flex-row lg:items-center lg:justify-between">
		<nav aria-label="More">
			<ul class="flex flex-wrap gap-x-7">
				{#each FOOTER_PLACES as place (place.href)}
					<li><a href={place.href} class="action">{place.label}</a></li>
				{/each}
				<li><a href="https://voi.network" rel="noopener" class="action">voi.network</a></li>
			</ul>
		</nav>
		<p class="text-sm text-ink-2">Unofficial, not affiliated with the Voi core team.</p>
		<div class="-ml-1 text-sm lg:hidden"><ThemeToggle labeled /></div>
	</div>
</footer>
