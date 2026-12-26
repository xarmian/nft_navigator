<script module lang="ts">
	const TYPING_PAUSE = 250;
	let fields = 0;
</script>

<script lang="ts">
	/*
        The field for a recipient in the send dialog. It holds only its text, which the dialog owns: a text that is a valid address is the recipient, and any other text is none (see recipients.ts). Choosing a suggestion puts its address into the field, so the field always shows what was chosen.

        In an empty field it offers the connected wallets. For other text it searches enVoi names, or looks up the addresses of a name with ".algo".
    */

	import { getAddressesForNFD } from '$lib/utils/nfd';
	import { onDestroy, onMount, tick } from 'svelte';
	import { connectedWallets } from '$lib/wallet';
	import { searchEnvoi } from '$lib/utils/envoi';
	import {
		answerIsCurrent,
		enterTakes,
		fieldNote,
		fieldText,
		readPaste,
		recipientOf,
		usableSuggestions,
		type Suggestion
	} from '$lib/utils/recipients';

	export let value: string = '';
	/** Every edit and every choice, with all the text that the field holds from now on. */
	export let onChange: (text: string) => void;
	/** How many pieces a pasted list may fill, from this field down. Null for one recipient. */
	export let room: number | null = null;
	export let onPasteAddresses: (addresses: string[]) => void = () => {};
	/** Why the last paste into this field was refused. The dialog drops it with the next change. */
	export let pasteError: string = '';
	export let onPasteError: (message: string) => void;

	const id = `wallet-field-${++fields}`;
	let componentElement: HTMLDivElement;
	let inputElement: HTMLInputElement;
	let suggestions: Suggestion[] = [];
	let connected = false; // the suggestions are the connected wallets
	let selectedAddressIndex = -1;
	let search: 'idle' | 'searching' | 'answered' = 'idle';
	let request = 0;
	let timer: ReturnType<typeof setTimeout> | undefined;

	let known = value;
	$: if (value !== known) {
		// The dialog changed the text, for example with a list that was pasted in another field.
		known = value;
		close();
	}
	$: note = fieldNote(value, search, suggestions.length);

	/** Takes the suggestions away, and with them any answer that is still on its way. */
	function close() {
		clearTimeout(timer);
		request += 1;
		suggestions = [];
		connected = false;
		selectedAddressIndex = -1;
		search = 'idle';
	}

	function setText(text: string) {
		close();
		known = fieldText(text);
		// The dialog may hold this text already, and then nothing else would write it into the field.
		if (inputElement.value !== known) inputElement.value = known;
		onChange(known);
	}

	function handleInput() {
		setText(inputElement.value);
		startSearch();
	}

	function startSearch() {
		const text = known;
		const pattern = text.trim();
		if (pattern.length < 2 || recipientOf(text)) return;
		close();
		const asked = { id: request, text };
		search = 'searching';
		timer = setTimeout(async () => {
			let found: Suggestion[] = [];
			try {
				found = pattern.includes('.algo')
					? (await getAddressesForNFD(pattern)).map((address) => ({ address, name: pattern }))
					: await searchEnvoi(pattern);
			} catch {
				// An answer that cannot be read has no suggestions.
			}
			if (!answerIsCurrent(asked, { id: request, text: known })) return;
			suggestions = usableSuggestions(found);
			search = 'answered';
		}, TYPING_PAUSE);
	}

	/** Shows what there is to choose for the text as it is, without changing it. */
	function offer() {
		if (suggestions.length > 0 || search !== 'idle') return;
		if (known.trim()) {
			startSearch();
			return;
		}
		const addresses = [...new Set($connectedWallets.map((wallet) => wallet.address))];
		suggestions = usableSuggestions(
			addresses.map((address) => ({ address, name: 'Connected wallet' }))
		);
		connected = true;
	}

	function choose(address: string) {
		if (address) setText(address);
	}

	function handleClickOutside(event: MouseEvent) {
		if (!componentElement.contains(event.target as Node)) close();
	}

	async function handleKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			close();
		} else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
			event.preventDefault();
			if (suggestions.length === 0) {
				offer();
				return;
			}
			selectedAddressIndex =
				event.key === 'ArrowUp'
					? Math.max(0, selectedAddressIndex - 1)
					: Math.min(suggestions.length - 1, selectedAddressIndex + 1);
			await tick();
			document
				.getElementById(`${id}-option-${selectedAddressIndex}`)
				?.scrollIntoView({ block: 'nearest' });
		} else if (event.key === 'Enter') {
			event.preventDefault();
			choose(enterTakes(known, suggestions, selectedAddressIndex));
		}
	}

	function handlePaste(event: ClipboardEvent) {
		const paste = readPaste(event.clipboardData?.getData('text') ?? '', room);
		if (paste.kind === 'text') return;
		event.preventDefault();
		if (paste.kind === 'refuse') {
			onPasteError(paste.message);
		} else if (paste.addresses.length === 1) {
			setText(paste.addresses[0]);
		} else {
			close();
			onPasteAddresses(paste.addresses);
		}
	}

	onMount(() => {
		// The dialog keeps clicks to itself, so listen before they get there.
		document.addEventListener('click', handleClickOutside, { capture: true });
		return () => document.removeEventListener('click', handleClickOutside, { capture: true });
	});

	onDestroy(close);
