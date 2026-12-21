import type { ICollection, IListing, ISale, IToken } from '$lib/utils/mimir';
import type { Unit } from './price';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { parseMetadataObject } from '../utils/collectionSort.ts';

export const ENVOI_NAMES = 797609;

/** Name registry internals the site has always left out. */
const HIDDEN_COLLECTIONS = new Set([797610, 846601]);

/** Tokens that stand for a name, a subdomain or a locked balance rather than a work. */
const NOT_ART = new Set([ENVOI_NAMES, 797610, 846601, 46399277, 421076, 51394089]);

/** What a card, a row or a filter needs to know about one piece. */
export type Piece = {
	contractId: number;
	tokenId: string;
	name: string;
	collection: string;
	image: string;
	metadataURI: string;
	owner?: string;
	ownerName?: string;
	price?: number;
	/** Set only when the price is not in VOI. Null means the currency could not be read. */
	unit?: Unit | null;
	listedAt?: number;
	mintedAt?: number;
	traits?: string[];
};

export type SaleRow = {
	piece: Piece;
	price: number;
	unit?: Unit | null;
	buyer: string;
	soldAt: number;
};

export type CollectionRow = {
	contractId: number;
	name: string;
	image: string;
	pieces: number;
	holders: number;
	forSale: number | null;
	from: number | null;
};

export function isArt(contractId: number): boolean {
	return !NOT_ART.has(contractId);
}

/** Subdomain registries come and go, so their tokens are known by the name they all carry. */
export function isNameToken(piece: Pick<Piece, 'contractId' | 'name'>): boolean {
	return piece.contractId === ENVOI_NAMES || /^envoi name\b/i.test(piece.name);
}

export function isHidden(contractId: number): boolean {
	return HIDDEN_COLLECTIONS.has(contractId);
}

export function pieceKey(piece: Pick<Piece, 'contractId' | 'tokenId'>): string {
	return `${piece.contractId}_${piece.tokenId}`;
}

export function piecePath(piece: Pick<Piece, 'contractId' | 'tokenId'>): string {
	return `/collection/${piece.contractId}/token/${piece.tokenId}`;
}

export function shortAddress(address: string): string {
	return address.length > 12 ? `${address.slice(0, 6)}…${address.slice(-4)}` : address;
}

function text(value: unknown): string {
	return typeof value === 'string' ? value.trim() : '';
}

function metadataOf(token: { metadata?: unknown } | null | undefined): Record<string, unknown> {
	const raw = token?.metadata;
	if (typeof raw === 'string') return parseMetadataObject(raw);
	return raw !== null && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
}

/** A value from the data of a piece as text. Anyone can write anything there. */
export function plain(value: unknown): string {
	return value !== null && typeof value === 'object' ? JSON.stringify(value) : String(value);
}

function traitsOf(metadata: Record<string, unknown>): string[] {
	const properties = metadata.properties;
	if (properties !== null && typeof properties === 'object' && !Array.isArray(properties)) {
		return Object.entries(properties).map(([key, value]) => `${key}: ${plain(value)}`);
	}
	if (Array.isArray(metadata.attributes)) {
		return metadata.attributes
			.filter((entry) => entry !== null && typeof entry === 'object')
			.map((entry) => `${plain(entry.trait_type)}: ${plain(entry.value)}`);
	}
	return [];
}

/** "Galactic Groovers #1" belongs to a collection called "Galactic Groovers". */
function withoutNumber(name: string): string {
	return name.replace(/\s*[#:]*\s*\d+\s*$/, '').trim();
}

/** Some collections have no name of their own, so fall back to what their first piece is called. */
export function collectionName(
	collection: { name?: string | null; metadata?: string | null } | null | undefined,
	firstPieceName: string,
	contractId: number
): string {
	return (
		text(collection?.name) ||
		text(parseMetadataObject(collection?.metadata).title) ||
		withoutNumber(firstPieceName) ||
		`Collection ${contractId}`
	);
}

function pieceName(name: string, collection: string, tokenId: string): string {
	if (name) return name;
	return `${collection} #${tokenId.length > 10 ? tokenId.slice(0, 6) + '…' : tokenId}`;
}

export function pieceFromToken(
	token: Pick<IToken, 'metadata' | 'metadataURI' | 'owner'> | null | undefined,
	contractId: number,
	tokenId: string,
	collection?: { name?: string | null; metadata?: string | null } | null
): Piece {
	const metadata = metadataOf(token);
	const name = text(metadata.name);
	const parent = collectionName(collection, name, contractId);
	return {
		contractId,
		tokenId: String(tokenId),
		name: pieceName(name, parent, String(tokenId)),
		collection: parent,
		image: text(metadata.image),
		metadataURI: text(token?.metadataURI),
		owner: token?.owner,
		traits: traitsOf(metadata)
	};
}

/**
 * The listing as a piece, or null when it can no longer be bought: the seller must still hold the
 * piece and the marketplace must still be allowed to move it.
 */
export function pieceFromListing(
	listing: IListing,
	marketAddress: (contractId: number) => string
): Piece | null {
	const { token, collection, seller } = listing;
	if (!token || token.owner !== seller) return null;
	if (token.approved !== marketAddress(Number(listing.mpContractId))) return null;
	return {
		...pieceFromToken(token, Number(listing.collectionId), listing.tokenId, collection),
		price: Number(listing.price),
		listedAt: Number(listing.createTimestamp)
	};
}

export function saleRow(
	sale: ISale & { token?: IToken },
	collection?: { name?: string | null; metadata?: string | null } | null
): SaleRow {
	return {
		piece: pieceFromToken(sale.token, Number(sale.collectionId), sale.tokenId, collection),
		price: Number(sale.price),
		buyer: sale.buyer,
		soldAt: Number(sale.timestamp)
	};
}

function count(value: string | number | null | undefined): number {
	const parsed = Number(value);
	return Number.isFinite(parsed) ? parsed : 0;
}

/** Collections with the most holders, with what is for sale in each. */
/** Burned pieces sit at an address nobody holds, and the indexer counts it as one more holder. */
export function holderCount(
	collection: Pick<ICollection, 'uniqueOwners' | 'burnedSupply'>
): number {
	const owners = Number(collection.uniqueOwners) || 0;
	return Number(collection.burnedSupply) > 0 ? Math.max(0, owners - 1) : owners;
}

export function topCollections(
	collections: ICollection[],
	listed: Piece[] | null,
	limit: number
): CollectionRow[] {
	return collections
		.filter((c) => c.firstToken && !isHidden(Number(c.contractId)))
		.sort((a, b) => holderCount(b) - holderCount(a))
		.slice(0, limit)
		.map((c) => {
			const contractId = Number(c.contractId);
			const first = metadataOf(c.firstToken);
			const sale = listed?.filter((p) => p.contractId === contractId) ?? null;
			const prices = sale?.filter((p) => p.unit === undefined).map((p) => p.price ?? 0) ?? [];
			return {
				contractId,
				name: collectionName(c, text(first.name), contractId),
				image: text(c.imageUrl) || text(first.image),
				pieces: count(c.totalSupply) - count(c.burnedSupply),
				holders: holderCount(c),
				forSale: sale ? sale.length : null,
				from: prices.length ? Math.min(...prices) : null
			};
		});
}
