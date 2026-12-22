import algosdk from 'algosdk';
import { zeroAddress } from '$lib/data/constants';
import type { Collection, Listing, Token } from '$lib/data/types';
import { getEnvoiNames } from '$lib/utils/envoi';
import {
	calculateTokenRanks,
	mimirBaseURL,
	type ICollection,
	type ICollectionResponse,
	type IListingResponse,
	type ISaleResponse,
	type IToken,
	type ITokenResponse,
	type ITransferResponse
} from '$lib/utils/mimir';
import { getImageUrl } from '$lib/utils/functions';
import { nameEnvoiPieces, unitReader } from './load';
import {
	collectionName,
	isHidden,
	pieceFromListing,
	pieceFromToken,
	pieceKey,
	topCollections,
	type Piece
} from './piece';
import {
	heldPiece,
	logEntries,
	traitCountOf,
	type HeldPiece,
	type LogEntry,
	type TraitCount
} from './wallets';

type Fetch = typeof fetch;

const REQUEST_TIMEOUT = 8000;
const NAME_TIMEOUT = 2500;
const HOLDINGS_PAGES = 5;
export const LOG_PAGE = 50;

async function indexer<T>(fetch: Fetch, path: string, params: Record<string, string>): Promise<T> {
	const response = await fetch(`${mimirBaseURL}/${path}?${new URLSearchParams(params)}`, {
		signal: AbortSignal.timeout(REQUEST_TIMEOUT)
	});
	if (!response.ok) throw new Error(`The indexer answered ${response.status} for ${path}.`);
	return response.json();
}

/** The value, or `late` when it takes longer than `ms`. */
export async function within<T, L>(request: Promise<T>, ms: number, late: L): Promise<T | L> {
	let timer: ReturnType<typeof setTimeout> | undefined;
	try {
		return await Promise.race([
			request,
			new Promise<L>((resolve) => (timer = setTimeout(() => resolve(late), ms)))
		]);
	} finally {
		clearTimeout(timer);
	}
}

/** Names by address. A name that is slow or unknown is left out, and the address stands in. */
async function namesFor(addresses: string[]): Promise<Record<string, string>> {
	const wanted = [...new Set(addresses)].filter((address) => address && address !== zeroAddress);
	if (!wanted.length) return {};
	const found = await within(
		getEnvoiNames(wanted).catch(() => []),
		NAME_TIMEOUT,
		[]
	);
	return Object.fromEntries(found.map((entry) => [entry.address, entry.name]));
}

export type Profile = Awaited<ReturnType<typeof getEnvoiNames>>[number];

export async function loadProfile(wallet: string): Promise<Profile | null> {
	return (await getEnvoiNames([wallet])).find((entry) => entry.address === wallet) ?? null;
}

/** A value of a piece or a profile, which can be anything, when it is text. */
export const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

export type TokenCollection = {
	contractId: number;
	name: string;
	creator: string;
	pieces: number;
	supply: number;
	traitCount: TraitCount | null;
	onHighforge: boolean;
};

/** One collection, with only what a token page shows. */
export async function loadTokenCollection(
	fetch: Fetch,
	contractId: number
): Promise<TokenCollection | null> {
	const { collections } = await indexer<ICollectionResponse>(fetch, 'collections', {
		contractId: String(contractId)
	});
	const found = collections[0];
	if (!found) return null;
	let details: Record<string, unknown> = {};
	try {
		details = JSON.parse(found.metadata || '{}') ?? {};
	} catch {
		// Without details the page shows less.
	}
	let first = '';
	try {
		first = text(JSON.parse(found.firstToken?.metadata || '{}')?.name);
	} catch {
		// The collection is then known by its number.
	}
	const supply = Number(found.totalSupply) || 0;
	return {
		contractId,
		name: collectionName(found, first, contractId),
		creator: found.creator,
		pieces: supply - (Number(found.burnedSupply) || 0),
		supply,
		traitCount: traitCountOf(found.metadata),
		onHighforge: !!details.applicationID
	};
}

/** The parts of a collection record that the shared token view reads. */
export function asCollection(found: TokenCollection): Collection {
	return {
		contractId: found.contractId,
		name: found.name,
		creator: found.creator,
		totalSupply: found.supply,
		burnedSupply: found.supply - found.pieces,
		mintRound: 0,
		tokens: [],
		imageUrl: ''
	};
}

