import type { ServerLoadEvent } from '@sveltejs/kit';
import { collectionEntries } from '$lib/market/collections';
import { loadCollections, loadForSale, orNull } from '$lib/market/load';

export const load = async ({ fetch }: ServerLoadEvent) => {
	const [collections, listed] = await Promise.all([
		orNull(loadCollections(fetch)),
		orNull(loadForSale(fetch))
	]);
	return {
		pageMetaTags: {
			title: 'Collections',
			description: 'Every NFT collection on the Voi network, from large sets to single works.'
		},
		entries: collections && collectionEntries(collections, listed)
	};
};
