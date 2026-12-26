import algosdk from 'algosdk';

// A transfer cannot be undone, so the recipient is never kept apart from the text in the field:
// the text either is an address, and then that is the recipient, or there is no recipient.

/** The address that a text in the field stands for, or '' while it is not a valid address. */
export function recipientOf(text: string | null | undefined): string {
	const address = (text ?? '').trim();
	if (!algosdk.isValidAddress(address)) return '';
	// The last character can be written in four ways. Everything uses the usual one.
	return algosdk.encodeAddress(algosdk.decodeAddress(address).publicKey);
}

/** What the field holds after an edit: a valid address as it is sent, any other text as typed. */
export function fieldText(text: string): string {
	return recipientOf(text) || text;
}

export type PasteResult =
	| { kind: 'text' }
	| { kind: 'fill'; addresses: string[] }
	| { kind: 'refuse'; message: string };

function withoutEmptyEnds(entries: string[]): string[] {
	const first = entries.findIndex((entry) => entry !== '');
	if (first === -1) return [];
	return entries.slice(first, entries.findLastIndex((entry) => entry !== '') + 1);
}

function looksLikeAddress(text: string): boolean {
	return /^[A-Z2-7]{50,}$/i.test(text);
}

function counted(count: number, one: string, many: string): string {
	return `${count} ${count === 1 ? one : many}`;
}

/**
 * Reads a paste. `room` is how many pieces there are from this field down, or null for a field with
 * one recipient. A list fills the fields in order, so one wrong entry refuses all of it: leaving
 * the entry out would give everybody after it another piece.
 */
export function readPaste(pasted: string, room: number | null): PasteResult {
	const lines = withoutEmptyEnds(pasted.split(/\r\n|\n|\r/).map((line) => line.trim()));
	if (lines.length === 0) return { kind: 'text' };

	let entries = lines;
	if (lines.length === 1) {
		// Two commas or tabs in a row have an empty entry between them. Spaces are only a gap.
		entries = withoutEmptyEnds(lines[0].split(/[,\t]/).flatMap((cell) => cell.trim().split(/\s+/)));
		const separated = /[,\t]/.test(lines[0]);
		if (!separated && !entries.some(looksLikeAddress)) return { kind: 'text' };
	}

	const addresses = entries.map(recipientOf);
	if (entries.length <= 1) {
		return addresses[0] ? { kind: 'fill', addresses } : { kind: 'text' };
	}
	if (room === null) {
		return { kind: 'refuse', message: 'Paste one address here. Nothing was changed.' };
	}

	const wrong = addresses.indexOf('');
	if (wrong !== -1) {
		const entry = entries[wrong];
		const start = entry.length > 12 ? `${entry.slice(0, 12)}…` : entry;
		const problem = entry
			? `Entry ${wrong + 1}, ${start}, is not a valid address.`
			: `Entry ${wrong + 1} is empty.`;
		return { kind: 'refuse', message: `${problem} Nothing was changed.` };
	}
	if (addresses.length > room) {
		return {
			kind: 'refuse',
			message: `The list has ${addresses.length} addresses, but there ${room === 1 ? 'is' : 'are'} only ${counted(room, 'piece', 'pieces')} from here down. Nothing was changed.`
		};
	}
	return { kind: 'fill', addresses };
}

export type Suggestion = { address: string; name: string };

/** Suggestions that can be chosen: a name service may answer with something that is no address. */
export function usableSuggestions(found: Suggestion[]): Suggestion[] {
	return found.flatMap(({ address, name }) => {
		const recipient = recipientOf(address);
		return recipient ? [{ address: recipient, name }] : [];
	});
}

/** An answer counts only for the text it was asked for. */
export function answerIsCurrent(
	asked: { id: number; text: string },
	now: { id: number; text: string }
): boolean {
	return asked.id === now.id && asked.text === now.text;
}

/** The address that Enter takes, or '' when there is nothing to choose. */
export function enterTakes(text: string, suggestions: Suggestion[], highlighted: number): string {
	const chosen = suggestions[highlighted];
	return recipientOf(chosen ? chosen.address : recipientOf(text) || suggestions[0]?.address);
}

/** The line under a field that has text but no recipient. Empty when there is nothing to say. */
export function fieldNote(text: string, search: 'idle' | 'searching' | 'answered', found: number) {
	const typed = text.trim();
	if (!typed || recipientOf(typed)) return '';
	if (search === 'searching') return 'Searching';
	if (looksLikeAddress(typed)) return 'This is not a full, valid address.';
	if (search === 'answered' && found === 0)
		return 'No wallet found. Try another name or a full address.';
	return 'Not chosen yet. Pick a wallet from the list or enter a full address.';
}

/** The position of the first destination that is not a valid address, or -1 when all are. */
export function firstWithoutAddress(destinations: (string | undefined)[]): number {
	return destinations.findIndex((destination) => !recipientOf(destination));
}

/** Leaves a piece out. When one is left, its text moves into the field for a single recipient. */
export function leaveOut(
	state: { separate: boolean; single: string; each: Record<string, string> },
	left: string[]
): { separate: boolean; single: string; each: Record<string, string> } {
	const each = Object.fromEntries(left.map((key) => [key, state.each[key] ?? '']));
	if (!state.separate || left.length !== 1) return { ...state, each };
	return { separate: false, single: each[left[0]], each: {} };
}

/** How many destinations of a send are the zero address, which nobody can open. */
export function lostCount(type: string, destinations: string[]): number {
	if (type !== 'send') return 0;
	const zero = algosdk.encodeAddress(new Uint8Array(32));
	return destinations.filter((destination) => recipientOf(destination) === zero).length;
}
