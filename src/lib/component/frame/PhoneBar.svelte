<script lang="ts">
	import { page } from '$app/stores';
	import { PHONE_PLACES, isCurrent } from './navigation';
	import Icon from './Icon.svelte';
</script>

<nav
	aria-label="Main"
	class="fixed inset-x-0 bottom-0 z-30 border-t border-ink bg-ground pb-[env(safe-area-inset-bottom,0px)] lg:hidden"
>
	<ul class="mx-auto flex h-14 max-w-xl">
		{#each PHONE_PLACES as place (place.href)}
			<li class="flex-1">
				<a
					href={place.href}
					aria-current={isCurrent(place, $page.url.pathname) ? 'page' : undefined}
					class="flex h-full flex-col items-center justify-center gap-0.5 text-xs text-ink aria-[current]:font-semibold aria-[current]:text-magenta"
				>
					<Icon name={place.icon ?? ''} />
					{place.label}
				</a>
			</li>
		{/each}
	</ul>
</nav>
