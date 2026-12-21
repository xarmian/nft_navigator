import type { ServerLoadEvent } from '@sveltejs/kit';
import { loadActivity } from '$lib/market/activityLoad';
import { readActivity } from '$lib/market/collections';

export const load = async ({ fetch, url }: ServerLoadEvent) => {
	const { salesOnly, page } = readActivity(url.searchParams);
	return {
		...(await loadActivity(fetch, salesOnly, page)),
		pageMetaTags: {
			title: 'Activity',
			description: 'Every sale and transfer of NFTs on the Voi network, with sales by month.'
		}
	};
};
