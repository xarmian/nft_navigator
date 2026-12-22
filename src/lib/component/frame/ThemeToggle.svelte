<script lang="ts">
	import Icon from './Icon.svelte';

	let { labeled = false }: { labeled?: boolean } = $props();

	function toggle() {
		const dark = document.documentElement.classList.toggle('dark');
		try {
			localStorage.setItem('color-theme', dark ? 'dark' : 'light');
		} catch {
			// Storage can be blocked. The choice then lasts until the page is reloaded.
		}
	}
</script>

<!-- The theme is only known in the browser, so CSS picks which of the two labels is shown. -->
<button
	type="button"
	onclick={toggle}
	class="inline-flex h-11 min-w-[44px] items-center justify-center gap-2 text-ink hover:text-magenta"
>
	<span class="inline-flex items-center gap-2 dark:hidden">
		<Icon name="moon" />
		<span class={labeled ? '' : 'sr-only'}>Dark theme</span>
	</span>
	<span class="hidden items-center gap-2 dark:inline-flex">
		<Icon name="sun" />
		<span class={labeled ? '' : 'sr-only'}>Light theme</span>
	</span>
</button>
