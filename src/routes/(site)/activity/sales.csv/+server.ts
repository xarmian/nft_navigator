import { error, type RequestEvent } from '@sveltejs/kit';
import { salesCsv } from '$lib/market/activity';
import { loadEverySale, loadSales } from '$lib/market/activityLoad';
import { orNull } from '$lib/market/load';
import { parseCollectionId } from '$lib/utils/loungeIds';

/** Every sale as a spreadsheet, or those of the collection in the address. */
export const GET = async ({ fetch, url }: RequestEvent) => {
	const asked = url.searchParams.get('collection');
	const contractId = parseCollectionId(asked);
	if (asked !== null && contractId === null) error(400, 'No collection has this number.');
	const sales = await orNull(
		contractId === null ? loadEverySale(fetch) : loadSales(fetch, contractId)
	);
	if (!sales) error(502, 'The sales did not load. Try again in a moment.');
	const day = new Date().toISOString().slice(0, 10).replaceAll('-', '');
	return new Response(salesCsv(sales), {
		headers: {
			'content-type': 'text/csv; charset=utf-8',
			'content-disposition': `attachment; filename="sales_${contractId ?? 'all'}_${day}.csv"`
		}
	});
};
