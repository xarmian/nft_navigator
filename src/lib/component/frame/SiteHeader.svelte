<script lang="ts">
	import type { Snippet } from 'svelte';
	import { page } from '$app/stores';
	import Logo from '$lib/assets/android-chrome-192x192.png';
	import { HEADER_PLACES, YOU, isCurrent } from './navigation';
	import Icon from './Icon.svelte';
	import ThemeToggle from './ThemeToggle.svelte';

	let { wallet, onsearch }: { wallet: Snippet; onsearch: () => void } = $props();

	const link =
		'relative flex h-full items-center whitespace-nowrap px-1 text-[0.9375rem] text-ink hover:text-magenta aria-[current]:font-semibold aria-[current]:text-magenta';
</script>

<header class="sticky top-0 z-30 bg-ground">
	<div class="frame flex h-14 items-center gap-2 lg:h-[4.25rem] lg:gap-6">
		<a href="/" class="flex h-11 shrink-0 items-center gap-2.5 text-ink">
			<img src={Logo} width="32" height="32" alt="" class="h-8 w-8" />
			<span class="text-[1.0625rem] font-semibold leading-none tracking-tight max-[359px]:sr-only">
				NFT Navigator
			</span>
		</a>

		<nav aria-label="Main" class="ml-2 hidden h-full items-center gap-5 lg:flex xl:gap-7">
			{#each HEADER_PLACES as place (place.href)}
				<a
					href={place.href}
					aria-current={isCurrent(place, $page.url.pathname) ? 'page' : undefined}
					class={link}>{place.label}</a
				>
			{/each}
		</nav>

		<div class="ml-auto flex h-full items-center gap-1 lg:gap-3">
			<button
				type="button"
				onclick={onsearch}
				aria-label="Search"
				aria-haspopup="dialog"
				aria-keyshortcuts="/"
				class="flex h-11 min-w-[44px] items-center justify-center gap-2 text-ink hover:text-magenta lg:border lg:border-rule lg:px-3 lg:hover:border-magenta xl:w-52 xl:justify-start"
			>
				<Icon name="search" />
				<span class="hidden text-[0.9375rem] xl:inline">Search</span>
				<kbd class="ml-auto hidden font-sans text-sm text-ink-2 xl:inline" aria-hidden="true">/</kbd
				>
			</button>
			<a
				href={YOU.href}
				aria-current={isCurrent(YOU, $page.url.pathname) ? 'page' : undefined}
				class="{link} max-lg:hidden">Your pieces</a
			>
			{@render wallet()}
			<div class="hidden lg:block"><ThemeToggle /></div>
		</div>
	</div>
	<div class="neatline" aria-hidden="true"></div>
</header>
