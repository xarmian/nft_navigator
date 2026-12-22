import type { EnvoiSearchResult } from '$lib/utils/envoi';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { usableSearchResults } from '../utils/envoiResults.ts';

const NAME_TIMEOUT = 5000;

/** Wallets whose enVoi name matches. A lookup that failed is an error, not an empty list. */
export async function findNames(
	fetch: typeof globalThis.fetch,
	pattern: string
): Promise<EnvoiSearchResult[]> {
	const response = await fetch(
		`https://api.envoi.sh/api/search?pattern=${encodeURIComponent(pattern)}`,
		{ signal: AbortSignal.timeout(NAME_TIMEOUT) }
	);
	if (!response.ok) throw new Error(`The name search answered ${response.status}.`);
	const { results } = await response.json();
	if (!Array.isArray(results)) throw new Error('The name search gave no list.');
	return usableSearchResults(results);
}

export type SearchResults<C, W> = {
	query: string;
	collections: C[];
	wallets: W[];
	/** True when a lookup could not be completed, so an empty list proves nothing. */
	failed: boolean;
	/** False while the wallets are still being looked up. */
	done: boolean;
};

export function isAddress(query: string): boolean {
	return /^[A-Z2-7]{58}$/.test(query.trim().toUpperCase());
}

/**
 * Runs both lookups for each query and reports only the answer to the latest one. A slow answer to
 * an earlier query is dropped, and so is anything that arrives after `cancel`.
 */
export function createSearch<C, W>({
	findCollections,
	findWallets,
	onResults
}: {
	findCollections: (query: string) => Promise<C[]>;
	findWallets: (query: string) => Promise<W[]>;
	onResults: (results: SearchResults<C, W>) => void;
}) {
	let latest = 0;
	return {
		async run(query: string): Promise<void> {
			const id = ++latest;
			const names = findCollections(query);
			const people = findWallets(query);
			people.catch(() => {});
			let collections: C[] = [];
			let failed = false;
			try {
				collections = await names;
			} catch {
				failed = true;
			}
			if (id !== latest) return;
			// Collections come first in the list, so show them without waiting for the wallets.
			if (collections.length) onResults({ query, collections, wallets: [], failed, done: false });
			let wallets: W[] = [];
			try {
				wallets = await people;
			} catch {
				failed = true;
			}
			if (id !== latest) return;
			onResults({ query, collections, wallets, failed, done: true });
		},
		cancel(): void {
			latest++;
		}
	};
}
