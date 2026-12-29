// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { exactTokenId, unsignedInteger } from './tokenId.ts';

type Lookup = {
	baseUrl: string;
	marketplaceId: number | string;
	collectionId: number | string;
	tokenId: number | string;
	seller: string;
	fetch: typeof fetch;
	signal?: AbortSignal;
};

export async function findOpenListingIds({
	baseUrl,
	marketplaceId,
	collectionId,
	tokenId,
	seller,
	fetch,
	signal
}: Lookup): Promise<bigint[]> {
	const market = exactTokenId(marketplaceId);
	const collection = exactTokenId(collectionId);
	const token = exactTokenId(tokenId);
	const params = new URLSearchParams({
		mpContractId: String(marketplaceId),
		collectionId: String(collectionId),
		tokenId: String(tokenId),
		seller,
		sold: 'false',
		deleted: 'false',
		limit: '100'
	});
	const ids = new Set<bigint>();
	const cursors = new Set<string>();
	for (let page = 0; page < 20; page++) {
		const response = await fetch(`${baseUrl}/mp/listings?${params}`, { signal });
		if (!response.ok) throw new Error(`Listing lookup failed (${response.status}).`);
		const body = await response.json();
		if (!Array.isArray(body?.listings)) throw new Error('Missing listings array.');
		for (const row of body.listings) {
			if (
				row?.seller !== seller ||
				row.sale ||
				row.delete ||
				unsignedInteger(row.mpContractId) !== market ||
				unsignedInteger(row.collectionId) !== collection ||
				unsignedInteger(row.tokenId) !== token
			)
				continue;
			const id = unsignedInteger(row.mpListingId);
			if (id === undefined) throw new Error('Invalid marketplace listing ID.');
			ids.add(id);
		}
		const next = body['next-token'];
		if (next == null || next === '') return [...ids];
		if (typeof next !== 'string' || cursors.has(next)) throw new Error('Invalid listing cursor.');
		cursors.add(next);
		params.set('next-token', next);
	}
	throw new Error('Listing lookup exceeded 20 pages.');
}

type BuildResult = { success: true; txns: string[] } | { success: false; error: unknown };
type Build = (ids: bigint[]) => Promise<BuildResult>;
type Group = { txns: string[]; deletedIds: bigint[] };
type ListingPlan = ({ kind: 'list' | 'clear' } & Group) | { kind: 'error'; error: string };

// How algosdk and the node say that a group is over a limit of its size, budget or references.
const TOO_LARGE = [
	/transactions grouped together but max group size is \d/,
	/dynamic cost budget exceeded/,
	/(read|write) budget (\(\d+\) )?exceeded/,
	/cannot add extra box refs to satisfy write budget/,
	/unavailable (App|Asset|Account|Holding|Local State) [A-Z\d]/,
	/invalid Box reference 0x/,
	/tx references exceed MaxAppTotalTxnReferences/,
	/tx\.\w+ too long, max number of/
];

type BuildFailure = { error: string; tooLarge: boolean };

async function tryBuild(build: Build, ids: bigint[]): Promise<string[] | BuildFailure> {
	let tooLarge = false;
	try {
		const result = await build(ids);
		if (!result.success) throw result.error;
		if (Array.isArray(result.txns)) {
			if (result.txns.length >= 1 && result.txns.length <= 16) return result.txns;
			tooLarge = result.txns.length > 16;
		}
	} catch (error) {
		const message = error instanceof Error ? error.message : error;
		if (typeof message === 'string' && message.trim()) {
			return { error: message, tooLarge: TOO_LARGE.some((text) => text.test(message)) };
		}
	}
	return { error: 'Could not prepare the transaction.', tooLarge };
}

async function buildDeleteGroup(
	ids: bigint[],
	limit: number,
	build: Build,
	signal?: AbortSignal
): Promise<Group | null> {
	for (let count = Math.min(ids.length, limit); count > 0; count = Math.floor(count / 2)) {
		if (signal?.aborted) break;
		const deletedIds = ids.slice(0, count);
		const txns = await tryBuild(build, deletedIds);
		if (Array.isArray(txns)) return { txns, deletedIds };
	}
	return null;
}

export async function planListing({
	ids,
	buildListing,
	buildDeletes
}: {
	ids: bigint[];
	buildListing: Build;
	buildDeletes: Build;
}): Promise<ListingPlan> {
	const combined = await tryBuild(buildListing, ids);
	if (Array.isArray(combined)) return { kind: 'list', txns: combined, deletedIds: ids };
	if (!ids.length) return { kind: 'error', error: combined.error };

	// Simulate the listing alone only to distinguish a listing error from a group that won't fit.
	const listing = await tryBuild(buildListing, []);
	if (!Array.isArray(listing)) return { kind: 'error', error: listing.error };
	// A node error can fail one build, so try again before clearing listings that would have fit.
	const retried = await tryBuild(buildListing, ids);
	if (Array.isArray(retried)) return { kind: 'list', txns: retried, deletedIds: ids };
	// Clearing takes the piece off sale, so only a group that can never fit may lead to it.
	if (!retried.tooLarge) {
		return {
			kind: 'error',
			error:
				'The listing could not be prepared, so nothing was sent to your wallet. Please try again.'
		};
	}
	const group = await buildDeleteGroup(ids, 16, buildDeletes);
	if (group) return { kind: 'clear', ...group };
	return { kind: 'error', error: 'Older listings could not be removed. Please try again later.' };
}

async function withTimeout<T>(ms: number, run: (signal: AbortSignal) => Promise<T>) {
	const controller = new AbortController();
	let timer: ReturnType<typeof setTimeout> | undefined;
	const deadline = new Promise<null>((resolve) => {
		timer = setTimeout(() => {
			controller.abort();
			resolve(null);
		}, ms);
	});
	try {
		return await Promise.race([run(controller.signal), deadline]);
	} finally {
		clearTimeout(timer);
	}
}

/**
 * The group that clears the approval and deletes stored listings, or else the approval alone. One
 * short budget covers the lookup and the group, and the approval alone is built alongside them: a
 * browser lets a page open a wallet window only for a few seconds after the click.
 */
export async function planCancel({
	findIds,
	buildCancel,
	buildApproval,
	timeoutMs = 3000
}: {
	findIds: (signal: AbortSignal) => Promise<bigint[]>;
	buildCancel: Build;
	buildApproval: () => Promise<BuildResult>;
	timeoutMs?: number;
}): Promise<Group | null> {
	const approval = tryBuild(buildApproval, []);
	try {
		const group = await withTimeout(timeoutMs, async (signal) => {
			const ids = await findIds(signal);
			return buildDeleteGroup(ids, 15, buildCancel, signal);
		});
		if (group) return group;
	} catch {
		// A failed lookup must not stop the cancel.
	}
	const txns = await approval;
	return Array.isArray(txns) ? { txns, deletedIds: [] } : null;
}