/**
 * The open marketplace listing of a piece, or null. The conditions are the ones the token view
 * uses when it looks for the listing itself: the seller still holds the piece, and the marketplace
 * may still move it.
 */
export async function loadTokenListing(
	fetch: Fetch,
	token: Pick<Token, 'contractId' | 'tokenId' | 'owner' | 'approved'>,
	request?: Promise<Listing[]>
): Promise<Listing | null> {
	if (token.approved === zeroAddress) return null;
	const listings = await (request ??
		requestListings(fetch, Number(token.contractId), String(token.tokenId)));
	const listing = listings[0];
	if (!listing || listing.sale || token.owner !== listing.seller) return null;
	const market = algosdk.getApplicationAddress(Number(listing.mpContractId)).toString();
	return token.approved === market ? listing : null;
}

export async function requestListings(
	fetch: Fetch,
	contractId: number,
	tokenId: string
): Promise<Listing[]> {
	const body = await indexer<{ listings: Listing[] }>(fetch, 'mp/listings', {
		collectionId: String(contractId),
		tokenId,
		active: 'true'
	});
	return body.listings;
}

type Named = { entries: LogEntry[]; names: Record<string, string> };

async function withUnits(entries: LogEntry[]): Promise<void> {
	const unitOf = await unitReader(entries.map((entry) => entry.currency ?? 0));
	for (const entry of entries) {
		const unit = unitOf(entry.currency ?? 0);
		if (unit !== undefined) entry.unit = unit;
	}
}

const addressesIn = (entries: LogEntry[]) => entries.flatMap((entry) => [entry.from, entry.to]);

/** Everything that happened to one piece, newest first. */
export async function loadTokenHistory(
	fetch: Fetch,
	contractId: number,
	tokenId: string
): Promise<Named> {
	const [moves, sold] = await Promise.all([
		indexer<ITransferResponse>(fetch, 'transfers', {
			contractId: String(contractId),
			tokenId,
			limit: '1000'
		}),
		indexer<ISaleResponse>(fetch, 'mp/sales', {
			collectionId: String(contractId),
			tokenId,
			limit: '1000'
		})
	]);
	const entries = logEntries(moves.transfers, sold.sales);
	const [names] = await Promise.all([namesFor(addressesIn(entries)), withUnits(entries)]);
	return { entries, names };
}

/** Ranks need every piece of the collection, and they do not change, so they are kept for a while. */
const RANKS_KEPT = 60 * 60 * 1000;
const RANKED_SUPPLY = 1000;
const ranks = new Map<number, { at: number; ranks: Promise<Map<string, number>> }>();

/** Where a piece stands by trait rarity, or null for a collection that is not ranked. */
export async function loadRank(
	fetch: Fetch,
	collection: TokenCollection | null,
	tokenId: string
): Promise<number | null> {
	if (!collection?.traitCount || collection.supply > RANKED_SUPPLY || collection.supply < 2) {
		return null;
	}
	const { contractId, traitCount } = collection;
	let known = ranks.get(contractId);
	if (!known || Date.now() - known.at > RANKS_KEPT) {
		known = { at: Date.now(), ranks: rankAll(fetch, contractId, traitCount) };
		ranks.set(contractId, known);
		known.ranks.catch(() => ranks.delete(contractId));
	}
	return (await known.ranks).get(tokenId) ?? null;
}

async function rankAll(fetch: Fetch, contractId: number, counts: TraitCount) {
	const { tokens } = await indexer<ITokenResponse>(fetch, 'tokens', {
		contractId: String(contractId),
		limit: String(RANKED_SUPPLY)
	});
	const ranked = tokens.map((token) => {
		let metadata = {};
		try {
			metadata = JSON.parse(String(token.metadata)) ?? {};
		} catch {
			// A piece without readable traits ranks last.
		}
		return { tokenId: String(token.tokenId), metadata, rank: null } as unknown as Token;
	});
	calculateTokenRanks(ranked, counts);
	return new Map(ranked.flatMap((token) => (token.rank ? [[token.tokenId, token.rank]] : [])));
}

