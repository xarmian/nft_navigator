import type { Token } from '../data/types';
import type { classifyTarget } from './txFlow';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { unsignedInteger } from './tokenId.ts';

type SubmittedListing = {
	collectionId: number;
	tokenId: string;
	seller: string;
	mpContractId: number;
	price: string;
	firstRound: number;
	replacedListingIds?: (number | string | bigint)[];
};

type IndexedListing = {
	collectionId: number | string;
	tokenId: number | string;
	seller?: string;
	mpContractId: number | string;
	mpListingId?: number | string;
	currency?: number | string;
	price: number | string;
	createRound?: number | string;
	sale: object | null;
	delete: object | null;
};

function sameInteger(value: number | string, expected: number | string) {
	const parsed = unsignedInteger(value);
	return parsed !== undefined && parsed === unsignedInteger(expected);
}

function replacedIds(submitted: SubmittedListing) {
	const replaced = new Set(submitted.replacedListingIds?.map(id =>
		typeof id === 'bigint' ? id : unsignedInteger(id)
	));
	replaced.delete(undefined);
	return replaced;
}

export function findConfirmedListing(listings: IndexedListing[], submitted: SubmittedListing) {
	const firstRound = unsignedInteger(submitted.firstRound);
	if (firstRound === undefined || !submitted.seller) return;
	const replaced = replacedIds(submitted);

	return listings.find((listing) => {
		const round = unsignedInteger(listing.createRound);
		return (
			round !== undefined &&
			round >= firstRound &&
			!replaced.has(unsignedInteger(listing.mpListingId)) &&
			!listing.sale &&
			!listing.delete &&
			listing.seller === submitted.seller &&
			sameInteger(listing.collectionId, submitted.collectionId) &&
			sameInteger(listing.tokenId, submitted.tokenId) &&
			sameInteger(listing.mpContractId, submitted.mpContractId) &&
			unsignedInteger(listing.currency) === 0n &&
			sameInteger(listing.price, submitted.price)
		);
	});
}

/**
 * Whether one read already shows everything the page needs. The page shows the first open listing
 * it gets, so a replaced listing that is still open could show the old price.
 */
export function listingIndexed(
	listings: IndexedListing[],
	submitted: SubmittedListing,
	approved: string | undefined,
	expectedApproved: string
) {
	if (approved !== expectedApproved || !findConfirmedListing(listings, submitted)) return false;
	const replaced = replacedIds(submitted);
	return !listings.some(
		(listing) =>
			!listing.sale && !listing.delete && replaced.has(unsignedInteger(listing.mpListingId))
	);
}

export function classifyListing(
	approvals: readonly ReturnType<typeof classifyTarget>[],
	matched: boolean,
	pollFinished: boolean
) {
	if (matched) return 'confirmed';
	if (!pollFinished) return 'pending';
	if (approvals.at(-1) === 'unexpected') return 'unexpected';
	return approvals.includes('confirmed') ? 'confirmed' : 'pending';
}

/**
 * Whether a run may report success. After an abandoned request for the same token, a changed
 * approval could come from that request, so only the exact submitted listing counts.
 */
export function confirmsListing(
	classification: ReturnType<typeof classifyTarget>,
	matched: boolean,
	afterAbandon: boolean
) {
	return classification === 'confirmed' && (matched || !afterAbandon);
}

export function tokenForConfirmedListing(
	submitted: Token,
	refreshed: Token | undefined,
	expected: string
): Token {
	if (refreshed?.approved === expected) return refreshed;
	// Listing and approval are in the same group, even when the token index is behind.
	return { ...(refreshed ?? submitted), approved: expected, marketData: null };
}

// A reload can return a token index that lags a confirmed change, so report the confirmed token again afterward.
export async function reloadThenReport<T>(
	reload: () => Promise<unknown>,
	confirmed: T | undefined,
	report: (token: T) => void
): Promise<void> {
	try {
		await reload();
	} catch (error) {
		console.warn(error);
	}

	if (confirmed === undefined) return;
	try {
		report(confirmed);
	} catch (error) {
		console.warn(error);
	}
}
