import type { Listing as ArcpayListing } from '../arcpay';
import type { Token } from '../data/types';
import type { classifyTarget } from './txFlow';

type SubmittedListing = {
	collectionId: number;
	tokenId: string;
	seller: string;
	mpContractId: number;
	price: string;
	firstRound: number;
};

type IndexedListing = {
	collectionId: number | string;
	tokenId: number | string;
	seller?: string;
	mpContractId: number | string;
	currency?: number | string;
	price: number | string;
	createRound?: number | string;
	sale: object | null;
	delete: object | null;
};

function unsignedInteger(value: unknown): bigint | undefined {
	if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) return BigInt(value);
	if (typeof value === 'string' && /^\d+$/.test(value)) return BigInt(value);
}

function sameInteger(value: number | string, expected: number | string) {
	const parsed = unsignedInteger(value);
	return parsed !== undefined && parsed === unsignedInteger(expected);
}

export function findConfirmedListing(listings: IndexedListing[], submitted: SubmittedListing) {
	const firstRound = unsignedInteger(submitted.firstRound);
	if (firstRound === undefined || !submitted.seller) return;

	return listings.find((listing) => {
		const round = unsignedInteger(listing.createRound);
		return (
			round !== undefined &&
			round >= firstRound &&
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
	approval: ReturnType<typeof classifyTarget>,
	matched: boolean,
	pollFinished: boolean
) {
	if (approval === 'unexpected') return 'unexpected';
	if (matched || (pollFinished && approval === 'confirmed')) return 'confirmed';
	return 'pending';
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
