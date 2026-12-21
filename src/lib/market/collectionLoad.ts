import { getEnvoiNames } from '$lib/utils/envoi';
import { zeroAddress } from '$lib/data/constants';
import {
	mimirBaseURL,
	type ICollection,
	type ICollectionResponse,
	type IListingResponse,
	type ISaleResponse,
	type IToken,
	type ITokenResponse,
	type ITransferResponse
} from '$lib/utils/mimir';
import { tokenFilters } from '$lib/utils/collectionTabs';
import { mergeTokenIdMatch, parseTokenNumberQuery } from '$lib/utils/tokenNumberSearch';
import algosdk from 'algosdk';
import { unitReader } from './load';
import { pieceFromListing, pieceFromToken, pieceKey, type Piece } from './piece';
import { collectionSale, PAGE_SIZE, type CollectionSale, type PieceQuery } from './collections';

type Fetch = typeof fetch;

const REQUEST_TIMEOUT = 8000;
const NAME_TIMEOUT = 2500;
/** The most the indexer gives in one answer. */
const MOST = 1000;
/** How many answers to wait for together when one is not enough. */
const AT_ONCE = 3;

export async function indexer<T>(
	fetch: Fetch,
	path: string,
	params: Record<string, string>
): Promise<T> {
	const response = await fetch(`${mimirBaseURL}/${path}?${new URLSearchParams(params)}`, {
		signal: AbortSignal.timeout(REQUEST_TIMEOUT)
	});
	if (!response.ok) throw new Error(`The indexer answered ${response.status} for ${path}.`);
	return response.json();
}

export async function loadCollection(fetch: Fetch, contractId: number) {
	const body = await indexer<ICollectionResponse>(fetch, 'collections', {
		contractId: String(contractId),
		includes: 'unique-owners'
	});
	return body.collections.find((c): c is ICollection => Number(c.contractId) === contractId);
}

/** What can be bought now in one collection. A piece listed twice counts once, at its newest. */
export async function loadListings(fetch: Fetch, contractId: number): Promise<Piece[]> {
	const { listings } = await indexer<IListingResponse>(fetch, 'mp/listings', {
		collectionId: String(contractId),
		active: 'true',
		limit: String(MOST),
		includes: 'token,collection'
	});
	const unitOf = await unitReader(listings.map((listing) => Number(listing.currency)));
	const pieces = new Map<string, Piece>();
	for (const listing of listings) {
		const piece = pieceFromListing(listing, (id) => algosdk.getApplicationAddress(id).toString());
		if (!piece) continue;
		const unit = unitOf(Number(listing.currency));
		if (unit !== undefined) piece.unit = unit;
		const known = pieces.get(piece.tokenId);
		if (!known || (piece.listedAt ?? 0) > (known.listedAt ?? 0)) pieces.set(piece.tokenId, piece);
	}
	return [...pieces.values()];
}

/** enVoi names by address. They are an extra, so a slow answer means none. */
export async function loadNames(addresses: string[]) {
	const wanted = [...new Set(addresses)].filter((address) => address && address !== zeroAddress);
	if (!wanted.length) return [];
	let timer: ReturnType<typeof setTimeout> | undefined;
	const deadline = new Promise<Awaited<ReturnType<typeof getEnvoiNames>>>((resolve) => {
		timer = setTimeout(() => resolve([]), NAME_TIMEOUT);
	});
	try {
		return await Promise.race([getEnvoiNames(wanted), deadline]);
	} finally {
		clearTimeout(timer);
	}
}

export async function namesByAddress(addresses: string[]): Promise<Record<string, string>> {
	return Object.fromEntries((await loadNames(addresses)).map((n) => [n.address, n.name]));
}

const isBurnedToken = (token: IToken) => String(token.isBurned) === 'true';

export type CollectionPiece = Piece & { burned?: true };

export function toPiece(token: IToken, contractId: number): CollectionPiece {
	const piece: CollectionPiece = pieceFromToken(token, contractId, token.tokenId, {
		name: token.collectionName
	});
	piece.traits = undefined;
	if (isBurnedToken(token)) piece.burned = true;
	return piece;
}

/** One page of a collection. A search for a number puts the piece with that number first. */
export async function loadPieces(
	fetch: Fetch,
	contractId: number,
	query: PieceQuery,
	owner?: string
): Promise<{ pieces: CollectionPiece[]; total: number }> {
	const base = { contractId: String(contractId) };
	const traits = Object.fromEntries(
		Object.entries(query.traits).map(([name, value]) => [`metadata.properties.${name}`, value])
	);
	const filters = { isBurned: false, ...tokenFilters(query.show, owner) };
	const number = query.page === 1 ? parseTokenNumberQuery(query.text) : null;
	const [body, byNumber] = await Promise.all([
		indexer<ITokenResponse>(fetch, 'tokens', {
			...base,
			...traits,
			...Object.fromEntries(Object.entries(filters).map(([name, value]) => [name, String(value)])),
			...(query.text ? { metadataText: query.text } : {}),
			limit: String(PAGE_SIZE),
			...(query.page > 1 ? { 'next-token': String((query.page - 1) * PAGE_SIZE) } : {})
		}),
		number === null
			? null
			: indexer<ITokenResponse>(fetch, 'tokens', {
					...base,
					...traits,
					tokenId: String(number),
					limit: '1'
				})
	]);
	const match = (byNumber?.tokens ?? []).filter(
		(token) =>
			(query.show !== 'mine' || token.owner === owner) &&
			(query.show !== 'burned' || isBurnedToken(token))
	);
	const tokens = mergeTokenIdMatch(match, body.tokens, number);
	return {
		pieces: tokens.map((token) => toPiece(token, contractId)),
		total: Math.max(body['total-count'], tokens.length)
	};
}

