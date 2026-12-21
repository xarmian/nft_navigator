import algosdk from 'algosdk';
import { getCurrency } from '$lib/utils/currency';
import { getEnvoiNames, resolveEnvoiToken } from '$lib/utils/envoi';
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
import { zeroAddress } from '$lib/data/constants';
import {
	ENVOI_NAMES,
	isArt,
	isHidden,
	isNameToken,
	pieceFromListing,
	pieceFromToken,
	pieceKey
} from './piece';
import type { Piece } from './piece';
import type { Unit } from './price';

type Fetch = typeof fetch;

/** Long enough for a slow answer, short enough that one stuck request does not hold up a page. */
const REQUEST_TIMEOUT = 8000;
const NAME_TIMEOUT = 2500;

async function indexer<T>(fetch: Fetch, path: string, params: Record<string, string>): Promise<T> {
	const response = await fetch(`${mimirBaseURL}/${path}?${new URLSearchParams(params)}`, {
		signal: AbortSignal.timeout(REQUEST_TIMEOUT)
	});
	if (!response.ok) throw new Error(`The indexer answered ${response.status} for ${path}.`);
	return response.json();
}

/** The value, or null when the request failed. The page decides what to say about it. */
export async function orNull<T>(request: Promise<T>): Promise<T | null> {
	try {
		return await request;
	} catch (error) {
		console.error('Request failed:', error);
		return null;
	}
}

/** Names are an extra. When they are slow the page goes ahead with addresses. */
async function withinNameTimeout<T>(request: Promise<T[]>): Promise<T[]> {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const deadline = new Promise<T[]>((resolve) => {
		timer = setTimeout(() => resolve([]), NAME_TIMEOUT);
	});
	try {
		return await Promise.race([request, deadline]);
	} catch {
		return [];
	} finally {
		clearTimeout(timer);
	}
}

/** A page does not wait longer for a currency, and says that the price is not known. */
const UNIT_TIMEOUT = 4000;

/** Undefined for VOI, which every price is in unless it says otherwise. */
export async function unitReader(currencies: number[]) {
	const units = new Map<number, Unit | null | undefined>();
	await Promise.all(
		[...new Set(currencies)].map(async (id) => {
			if (id === 0) return;
			const currency = await Promise.race([
				getCurrency(id).catch(() => null),
				new Promise<null>((resolve) => setTimeout(resolve, UNIT_TIMEOUT, null))
			]);
			units.set(
				id,
				!currency
					? null
					: currency.assetId === 0
						? undefined
						: { symbol: currency.symbol || currency.unitName, decimals: currency.decimals }
			);
		})
	);
	return (id: number) => units.get(id);
}

/** Every piece that can be bought now, newest listing first. */
export async function loadForSale(fetch: Fetch): Promise<Piece[]> {
	const listings: IListingResponse['listings'] = [];
	let cursor: string | null = null;
	for (let page = 0; page < 5; page++) {
		const params: Record<string, string> = {
			active: 'true',
			limit: '1000',
			includes: 'token,collection'
		};
		if (cursor) params['next-token'] = cursor;
		const body: IListingResponse = await indexer(fetch, 'mp/listings', params);
		listings.push(...body.listings);
		cursor = body['next-token'];
		if (!cursor) break;
	}

	const addresses = new Map<number, string>();
	const marketAddress = (id: number) => {
		let address = addresses.get(id);
		if (!address) {
			address = algosdk.getApplicationAddress(id).toString();
			addresses.set(id, address);
		}
		return address;
	};

	const unitOf = await unitReader(listings.map((listing) => Number(listing.currency)));
	const pieces = new Map<string, Piece>();
	for (const listing of listings) {
		if (isHidden(Number(listing.collectionId))) continue;
		const piece = pieceFromListing(listing, marketAddress);
		if (!piece) continue;
		const unit = unitOf(Number(listing.currency));
		if (unit !== undefined) piece.unit = unit;
		const key = pieceKey(piece);
		const known = pieces.get(key);
		if (!known || (piece.listedAt ?? 0) > (known.listedAt ?? 0)) pieces.set(key, piece);
	}
	return [...pieces.values()].sort((a, b) => (b.listedAt ?? 0) - (a.listedAt ?? 0));
}

/** enVoi name tokens all carry the same metadata, so ask enVoi which name each one is. */
export async function nameEnvoiPieces(pieces: Piece[]): Promise<void> {
	const names = pieces.filter((piece) => piece.contractId === ENVOI_NAMES);
	if (!names.length) return;
	const results = await withinNameTimeout(resolveEnvoiToken(names.map((piece) => piece.tokenId)));
	const byId = new Map(results.map((result) => [result.token_id, result.name]));
	for (const piece of names) piece.name = byId.get(piece.tokenId) || piece.name;
}

export async function loadCollections(fetch: Fetch): Promise<ICollection[]> {
	const body = await indexer<ICollectionResponse>(fetch, 'collections', {
		limit: '1000',
		includes: 'unique-owners'
	});
	return body.collections;
}

export async function loadSales(fetch: Fetch, limit: number) {
	const body = await indexer<ISaleResponse>(fetch, 'mp/sales', { limit: String(limit) });
	return body.sales as (ISaleResponse['sales'][number] & { token?: IToken })[];
}

/** The latest pieces to be minted, newest first, leaving out names and locked balances. */
export async function loadNewPieces(
	fetch: Fetch,
	{ count, perCollection }: { count: number; perCollection: number }
): Promise<Piece[]> {
	const { transfers } = await indexer<ITransferResponse>(fetch, 'transfers', {
		from: zeroAddress,
		limit: '500'
	});
	const used = new Map<number, number>();
	const ids: string[] = [];
	const mintedAt = new Map<string, number>();
	for (const transfer of transfers) {
		const contractId = Number(transfer.contractId);
		const already = used.get(contractId) ?? 0;
		if (!isArt(contractId) || already >= perCollection) continue;
		used.set(contractId, already + 1);
		const id = `${contractId}_${transfer.tokenId}`;
		ids.push(id);
		mintedAt.set(id, Number(transfer.timestamp));
		// A few spares, in case some have no picture or were burned.
		if (ids.length === count * 3) break;
	}
	if (!ids.length) return [];
	const { tokens } = await indexer<ITokenResponse>(fetch, 'tokens', {
		tokenIds: ids.join(','),
		limit: String(ids.length)
	});
	return tokens
		.filter((token) => String(token.isBurned) !== 'true')
		.map((token) =>
			pieceFromToken(token, Number(token.contractId), token.tokenId, { name: token.collectionName })
		)
		.filter((piece) => piece.image && !isNameToken(piece))
		.map((piece) => ({ ...piece, mintedAt: mintedAt.get(pieceKey(piece)) }))
		.sort((a, b) => ids.indexOf(pieceKey(a)) - ids.indexOf(pieceKey(b)))
		.slice(0, count);
}

export async function nameOwners(pieces: Piece[]): Promise<void> {
	const owners = [...new Set(pieces.flatMap((piece) => (piece.owner ? [piece.owner] : [])))];
	if (!owners.length) return;
	const names = await withinNameTimeout(getEnvoiNames(owners));
	const byAddress = new Map(names.map((entry) => [entry.address, entry.name]));
	for (const piece of pieces) {
		const name = piece.owner && byAddress.get(piece.owner);
		if (name) piece.ownerName = name;
	}
}
