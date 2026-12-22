<script lang="ts">
	import { readNames } from '$lib/market/draw';

	type Props = { text: string; locked: boolean };

	let { text = $bindable(), locked }: Props = $props();

	const count = $derived(readNames(text).length);
</script>

<label class="block">
	<span class="mb-1.5 block text-sm">Names, one on each line</span>
	<textarea
		bind:value={text}
		readonly={locked}
		rows="10"
		autocomplete="off"
		autocapitalize="off"
		spellcheck="false"
		class="field h-auto py-2 read-only:text-ink-2 max-lg:h-40"
	></textarea>
</label>
<p class="mt-1 text-sm text-ink-2">
	{count === 1 ? '1 name' : `${count.toLocaleString('en-US')} names`}. A name that is there twice
	has two chances.
</p>
