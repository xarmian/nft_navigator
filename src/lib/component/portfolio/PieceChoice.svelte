<script lang="ts">
	import type { Piece } from '$lib/market/piece';
	import Art from '$lib/component/piece/Art.svelte';

	type Props = { piece: Piece; checked: boolean; ontoggle: () => void };

	let { piece, checked, ontoggle }: Props = $props();
</script>

<label class="group block cursor-pointer">
	<span
		class="block aspect-square outline-offset-4 {checked
			? 'outline outline-2 outline-magenta'
			: ''}"
	>
		<Art image={piece.image} metadataURI={piece.metadataURI} width={480} />
	</span>
	<span class="flex min-h-[44px] items-start gap-2.5 pt-3 text-[0.9375rem] leading-5">
		<input type="checkbox" {checked} onchange={ontoggle} class="h-5 w-5 shrink-0 accent-magenta" />
		<span class="min-w-0">
			<span class="block truncate font-medium">{piece.name}</span>
			<span class="block truncate italic text-ink-2">{piece.collection}</span>
		</span>
	</span>
</label>
