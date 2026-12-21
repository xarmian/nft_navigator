<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { supabaseImageUrl } from '$lib/data/constants';
	import type { NMessage } from '$lib/data/types';
	import { refusal } from '$lib/market/lounge';
	import { readPoll } from '$lib/utils/loungeText';
	import { shortAddress } from '$lib/market/piece';
	import { when } from '$lib/market/when';
	import Art from '$lib/component/piece/Art.svelte';
	import { PRIMARY } from '$lib/component/token/buttons';
	import ImageModal from '$lib/component/ui/ImageModal.svelte';
	import EmojiButton from './EmojiButton.svelte';
	import Poll from './Poll.svelte';
	import PostWords from './PostWords.svelte';
	import Reactions from './Reactions.svelte';

	export type People = Record<string, { name: string; avatar: string }>;

	type Props = {
		message: NMessage;
		people: People;
		now: number;
		/** The signed-in wallet holds a piece of this collection. */
		canAnswer: boolean;
		signedIn: boolean;
		/** The name of the collection, in a feed of several. */
		place?: string;
	};

	let { message, people, now, canAnswer, signedIn, place }: Props = $props();

	let answering = $state(false);
	let text = $state('');
	let sending = $state(false);
	let error = $state('');
	let field = $state<HTMLTextAreaElement>();
	let picture = $state('');
	let pictureOpen = $state(false);

	const poll = $derived(readPoll(message.poll));
	const seconds = (time: string) => Date.parse(time) / 1000;

	$effect(() => {
		if (answering) field?.focus();
	});

	async function send(event: SubmitEvent) {
		event.preventDefault();
		if (sending || !text.trim()) return;
		sending = true;
		error = '';
		try {
			const response = await fetch('?/postComment', {
				method: 'POST',
				headers: { accept: 'application/json' },
				body: new URLSearchParams({ messageId: String(message.id), comment: text })
			});
			if (response.ok) {
				text = '';
				answering = false;
				await invalidateAll();
			} else error = await refusal(response);
		} catch {
			error = 'Your reply was not sent. Try again in a moment.';
		}
		sending = false;
	}
</script>

{#snippet author(address: string, time: string, link?: string)}
	{@const at = seconds(time)}
	<a
		href="/portfolio/{address}"
		title={address}
		class="font-medium hover:text-magenta hover:underline"
		>{people[address]?.name || shortAddress(address)}</a
	>
	{#if Number.isFinite(at)}
		<span class="text-sm text-ink-2">
			{#if link}
				<a href={link} class="inline-block py-1 hover:text-magenta hover:underline"
					><time datetime={new Date(at * 1000).toISOString()}>{when(at, now)}</time></a
				>
			{:else}
				<time datetime={new Date(at * 1000).toISOString()}>{when(at, now)}</time>
			{/if}
		</span>
	{/if}
{/snippet}

{#snippet face(address: string, size: string)}
	<a href="/portfolio/{address}" tabindex="-1" aria-hidden="true" class="shrink-0 {size}">
		{#if people[address]?.avatar}
			<Art image={people[address].avatar} width={96} small />
		{:else}
			<span
				class="flex h-full w-full items-center justify-center border border-rule bg-water text-sm text-ink-2"
				>{(people[address]?.name || address).slice(0, 2)}</span
			>
		{/if}
	</a>
{/snippet}

<article class="flex gap-3 border-b border-rule py-5 sm:gap-4" aria-label="Post">
	{@render face(message.walletId, 'h-10 w-10 sm:h-12 sm:w-12')}
	<div class="min-w-0 flex-1">
		<p class="flex flex-wrap items-baseline gap-x-3">
			{@render author(
				message.walletId,
				message.timestamp,
				`/lounge/${message.collectionId}/${message.id}`
			)}
			{#if place}
				<a
					href="/lounge/{message.collectionId}"
					class="italic text-ink-2 hover:text-magenta hover:underline">{place}</a
				>
			{/if}
			{#if message.private}<span class="border border-ink px-1.5 text-sm">Private</span>{/if}
		</p>
		{#if message.message}
			<div class="mt-1"><PostWords source={message.message} /></div>
		{/if}
		{#if message.images?.length}
			<ul class="mt-3 flex flex-wrap gap-3">
				{#each message.images as image, index (image)}
					<li>
						<button
							type="button"
							class="block cursor-zoom-in"
							aria-label="Open picture {index + 1} of {message.images.length}"
							onclick={() => {
								picture = `${supabaseImageUrl}/${image}`;
								pictureOpen = true;
							}}
						>
							<img
								src="{supabaseImageUrl}/{image}"
								alt=""
								loading="lazy"
								class="max-h-56 min-h-[44px] w-auto min-w-[44px] max-w-full"
							/>
						</button>
					</li>
				{/each}
			</ul>
		{/if}
		{#if poll}
			<Poll {message} {poll} {now} holder={canAnswer} {signedIn} />
		{/if}

		<div class="mt-1 flex flex-wrap items-center gap-x-5">
			<Reactions {message} canReact={canAnswer} />
			{#if canAnswer && !answering}
				<button type="button" class="action" onclick={() => (answering = true)}>Reply</button>
			{/if}
		</div>

		{#if message.comments?.length}
			<ol class="mt-2 border-l border-rule pl-4" aria-label="Replies">
				{#each message.comments as comment (comment.id)}
					<li class="flex gap-3 py-2.5">
						{@render face(comment.walletId, 'h-8 w-8')}
						<div class="min-w-0 flex-1">
							<p class="flex flex-wrap items-baseline gap-x-3">
								{@render author(comment.walletId, comment.timestamp)}
							</p>
							<PostWords source={comment.comment} />
							<!-- Six buttons need the room next to the picture on a phone. -->
							<div class="max-sm:-ml-11">
								<Reactions {message} {comment} canReact={canAnswer} />
							</div>
						</div>
					</li>
				{/each}
			</ol>
		{/if}

		{#if canAnswer && answering}
			<form class="mt-3 max-w-xl" onsubmit={send}>
				<label class="block">
					<span class="mb-1.5 block text-sm">Your reply</span>
					<textarea
						bind:this={field}
						bind:value={text}
						rows="3"
						readonly={sending}
						class="field h-auto py-2"
					></textarea>
				</label>
				{#if error}<p role="alert" class="mt-1 text-bad">{error}</p>{/if}
				<div class="mt-2 flex flex-wrap items-center gap-x-5">
					<button type="submit" class={PRIMARY} disabled={sending || !text.trim()}
						>{sending ? 'Sending' : 'Send reply'}</button
					>
					<EmojiButton bind:value={text} {field} />
					<button type="button" class="action" onclick={() => (answering = false)}>Cancel</button>
				</div>
			</form>
		{/if}
	</div>
</article>

{#if picture}
	<ImageModal bind:showModal={pictureOpen} imageUrl={picture} altText="Picture in the post" />
{/if}
