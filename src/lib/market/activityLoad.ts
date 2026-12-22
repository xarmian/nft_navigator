import { zeroAddress } from '$lib/data/constants';
import type { ISaleResponse, ITransferResponse } from '$lib/utils/mimir';
import { collectSales, type SaleRecord } from './activity';
import { indexer, loadPictures, namesByAddress } from './collectionLoad';
import {
	collectionSale,
	groupLog,
	logEntries,
	PAGE_SIZE,
	salesByMonth,
	salesFigures
} from './collections';
import { nameEnvoiPieces, orNull, unitReader } from './load';
import { isHidden, pieceKey } from './piece';

type Fetch = typeof fetch;

/** The most the indexer gives in one answer. */
const MOST = 1000;
/** Reading every sale takes seconds, so an answer serves the visits of the next minutes too. */
const SALES_KEPT = 2 * 60 * 1000;

async function toRecords(sales: ISaleResponse['sales']): Promise<SaleRecord[]> {
	const unitOf = await unitReader(sales.map((sale) => Number(sale.currency)));
	return sales.map((sale) => ({
		...collectionSale(sale, unitOf(Number(sale.currency))),
		round: Number(sale.round)
	}));
}

/** Every sale of one collection, or of all of them, newest first. */
export async function loadSales(fetch: Fetch, contractId: number | null): Promise<SaleRecord[]> {
	const sales = await collectSales(async (until) => {
		const body = await indexer<ISaleResponse>(fetch, 'mp/sales', {
			limit: String(MOST),
			...(contractId === null ? {} : { collectionId: String(contractId) }),
			...(until === null ? {} : { 'max-time': String(until) })
		});
		return { sales: body.sales, total: Number(body['total-count']) };
	});
	return toRecords(sales);
}

let kept: { at: number; sales: Promise<SaleRecord[]> } | null = null;

export function loadEverySale(fetch: Fetch): Promise<SaleRecord[]> {
	if (kept && Date.now() - kept.at < SALES_KEPT) return kept.sales;
	const request = { at: Date.now(), sales: loadSales(fetch, null) };
	kept = request;
	request.sales.catch(() => {
		if (kept === request) kept = null;
	});
	return request.sales;
}

/** One page of transfers. Those that were sales say so, and carry the price. */
async function loadMoves(fetch: Fetch, page: number) {
	const { transfers, 'total-count': total } = await indexer<ITransferResponse>(fetch, 'transfers', {
		limit: String(PAGE_SIZE),
		...(page > 1 ? { 'next-token': String((page - 1) * PAGE_SIZE) } : {})
	});
	if (!transfers.length) return { entries: [], total: Number(total) };
	const times = transfers.map((transfer) => Number(transfer.timestamp));
	const { sales } = await indexer<ISaleResponse>(fetch, 'mp/sales', {
		'min-time': String(Math.min(...times)),
		'max-time': String(Math.max(...times)),
		limit: String(MOST)
	});
	return {
		entries: logEntries(transfers, await toRecords(sales), zeroAddress),
		total: Number(total)
	};
}

export async function loadActivity(fetch: Fetch, salesOnly: boolean, page: number) {
	const now = Date.now();
	const every = orNull(loadEverySale(fetch));
	const start = (page - 1) * PAGE_SIZE;
	const [sales, found] = await Promise.all([
		every,
		salesOnly
			? every.then(
					(sales) =>
						sales && {
							entries: sales
								.slice(start, start + PAGE_SIZE)
								.map(({ round: _round, ...sale }) => ({ ...sale, kind: 'sale' as const })),
							total: sales.length
						}
				)
			: orNull(loadMoves(fetch, page))
	]);
	const entries = found?.entries.filter((entry) => !isHidden(entry.contractId)) ?? [];
	const [names, pictures] = await Promise.all([
		namesByAddress(entries.flatMap((entry) => [entry.from, entry.to])),
		orNull(loadPictures(fetch, entries.map(pieceKey)))
	]);
	const named = Object.entries(pictures ?? {}).map(([key, picture]) => {
		const [contractId, tokenId] = key.split('_');
		return { ...picture, contractId: Number(contractId), tokenId };
	});
	await nameEnvoiPieces(named);
	for (const piece of named) pictures![pieceKey(piece)].name = piece.name;
	return {
		now,
		salesOnly,
		page,
		figures: sales && salesFigures(sales),
		months: sales && salesByMonth(sales, now),
		salesFailed: !sales,
		log: found && { groups: groupLog(entries), total: found.total, names, pictures: pictures ?? {} }
	};
}
