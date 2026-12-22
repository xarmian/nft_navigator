import { untrack } from 'svelte';
import { afterNavigate, goto } from '$app/navigation';

/**
 * The text in a search field whose filter lives in the address. The address follows after a pause
 * and without the spaces around the text, so it may only change the field when something other than
 * the typing changed it: a link, or going back.
 */
export function typedText(inAddress: () => string) {
	let value = $state(untrack(inAddress));
	/** The addresses this field is on its way to. A next one can start before the last is done. */
	const going = new Set<{ text: string }>();

	afterNavigate(({ type }) => {
		const text = inAddress();
		const own = type === 'goto' && [...going].some((one) => one.text === text);
		if (type === 'enter' || own) return;
		value = text;
	});

	return {
		get value() {
			return value;
		},
		set value(text: string) {
			value = text;
		},
		/** Opens the address that holds this text, without taking the field from who is typing. */
		async open(url: string, text: string) {
			const one = { text: text.trim() };
			going.add(one);
			await goto(url, { replaceState: true, keepFocus: true, noScroll: true }).catch(() => {});
			going.delete(one);
		}
	};
}
