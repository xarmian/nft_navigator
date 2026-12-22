import { untrack } from 'svelte';

/**
 * The answer to the newest request. It stays while the next request for the same subject runs, and
 * is dropped at once when the subject changes. Undefined means no answer yet.
 */
export function latest<T>(subject: () => string, request: () => Promise<T> | undefined) {
	let value = $state.raw<T>();
	let shown: string | undefined;
	let run = 0;

	$effect.pre(() => {
		const next = subject();
		const answer = request();
		untrack(() => {
			if (shown !== next) value = undefined;
			shown = next;
			const id = ++run;
			answer?.then((result) => {
				if (id === run) value = result;
			});
		});
	});

	return {
		get value() {
			return value;
		}
	};
}
