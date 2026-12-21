<script lang="ts">
	import type { NComment, NMessage } from '$lib/data/types';
	import { REACTION_NAMES, REACTIONS, refusal } from '$lib/market/lounge';

	type Props = { message: NMessage; comment?: NComment; canReact: boolean };

	let { message, comment, canReact }: Props = $props();

	const saved = $derived.by(() => {
		const counts = (comment ?? message).reactions_json ?? {};
		const own = comment ? comment.mcr : message.mr?.filter((entry) => !entry.comments_id);
		return {
			counts: REACTIONS.map((_, index) => Math.max(0, Number(counts[index]) || 0)),
			mine: new Set((own ?? []).map((entry) => Number(entry.reaction)))
		};
	});
	// Shows a click at once. The next answer of the server takes its place.
	let shown = $derived(saved);
	let busy = $state(false);
	let error = $state('');

	async function toggle(index: number) {
		if (busy) return;
		const before = shown;
		const off = before.mine.has(index);
		const mine = new Set(before.mine);
		if (off) mine.delete(index);
		else mine.add(index);
		shown = {
			mine,
			counts: before.counts.map((count, i) =>
				i === index ? Math.max(0, count + (off ? -1 : 1)) : count
			)
		};
		busy = true;
		error = '';
		try {
			const response = await fetch(`/api/lounge/${message.collectionId}/reaction`, {
				method: 'POST',
				headers: { 'content-type': 'application/json', accept: 'application/json' },
				body: JSON.stringify({
					messageId: message.id,
					commentId: comment?.id || 0,
					reaction: index
				})
			});
			if (!response.ok) error = await refusal(response);
		} catch {
			error = 'Your reaction was not sent. Try again in a moment.';
		}
		if (error) shown = before;
		busy = false;
	}
</script>

{#if canReact || shown.counts.some(Boolean)}
	<ul class="-ml-2 flex flex-wrap" aria-label="Reactions">
		{#each REACTIONS as reaction, index (reaction)}
			{@const count = shown.counts[index]}
			{#if canReact}
				<li>
					<button
						type="button"
						aria-pressed={shown.mine.has(index)}
						aria-label="{REACTION_NAMES[index]}{count ? `, ${count}` : ''}"
						onclick={() => toggle(index)}
						class="flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 border-b-2 border-transparent px-2 hover:bg-water aria-pressed:border-magenta aria-pressed:font-semibold aria-pressed:text-magenta"
					>
						<span aria-hidden="true">{reaction}</span>
						{#if count}<span class="text-sm tabular-nums">{count}</span>{/if}
					</button>
				</li>
			{:else if count}
				<li class="flex min-h-[44px] items-center gap-1.5 px-2">
					<span role="img" aria-label={REACTION_NAMES[index]}>{reaction}</span>
					<span class="text-sm tabular-nums">{count}</span>
				</li>
			{/if}
		{/each}
	</ul>
{/if}
{#if error}<p role="alert" class="py-1 text-bad">{error}</p>{/if}
