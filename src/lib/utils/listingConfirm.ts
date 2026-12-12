import type { Listing as ArcpayListing } from '../arcpay';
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

export function findConfirmedListing(listings: IndexedListing[], submitted: SubmittedListing) {
	const firstRound = unsignedInteger(submitted.firstRound);
	if (firstRound === undefined || !submitted.seller) return;
	const replaced = new Set(submitted.replacedListingIds?.map(id =>
		typeof id === 'bigint' ? id : unsignedInteger(id)
	));
	replaced.delete(undefined);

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

/**
 * The token to show after an Arcpay poll. The last read can lag behind an earlier one that
 * already showed the approval, but a read with a new owner is always newer.
 */
export function tokenAfterArcpayPoll<T extends Pick<Token, 'owner'>>(
	submittedOwner: string,
	approved: T | undefined,
	last: T | undefined
): T | undefined {
	return last && last.owner !== submittedOwner ? last : (approved ?? last);
}

export function isArcpayListingLive(
	listing: Pick<ArcpayListing, 'asset_id' | 'id' | 'status'>,
	id: string,
	token: Pick<Token, 'contractId' | 'tokenId'>
) {
	return (
		listing.id === id &&
		listing.asset_id === `${token.contractId}/${token.tokenId}` &&
		listing.status === 'active'
	);
}
