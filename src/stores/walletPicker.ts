import { writable } from 'svelte/store';

/** Incremented each time a component asks the site layout to open the wallet picker. */
export const walletPickerRequest = writable(0);

/** Ask the site layout to open the wallet picker. */
export function requestWalletPicker(): void {
	walletPickerRequest.update((n) => n + 1);
}
