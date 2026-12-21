import type { ServerLoadEvent } from '@sveltejs/kit';
import { loadForSale, nameEnvoiPieces, orNull } from '$lib/market/load';

export const load = async ({ fetch }: ServerLoadEvent) => {
	const pieces = await orNull(loadForSale(fetch));
	if (pieces) await nameEnvoiPieces(pieces);
	return {
		pageMetaTags: {
			title: 'For sale',
			description: 'Every NFT for sale on the Voi network, by budget, collection and trait.'
		},
		// The cards on this page show a price, not a holder.
		pieces: pieces?.map((piece) => ({ ...piece, owner: undefined })) ?? null
	};
};
