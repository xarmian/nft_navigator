<script lang="ts">
	import Markdown from 'svelte-markdown';
	import { readPost } from '$lib/utils/loungeText';
	import PostCode from './PostCode.svelte';
	import PostHeading from './PostHeading.svelte';
	import PostHtml from './PostHtml.svelte';
	import PostLink from './PostLink.svelte';
	import PostPicture from './PostPicture.svelte';

	let { source }: { source: string } = $props();

	const renderers = {
		code: PostCode,
		heading: PostHeading,
		html: PostHtml,
		image: PostPicture,
		link: PostLink
	};
	const parts = $derived(readPost(source));
</script>

<div class="words max-w-[68ch] [overflow-wrap:anywhere]">
	{#if parts}
		<!-- The types of this package only know class components. -->
		<Markdown source={parts as never} renderers={renderers as never} />
	{:else}
		<p class="whitespace-pre-line">{source}</p>
	{/if}
</div>

<style>
	.words :global(p + p),
	.words :global(* + ul),
	.words :global(* + ol),
	.words :global(* + pre),
	.words :global(* + blockquote),
	.words :global(* + table) {
		margin-top: 0.75rem;
	}
	.words :global(ul) {
		list-style: disc;
		padding-left: 1.25rem;
	}
	.words :global(ol) {
		list-style: decimal;
		padding-left: 1.5rem;
	}
	.words :global(blockquote) {
		border-left: 3px solid rgb(var(--rule));
		padding-left: 1rem;
		color: rgb(var(--ink-2));
	}
	.words :global(code) {
		background: rgb(var(--water));
		padding: 0.1em 0.3em;
		font-size: 0.9375em;
	}
	.words :global(pre) {
		overflow-x: auto;
		background: rgb(var(--water));
		padding: 0.75rem;
	}
	.words :global(pre code) {
		padding: 0;
	}
	.words :global(table) {
		display: block;
		overflow-x: auto;
	}
	.words :global(:is(th, td)) {
		border-bottom: 1px solid rgb(var(--rule));
		padding: 0.25rem 1rem 0.25rem 0;
		text-align: left;
	}
</style>
