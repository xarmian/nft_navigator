<script lang="ts">
	import { nextIpfsGatewayUrl } from '$lib/utils/ipfs';
	import { artSources } from './artSources';

	type Props = {
		image: string;
		metadataURI?: string;
		/** Pixels to ask for where the host can resize: twice the size it is drawn at. */
		width: number;
		/** Load at once instead of when scrolled near. */
		eager?: boolean;
		/** In rows and lists: centered, and no room for words in the empty state. */
		small?: boolean;
		/** Center the picture on a mat of pale water, for a slot larger than most art. */
		mat?: boolean;
		/** Center the picture in a slot of another shape. */
		center?: boolean;
		/** The piece this shows. The same piece on the next page grows out of this picture. */
		name?: string;
	};

	let {
		image,
		metadataURI = '',
		width,
		eager = false,
		small = false,
		mat = false,
		center = false,
		name
	}: Props = $props();

	const sources = $derived(artSources({ image, metadataURI }, width));
	let attempt = $state(0);
	let loaded = $state(false);
	const src = $derived(sources[attempt]);

	// A list can hand this slot a different piece.
	$effect.pre(() => {
		void sources;
		attempt = 0;
		loaded = false;
	});

	function failed(img: HTMLImageElement) {
		// The page-wide listener retries IPFS pictures, but only once it is attached. A picture that
		// failed while the page was still starting is retried here.
		const next = nextIpfsGatewayUrl(img.currentSrc || img.src);
		if (next) img.src = next;
		else attempt++;
	}

	// The picture may have loaded or failed before this code ran.
	function catchUp(img: HTMLImageElement) {
		if (!img.complete || !img.currentSrc) return;
		if (img.naturalWidth > 0) loaded = true;
		else failed(img);
	}
</script>

<!-- The caption or row next to the picture names it, so it has no text of its own. -->
<span class="relative block h-full w-full" data-piece={name}>
	{#if src}
		{#key src}
			<img
				{src}
				alt=""
				loading={eager ? 'eager' : 'lazy'}
				decoding="async"
				use:catchUp
				onload={() => (loaded = true)}
				onerror={(event) => failed(event.currentTarget as HTMLImageElement)}
				class="absolute inset-0 h-full w-full object-contain {small || mat || center
					? 'object-center'
					: 'object-left-bottom'}"
				class:bg-water={!loaded || mat}
			/>
		{/key}
	{:else}
		<!-- Charts leave a dashed limit around water nobody has surveyed. -->
		<span
			class="flex h-full w-full items-end border border-dashed border-ink-2 bg-water p-3 text-left text-sm text-ink-2"
		>
			{#if !small}No picture available{/if}
		</span>
	{/if}
</span>