/** Everything a wallet holds. `partial` is true when there is more than the page asks for. */
export async function loadHoldings(
	fetch: Fetch,
	wallet: string
): Promise<{ pieces: HeldPiece[]; partial: boolean }> {
	const tokens: IToken[] = [];
	let cursor: string | null = null;
	for (let page = 0; page < HOLDINGS_PAGES; page++) {
		const params: Record<string, string> = { owner: wallet, limit: '1000' };
		if (cursor) params['next-token'] = cursor;
		const body: ITokenResponse & { 'next-token'?: string | null } = await indexer(
			fetch,
			'tokens',
			params
		);
		tokens.push(...body.tokens);
		cursor = body['next-token'] ?? null;
		if (!cursor) break;
	}
	// A piece that moves while the pages load can be on two of them.
	const unique = new Map(tokens.map((token) => [`${token.contractId}_${token.tokenId}`, token]));
	const pieces = [...unique.values()]
		.filter((token) => !isHidden(Number(token.contractId)) && String(token.isBurned) !== 'true')
		.map((token) => ({ ...heldPiece(token), owner: undefined }));
	await nameEnvoiPieces(pieces);
	return { pieces, partial: !!cursor };
}

export async function loadWalletListings(fetch: Fetch, wallet: string): Promise<Piece[]> {
	const { listings } = await indexer<IListingResponse>(fetch, 'mp/listings', {
		seller: wallet,
		active: 'true',
		limit: '1000',
		includes: 'token,collection'
	});
	const marketAddress = (id: number) => algosdk.getApplicationAddress(id).toString();
	const unitOf = await unitReader(listings.map((listing) => Number(listing.currency)));
	const pieces = new Map<string, Piece>();
	for (const listing of listings) {
		if (isHidden(Number(listing.collectionId))) continue;
		const piece = pieceFromListing(listing, marketAddress);
		if (!piece) continue;
		const unit = unitOf(Number(listing.currency));
		if (unit !== undefined) piece.unit = unit;
		const known = pieces.get(pieceKey(piece));
		if (!known || (piece.listedAt ?? 0) > (known.listedAt ?? 0)) pieces.set(pieceKey(piece), piece);
	}
	const listed = [...pieces.values()].sort((a, b) => (b.listedAt ?? 0) - (a.listedAt ?? 0));
	await nameEnvoiPieces(listed);
	return listed;
}

export async function loadCreated(fetch: Fetch, wallet: string) {
	const { collections } = await indexer<ICollectionResponse>(fetch, 'collections', {
		creator: wallet,
		limit: '1000',
		includes: 'unique-owners'
	});
	const own = collections.filter((entry: ICollection) => entry.creator === wallet);
	return topCollections(own, null, own.length);
}

export type WalletLog = Named & { pieces: Record<string, Piece>; next: string | null };

/** One page of what a wallet did, newest first, with the pieces it was about. */
export async function loadWalletLog(
	fetch: Fetch,
	wallet: string,
	cursor: string | null = null
): Promise<WalletLog> {
	const params: Record<string, string> = { user: wallet, limit: String(LOG_PAGE) };
	if (cursor) params['next-token'] = cursor;
	const [moves, sold] = await Promise.all([
		indexer<ITransferResponse>(fetch, 'transfers', params),
		indexer<ISaleResponse>(fetch, 'mp/sales', { user: wallet, limit: '1000' })
	]);
	const entries = logEntries(moves.transfers, sold.sales).filter(
		(entry) => !isHidden(entry.contractId)
	);
	const ids = [...new Set(entries.map(pieceKey))];
	const [found, names] = await Promise.all([
		ids.length
			? indexer<ITokenResponse>(fetch, 'tokens', {
					tokenIds: ids.join(','),
					limit: String(ids.length)
				}).catch(() => null)
			: null,
		namesFor(addressesIn(entries)),
		withUnits(entries)
	]);
	const pieces = (found?.tokens ?? []).map((token) => ({
		...pieceFromToken(token, Number(token.contractId), token.tokenId, {
			name: token.collectionName
		}),
		traits: undefined
	}));
	await nameEnvoiPieces(pieces);
	return {
		entries,
		names,
		pieces: Object.fromEntries(pieces.map((piece) => [pieceKey(piece), piece])),
		next: moves['next-token']
	};
}

/** A picture address other sites can load, for link previews. */
export function previewImage(image: unknown): string | undefined {
	const url = getImageUrl(text(image));
	return /^https?:/.test(url) ? url : undefined;
}
