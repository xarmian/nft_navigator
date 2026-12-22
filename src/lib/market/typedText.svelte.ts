import { untrack } from 'svelte';
import { afterNavigate } from '$app/navigation';

/**
 * The text in a search field whose filter lives in the address. The address follows after a pause
 * and without the spaces around the text, so it may only change the field when something other than
 * the typing changed it: a link, or going back.
 */
export function typedText(inAddress: () => string) {
	let value = $state(untrack(inAddress));
	let sent = '';

	afterNavigate(({ type }) => {
		const text = inAddress();
		if (type === 'enter' || (type === 'goto' && text === sent)) return;
		value = text;
	});

	return {
		get value() {
			return value;
		},
		set value(text: string) {
			value = text;
		},
		/** Call with the text that is about to go into the address. */
		send(text: string) {
			sent = text.trim();
		}
	};
}
