import type { ISale } from '$lib/utils/mimir';
import type { CollectionSale } from './collections';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { csvCell, viewPath } from './collections.ts';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { formatAmount } from './price.ts';

/** Where the old analytics page has gone. It took a word and then the number of a collection. */
export function oldAnalyticsPath(rest: string | undefined): string {
	const id = (rest ?? '').split('/').find((part) => /^[1-9]\d{0,15}$/.test(part));
	return id ? viewPath(id, 'activity') : '/activity';
}

const saleKey = (sale: Pick<ISale, 'transactionId' | 'collectionId' | 'tokenId'>) =>
	`${sale.transactionId}_${sale.collectionId}_${sale.tokenId}`;

/**
 * Every sale, newest first. The cursor of the indexer leaves some out, so each answer after the
 * first covers everything up to the time of the oldest sale so far.
 */
export async function collectSales<T extends ISale>(
	ask: (until: number | null) => Promise<{ sales: T[]; total: number }>,
	most = 20
): Promise<T[]> {
	const found = new Map<string, T>();
	let until: number | null = null;
	for (let page = 0; page < most; page++) {
		const { sales, total } = await ask(until);
		const before = found.size;
		for (const sale of sales) found.set(saleKey(sale), sale);
		if (found.size === before || sales.length >= total) break;
		until = Math.min(...sales.map((sale) => Number(sale.timestamp)));
	}
	return [...found.values()].sort((a, b) => Number(b.timestamp) - Number(a.timestamp));
}

export type SaleRecord = CollectionSale & { round: number };

export function salesCsv(sales: SaleRecord[]): string {
	return [
		[
			'Date/Time',
			'Block',
			'Transaction ID',
			'Collection',
			'Token',
			'Seller',
			'Buyer',
			'Amount',
			'Currency'
		],
		...sales.map(({ at, round, id, contractId, tokenId, from, to, price, unit }) => [
			new Date(at * 1000).toISOString(),
			round,
			id,
			contractId,
			tokenId,
			from,
			to,
			// Without a readable currency the number of decimals is unknown too.
			unit === null ? price : formatAmount(price, unit?.decimals).replaceAll(',', ''),
			unit === null ? 'Unknown' : (unit?.symbol ?? 'VOI')
		])
	]
		.map((row) => row.map(csvCell).join(','))
		.join('\n');
}