</script>

<div class="relative" bind:this={componentElement}>
	<div class="flex border bg-ground {pasteError ? 'border-bad' : 'border-ink-2 hover:border-ink'}">
		<input
			type="text"
			bind:this={inputElement}
			{value}
			on:input={handleInput}
			on:click={offer}
			on:keydown={handleKeydown}
			on:paste={handlePaste}
			class="h-11 min-w-0 flex-1 rounded-none border-0 bg-transparent px-3 text-base text-ink placeholder:text-ink-2 focus:ring-0"
			placeholder="Address or enVoi name"
			aria-label="Wallet address or enVoi name"
			role="combobox"
			aria-autocomplete="list"
			aria-expanded={suggestions.length > 0}
			aria-controls="{id}-results"
			aria-activedescendant={selectedAddressIndex >= 0
				? `${id}-option-${selectedAddressIndex}`
				: undefined}
			aria-describedby="{id}-note"
			autocomplete="off"
			autocapitalize="off"
			spellcheck="false"
		/>
		{#if value}
			<button
				type="button"
				on:click={() => setText('')}
				class="h-11 shrink-0 px-3 text-sm text-ink underline underline-offset-4 hover:text-magenta"
				>Clear</button
			>
		{/if}
	</div>

	<!-- In the flow, so a long list scrolls with the dialog instead of being cut off by it. -->
	{#if suggestions.length > 0}
		<ul
			id="{id}-results"
			role="listbox"
			aria-label="Wallets"
			class="max-h-64 overflow-y-auto overscroll-contain border border-t-0 border-ink-2"
		>
			{#each suggestions as wallet, index}
				<li role="presentation" class="border-b border-rule last:border-b-0">
					<button
						type="button"
						role="option"
						id="{id}-option-{index}"
						aria-selected={index === selectedAddressIndex}
						on:mouseover={() => (selectedAddressIndex = index)}
						on:focus={() => (selectedAddressIndex = index)}
						on:click={() => choose(wallet.address)}
						class="block min-h-[52px] w-full border-l-4 border-transparent px-3 py-2 text-left aria-selected:border-magenta aria-selected:bg-water"
					>
						{#if connected}
							<span class="block text-sm text-ink-2">{wallet.name}</span>
							<span class="block truncate">{wallet.address}</span>
						{:else}
							<span class="block truncate font-medium">{wallet.name}</span>
							<span class="block truncate text-sm text-ink-2">{wallet.address}</span>
						{/if}
					</button>
				</li>
			{/each}
		</ul>
	{/if}
	<div id="{id}-note" role="status" class="text-sm text-ink-2">
		{#if search === 'searching'}
			<p class="flex min-h-[52px] items-center border border-t-0 border-ink-2 px-3">{note}</p>
		{:else if note}
			<p class="mt-1.5">{note}</p>
		{/if}
	</div>
	<div role="alert" class="text-sm text-bad">
		{#if pasteError}<p class="mt-1.5 break-words">{pasteError}</p>{/if}
	</div>
</div>
