<script lang="ts">
	import Markdown from 'svelte-markdown';
	import { readPost } from '$lib/utils/loungeText';
	import LoungeCode from './LoungeCode.svelte';
	import LoungeHtml from './LoungeHtml.svelte';
	import LoungeImage from './LoungeImage.svelte';
	import LoungeLink from './LoungeLink.svelte';

	let { source }: { source: string } = $props();

	const renderers = {
		code: LoungeCode,
		html: LoungeHtml,
		image: LoungeImage,
		link: LoungeLink
	};
	const parts = $derived(readPost(source));
</script>

{#if parts}
	<!-- The types of this package only know class components. -->
	<Markdown source={parts as never} renderers={renderers as never} />
{:else}
	<p class="whitespace-pre-line break-words">{source}</p>
{/if}
