import { error, type ServerLoadEvent } from '@sveltejs/kit';
import { lookupToken } from '$lib/utils/indexer';
import { orNull } from '$lib/market/load';
import {
	loadRank,
	loadTokenCollection,
	loadTokenHistory,
	loadTokenListing,
	previewImage,
	requestListings,
	text
} from '$lib/market/walletLoad';
import { tokenTitle, traitList } from '$lib/market/wallets';

export const load = async ({ params, fetch }: ServerLoadEvent) => {
	const tokenId = params.tokenid;
	if (!/^\d+$/.test(params.cid ?? '') || !tokenId) throw error(404, 'Token not found');
	const contractId = Number(params.cid);

	// The history can take longer than the rest, so the page does not wait for it.
	const history = orNull(loadTokenHistory(fetch, contractId, tokenId));
	const listings = requestListings(fetch, contractId, tokenId);
	listings.catch(() => {});
	const [result, collection] = await Promise.all([
		lookupToken({ contractId, tokenId, fetch }),
		orNull(loadTokenCollection(fetch, contractId))
	]);
	if (result.status === 'missing') throw error(404, 'Token not found');
	if (result.status === 'failed') throw error(503, 'Token details could not be loaded');

	// With the listing on the token, the price is there from the first paint. Without it the token
	// view looks for one in the browser, where it can also see Arcpay listings.
	const token = {
		...result.token,
		marketData: await orNull(loadTokenListing(fetch, result.token, listings))
	};
	const name = tokenTitle(token, collection);

	return {
		token,
		collection: collection && { ...collection, traitCount: null },
		traits: traitList(token.metadata, collection?.traitCount, collection?.supply),
		history,
		rank: orNull(loadRank(fetch, collection, tokenId)),
		now: Date.now(),
		pageMetaTags: {
			title: name,
			description:
				text(token.metadata?.description) ||
				`${name}, a piece of ${collection?.name ?? 'a collection'} on the Voi network.`,
			imageUrl: previewImage(token.metadata?.envoiMetadata?.avatar ?? token.metadata?.image)
		}
	};
};
