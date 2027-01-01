<script lang="ts">
	import { onDestroy } from 'svelte';
	import { SvelteMap } from 'svelte/reactivity';
	import { invalidateAll } from '$app/navigation';
	import {
		draftError,
		draftPoll,
		MAX_IMAGES,
		PICTURES_REFUSED,
		picturesError,
		refusal,
		type Draft
	} from '$lib/market/lounge';
	import { PRIMARY, SECONDARY } from '$lib/component/token/buttons';
	import EmojiButton from './EmojiButton.svelte';

	type Props = {
		contractId: number;
		name: string;
		/** The reader looks at private posts, so a new one starts out private. */
		startPrivate: boolean;
	};

	let { contractId, name, startPrivate }: Props = $props();

	let open = $state(false);
	let text = $state('');
	let isPrivate = $state(false);
	let files = $state.raw<File[]>([]);
	let poll = $state<Draft['poll']>(null);
	let sending = $state(false);
	let dropping = $state(false);
	let error = $state('');
	let field = $state<HTMLTextAreaElement>();
	let chooser = $state<HTMLInputElement>();

	const previews = new SvelteMap<File, string>();
	const draft = $derived<Draft>({ text, images: files.length, poll, isPrivate });
	const refused = $derived(picturesError(isPrivate, files.length));
	const sameFile = (a: File, b: File) =>
		a.name === b.name && a.size === b.size && a.lastModified === b.lastModified;

	function start() {
		isPrivate = startPrivate;
		open = true;
	}

	$effect(() => {
		if (open) field?.focus();
	});

	/** A day from now, in the form the field takes. */
	function tomorrow(): string {
		const time = new Date(Date.now() + 24 * 60 * 60 * 1000);
		return new Date(time.getTime() - time.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
	}

	function add(chosen: ArrayLike<File> & Iterable<File>) {
		error = '';
		if (isPrivate) {
			// With pictures in the draft, the same text already stands below the choice.
			if (!refused) error = picturesError(isPrivate, chosen.length) ?? '';
			return;
		}
		const next = [...files];
		for (const file of chosen) {
			if (!file.type.startsWith('image/')) error = 'Only pictures can be added.';
			else if (next.some((entry) => sameFile(entry, file))) error = `${file.name} is already here.`;
			else if (next.length >= MAX_IMAGES) error = `A post can have ${MAX_IMAGES} pictures.`;
			else {
				next.push(file);
				previews.set(file, URL.createObjectURL(file));
			}
		}
		files = next;
	}

	function forget(file: File) {
		URL.revokeObjectURL(previews.get(file) ?? '');
		previews.delete(file);
	}

	function remove(file: File) {
		files = files.filter((entry) => entry !== file);
		forget(file);
	}

	function clear() {
		files.forEach(forget);
		files = [];
		text = '';
		poll = null;
		error = '';
		open = false;
	}

	onDestroy(() => files.forEach(forget));

	async function send(event: SubmitEvent) {
		event.preventDefault();
		if (sending) return;
		error = draftError(draft, Date.now()) ?? '';
		if (error) return;
		sending = true;
		const asked = draftPoll(draft);
		const body = new FormData();
		body.set('cid', String(contractId));
		body.set('message', text);
		body.set('privacy', isPrivate ? 'Private' : 'Public');
		body.set('poll', asked ? JSON.stringify(asked) : '');
		for (const file of files) body.append('image', file);
		try {
			const response = await fetch('?/postMessage', {
				method: 'POST',
				headers: { accept: 'application/json' },
				body
			});
			if (response.ok) {
				clear();
				await invalidateAll();
			} else error = await refusal(response);
		} catch {
			error = 'Your post was not sent. Try again in a moment.';
		}
		sending = false;
	}
</script>

{#if !open}
	<button type="button" class={PRIMARY} onclick={start}>Write a post</button>
{:else}
	<form
		onsubmit={send}
		aria-label="New post"
		class="border bg-water p-4 sm:p-6 {dropping ? 'border-dashed border-magenta' : 'border-ink'}"
		ondragover={(event) => {
			if (!event.dataTransfer?.types.includes('Files')) return;
			event.preventDefault();
			dropping = true;
		}}
		ondragleave={(event) => {
			if (!event.currentTarget.contains(event.relatedTarget as Node | null)) dropping = false;
		}}
		ondrop={(event) => {
			event.preventDefault();
			dropping = false;
			add(event.dataTransfer?.files ?? []);
		}}
	>
		<label class="block">
			<span class="mb-1.5 block text-sm">{poll ? 'Question' : 'Your post'}</span>
			<textarea
				bind:this={field}
				bind:value={text}
				rows="5"
				readonly={sending}
				class="field h-auto py-2"
				onpaste={(event) => {
					const pasted = [...(event.clipboardData?.files ?? [])];
					if (!pasted.length) return;
					event.preventDefault();
					add(pasted);
				}}
			></textarea>
		</label>

		{#if files.length}
			<ul class="mt-3 flex flex-wrap gap-4">
				{#each files as file, index (file)}
					<li>
						<img
							src={previews.get(file)}
							alt=""
							class="h-28 w-28 object-contain object-left-bottom"
						/>
						<button
							type="button"
							class="action"
							aria-label="Remove picture {index + 1}"
							onclick={() => remove(file)}>Remove</button
						>
					</li>
				{/each}
			</ul>
		{/if}

		<div class="flex flex-wrap items-center gap-x-6">
			<EmojiButton bind:value={text} {field} />
			{#if !isPrivate && files.length < MAX_IMAGES}
				<button type="button" class="action" onclick={() => chooser?.click()}>Add a picture</button>
			{/if}
			<button
				type="button"
				class="action"
				onclick={() => (poll = poll ? null : { options: ['', ''], end: tomorrow(), anyone: false })}
				>{poll ? 'Remove the poll' : 'Add a poll'}</button
			>
			<input
				bind:this={chooser}
				type="file"
				accept="image/*"
				multiple
				hidden
				onchange={(event) => {
					add(event.currentTarget.files ?? []);
					event.currentTarget.value = '';
				}}
			/>
		</div>

		{#if poll}
			<fieldset class="mt-2 border-t border-ink pt-3">
				<legend class="sr-only">Poll</legend>
				<div class="grid gap-3 sm:grid-cols-2">
					{#each poll.options as _, index (index)}
						<div class="flex items-end gap-3">
							<label class="block min-w-0 flex-1">
								<span class="mb-1.5 block text-sm">Answer {index + 1}</span>
								<input bind:value={poll.options[index]} autocomplete="off" class="field" />
							</label>
							{#if index > 1}
								<button
									type="button"
									class="action"
									aria-label="Remove answer {index + 1}"
									onclick={() => poll?.options.splice(index, 1)}>Remove</button
								>
							{/if}
						</div>
					{/each}
				</div>
				<button type="button" class="action" onclick={() => poll?.options.push('')}
					>Add an answer</button
				>
				<div class="mt-1 flex flex-wrap items-end gap-x-6 gap-y-2">
					<label class="block">
						<span class="mb-1.5 block text-sm">Ends, in your time</span>
						<input type="datetime-local" bind:value={poll.end} class="field" />
					</label>
					{#if !isPrivate}
						<label class="flex min-h-[44px] items-center gap-2.5">
							<input
								type="checkbox"
								bind:checked={poll.anyone}
								class="h-5 w-5 shrink-0 accent-magenta"
							/>
							Wallets that hold nothing here can vote too
						</label>
					{/if}
				</div>
			</fieldset>
		{/if}

		<fieldset class="mt-3 border-t border-rule pt-3">
			<legend class="float-left mr-6 flex min-h-[44px] items-center">Who can read it</legend>
			<div class="flex flex-wrap gap-x-6">
				{#each [{ value: false, label: 'Everybody' }, { value: true, label: `Holders of ${name}` }] as choice (choice.label)}
					<label class="flex min-h-[44px] items-center gap-2.5">
						<input
							type="radio"
							name="privacy"
							value={choice.value}
							bind:group={isPrivate}
							onchange={() => {
								if (error === PICTURES_REFUSED) error = '';
							}}
							class="h-5 w-5 shrink-0 accent-magenta"
						/>
						{choice.label}
					</label>
				{/each}
			</div>
		</fieldset>

		{#if refused}
			<p role="alert" class="mt-2 text-bad">{refused}</p>
		{:else if isPrivate && error !== PICTURES_REFUSED}
			<p class="mt-1 text-sm text-ink-2">Posts for holders can't have pictures.</p>
		{/if}
		{#if error}<p role="alert" class="mt-2 text-bad">{error}</p>{/if}
		<div class="mt-3 flex flex-wrap gap-3">
			<button type="submit" class={PRIMARY} disabled={sending || !!refused}
				>{sending ? 'Posting' : isPrivate ? 'Post to holders' : 'Post'}</button
			>
			<button type="button" class={SECONDARY} disabled={sending} onclick={clear}>Discard</button>
		</div>
	</form>
{/if}
