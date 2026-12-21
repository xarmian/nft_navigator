<script lang="ts">
	import type { IPoll, NMessage } from '$lib/data/types';
	import { pollView, refusal } from '$lib/market/lounge';

	type Props = {
		message: NMessage;
		poll: IPoll;
		now: number;
		/** This wallet can vote in polls that are for holders only. */
		holder: boolean;
		signedIn: boolean;
	};

	let { message, poll, now, holder, signedIn }: Props = $props();

	// Shows a vote at once. The next answer of the server takes its place.
	let shown = $derived(poll);
	let sending = $state(false);
	let error = $state('');

	const view = $derived(pollView(shown, now));
	const voted = $derived(shown.voted === undefined ? null : Number(shown.voted));
	const canVote = $derived(
		voted === null && !view.ended && (holder || (signedIn && !!poll.publicVoting))
	);
	const end = new Intl.DateTimeFormat('en-US', {
		dateStyle: 'medium',
		timeStyle: 'short',
		timeZone: 'UTC'
	});
	const ends = $derived(Date.parse(poll.endTime));

	async function vote(index: number) {
		if (!canVote || sending) return;
		const before = shown;
		shown = {
			...shown,
			voted: index,
			votes: { ...shown.votes, [index]: (Number(shown.votes?.[index]) || 0) + 1 }
		};
		sending = true;
		error = '';
		try {
			const response = await fetch(`/api/lounge/${message.collectionId}/poll`, {
				method: 'POST',
				headers: { 'content-type': 'application/json', accept: 'application/json' },
				body: JSON.stringify({ messageId: message.id, vote: String(index) })
			});
			if (!response.ok) error = await refusal(response);
		} catch {
			error = 'Your vote was not sent. Try again in a moment.';
		}
		if (error) shown = before;
		sending = false;
	}
</script>

{#snippet answer(option: (typeof view.options)[number])}
	<span class="flex items-baseline justify-between gap-4">
		<span
			class="min-w-0 break-words {option.wins || option.index === voted ? 'font-semibold' : ''}"
		>
			{option.label}{#if option.index === voted}<span class="font-normal text-ink-2"
					>, your vote</span
				>{/if}{#if option.wins}<span class="font-normal text-ink-2">, most votes</span>{/if}</span
		>
		<span class="shrink-0 text-sm tabular-nums text-ink-2">
			{option.votes} ({Math.round(option.share * 100)}%)
		</span>
	</span>
	<span class="mt-1.5 block h-[7px] border border-ink bg-ground" aria-hidden="true">
		<span class="block h-full bg-ink" style:width="{option.share * 100}%"></span>
	</span>
{/snippet}

<div class="mt-3 max-w-xl bg-water px-4 pb-2 pt-3">
	<ul aria-label="Poll">
		{#each view.options as option (option.index)}
			<li>
				{#if canVote}
					<button
						type="button"
						onclick={() => vote(option.index)}
						class="block w-full py-2 text-left hover:text-magenta"
						><span class="sr-only">Vote for</span>{@render answer(option)}</button
					>
				{:else}
					<div class="py-2">{@render answer(option)}</div>
				{/if}
			</li>
		{/each}
	</ul>
	<p class="mt-1 pb-1 text-sm text-ink-2">
		{view.total === 1 ? '1 vote' : `${view.total} votes`}.
		{#if Number.isFinite(ends)}{view.ended ? 'Ended' : 'Open until'} {end.format(ends)} UTC.{/if}
		{poll.publicVoting ? 'Any signed-in wallet can vote.' : 'Holders can vote.'}
	</p>
	{#if error}<p role="alert" class="pb-1 text-bad">{error}</p>{/if}
</div>