type AllTokensOptions = {
	most?: number;
	stop?: () => boolean;
	onProgress?: (loaded: number, total: number) => void;
};

/** Every token of a collection, burned ones included, a thousand at a time. */
export async function loadAllTokens(
	fetch: Fetch,
	contractId: number,
	{ most = Infinity, stop = () => false, onProgress }: AllTokensOptions = {}
): Promise<IToken[]> {
	const tokens = new Map<string, IToken>();
	const read = async (start: number) => {
		const body = await indexer<ITokenResponse>(fetch, 'tokens', {
			contractId: String(contractId),
			limit: String(MOST),
			...(start ? { 'next-token': String(start) } : {})
		});
		for (const token of body.tokens) tokens.set(String(token.tokenId), token);
		const total = Number(body['total-count']);
		onProgress?.(tokens.size, total);
		return Math.min(total, most);
	};
	const total = await read(0);
	for (let start = MOST; start < total && !stop(); start += MOST * AT_ONCE) {
		const starts = Array.from({ length: AT_ONCE }, (_, index) => start + index * MOST);
		await Promise.all(starts.filter((next) => next < total).map(read));
	}
	return [...tokens.values()];
}

/** The collections a wallet holds a piece of. */
export async function loadHeldCollections(fetch: Fetch, owner: string): Promise<Set<number>> {
	const held = new Set<number>();
	let cursor: string | null = null;
	do {
		const body: ITokenResponse = await indexer(fetch, 'tokens', {
			owner,
			limit: String(MOST),
			...(cursor ? { 'next-token': cursor } : {})
		});
		for (const token of body.tokens) held.add(Number(token.contractId));
		cursor = body.tokens.length ? body['next-token'] : null;
	} while (cursor);
	return held;
}

export async function loadHolders(fetch: Fetch, contractId: number) {
	const body = await indexer<{
		collectors: { owner: string; tokenCount: number }[];
		'total-count': number;
	}>(fetch, 'analytics/collectors', { contractId: String(contractId), limit: String(MOST) });
	// Burned pieces sit at the zero address, which is not a holder.
	const collectors = body.collectors.filter(({ owner }) => owner !== zeroAddress);
	const burned = body.collectors.length - collectors.length;
	return { collectors, total: Number(body['total-count']) - burned };
}

/** What the pieces of a log look like, by `pieceKey`. */
export type Pictures = Record<string, Pick<Piece, 'name' | 'image' | 'metadataURI' | 'collection'>>;

export function pictures(tokens: IToken[]): Pictures {
	return Object.fromEntries(
		tokens.map((token) => {
			const piece = toPiece(token, Number(token.contractId));
			const { name, image, metadataURI, collection } = piece;
			return [pieceKey(piece), { name, image, metadataURI, collection }];
		})
	);
}

/** The pieces that came along with their sales. */
export function soldTokens(sales: (ISaleResponse['sales'][number] & { token?: IToken })[]) {
	return sales.flatMap(({ token, tokenId, collectionId }) =>
		token ? [{ ...token, tokenId: String(tokenId), contractId: Number(collectionId) }] : []
	);
}

/** Every sale, newest first, with the pictures of what was sold. */
export async function loadCollectionSales(
	fetch: Fetch,
	contractId: number
): Promise<{ sales: CollectionSale[]; pictures: Pictures }> {
	const { sales } = await indexer<ISaleResponse>(fetch, 'mp/sales', {
		collectionId: String(contractId),
		limit: String(MOST)
	});
	const unitOf = await unitReader(sales.map((sale) => Number(sale.currency)));
	return {
		sales: sales
			.map((sale) => collectionSale(sale, unitOf(Number(sale.currency))))
			.sort((a, b) => b.at - a.at),
		pictures: pictures(soldTokens(sales))
	};
}

export async function loadTransfers(fetch: Fetch, contractId: number, page: number) {
	const body = await indexer<ITransferResponse>(fetch, 'transfers', {
		contractId: String(contractId),
		limit: String(PAGE_SIZE),
		...(page > 1 ? { 'next-token': String((page - 1) * PAGE_SIZE) } : {})
	});
	return { transfers: body.transfers, total: Number(body['total-count']) };
}

/** The pieces with these keys. */
export async function loadPictures(fetch: Fetch, keys: string[]): Promise<Pictures> {
	const ids = [...new Set(keys)];
	if (!ids.length) return {};
	const { tokens } = await indexer<ITokenResponse>(fetch, 'tokens', {
		tokenIds: ids.join(','),
		limit: String(ids.length)
	});
	return pictures(tokens);
}

/** When the first piece was minted, as a block timestamp. */
export async function loadFirstMint(fetch: Fetch, contractId: number, tokenId: string) {
	const { transfers } = await indexer<ITransferResponse>(fetch, 'transfers', {
		contractId: String(contractId),
		tokenId,
		from: zeroAddress,
		limit: '1'
	});
	return transfers.length ? Number(transfers[0].timestamp) : null;
}
