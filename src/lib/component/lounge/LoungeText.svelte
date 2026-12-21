<script lang="ts">
	import Markdown from 'svelte-markdown';
	import LoungeHtml from './LoungeHtml.svelte';
	import LoungeImage from './LoungeImage.svelte';
	import LoungeLink from './LoungeLink.svelte';

	let { source }: { source: string } = $props();

	const renderers = { html: LoungeHtml, image: LoungeImage, link: LoungeLink };
</script>

<!-- The types of this package only know class components. -->
<Markdown {source} renderers={renderers as never} />
