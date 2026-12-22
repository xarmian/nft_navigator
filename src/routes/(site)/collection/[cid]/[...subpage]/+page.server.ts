import { redirect, type ServerLoadEvent } from '@sveltejs/kit';
import {
	loadCollectionSales,
	loadHolders,
	loadListings,
	loadPictures,
	loadPieces,
	loadTransfers,
	namesByAddress
} from '$lib/market/collectionLoad';
import {
	groupLog,
	logEntries,
	openSubpage,
	PAGE_SIZE,
	rankHolders,
	readActivity,
	readPieceQuery,
	salesByMonth,
	salesFigures
} from '$lib/market/collections';
import { nameEnvoiPieces, nameOwners, orNull } from '$lib/market/load';
import { pieceKey } from '$lib/market/piece';
import { zeroAddress } from '$lib/data/constants';
import { parseCollectionId } from '$lib/utils/loungeIds';

type Fetch = typeof fetch;

async function pieces(fetch: Fetch, contractId: number, params: URLSearchParams) {
	const query = readPieceQuery(params);
	// The browser knows which wallet is connected, and asks for its pieces itself.
	if (query.show === 'mine') return { view: 'pieces' as const, query, found: null };
	const found = await orNull(loadPieces(fetch, contractId, query));
	if (found) await Promise.all([nameOwners(found.pieces), nameEnvoiPieces(found.pieces)]);
	return { view: 'pieces' as const, query, found };
}

async function forSale(fetch: Fetch, contractId: number) {
	const listed = await orNull(loadListings(fetch, contractId));
	if (listed) await nameEnvoiPieces(listed);
	return {
		view: 'forsale' as const,
		listed: listed?.map((piece) => ({ ...piece, owner: undefined })) ?? null
	};
}

async function holders(fetch: Fetch, contractId: number) {
	const found = await orNull(loadHolders(fetch, contractId));
	const names = await namesByAddress(found?.collectors.map((c) => c.owner) ?? []);
	return {
		view: 'holders' as const,
		holders: found && { list: rankHolders(found.collectors, names), total: found.total }
	};
}

async function activity(fetch: Fetch, contractId: number, params: URLSearchParams) {
	const { salesOnly, page } = readActivity(params);
	const [sold, moved] = await Promise.all([
		orNull(loadCollectionSales(fetch, contractId)),
		salesOnly ? null : orNull(loadTransfers(fetch, contractId, page))
	]);
	const sales = sold?.sales ?? [];
	const start = (page - 1) * PAGE_SIZE;
	const entries = salesOnly
		? sold && sales.slice(start, start + PAGE_SIZE).map((s) => ({ ...s, kind: 'sale' as const }))
		: moved && logEntries(moved.transfers, sales, zeroAddress);

	const ids = [...new Set(entries?.map(pieceKey))];
	const missing = ids.filter((id) => !sold?.pictures[id]);
	const [names, found] = await Promise.all([
		namesByAddress(entries?.flatMap((entry) => [entry.from, entry.to]) ?? []),
		orNull(loadPictures(fetch, missing))
	]);
	const pictures = { ...sold?.pictures, ...found };
	return {
		view: 'activity' as const,
		now: Date.now(),
		salesOnly,
		page,
		figures: sold && salesFigures(sales),
		months: sold && salesByMonth(sales, Date.now()),
		salesFailed: !sold,
		log: entries && {
			groups: groupLog(entries),
			total: salesOnly ? sales.length : (moved?.total ?? 0),
			names,
			pictures: Object.fromEntries(ids.filter((id) => pictures[id]).map((id) => [id, pictures[id]]))
		}
	};
}

export const load = async ({ fetch, params, url }: ServerLoadEvent) => {
	const contractId = parseCollectionId(params.cid);
	// The layout answers with a page that says the collection was not found.
	if (contractId === null) return { view: 'none' as const };
	const opened = openSubpage(contractId, params.subpage);
	if ('redirect' in opened) redirect(308, opened.redirect);
	switch (opened.view) {
		case 'forsale':
			return forSale(fetch, contractId);
		case 'holders':
			return holders(fetch, contractId);
		case 'activity':
			return activity(fetch, contractId, url.searchParams);
		default:
			return pieces(fetch, contractId, url.searchParams);
	}
};
