import type { PageLoadEvent } from './$types';
import { supabaseImageUrl } from '$lib/data/constants';
import type { NMessage } from '$lib/data/types';
import { loadCollection, loadNames } from '$lib/market/collectionLoad';
import { holderCount } from '$lib/market/collections';
import { orNull } from '$lib/market/load';
import { readFeed } from '$lib/market/lounge';
import { collectionName, shortAddress } from '$lib/market/piece';
import { parseMetadataObject } from '$lib/utils/collectionSort';
import { getImageUrl } from '$lib/utils/functions';

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

async function about(fetch: PageLoadEvent['fetch'], contractId: number) {
	const found = await loadCollection(fetch, contractId);
	if (!found) return 'none' as const;
	const first = parseMetadataObject(found.firstToken?.metadata);
	return {
		contractId,
		name: collectionName(found, text(first.name), contractId),
		image: text(found.imageUrl) || text(first.image),
		pieces: (Number(found.totalSupply) || 0) - (Number(found.burnedSupply) || 0),
		holders: holderCount(found)
	};
}

export const load = async ({ data, params, fetch }: PageLoadEvent) => {
	const feed = readFeed(params.cid);
	const messages: NMessage[] = data.server_data.messages;
	const [found, names] = await Promise.all([
		feed?.kind === 'collection' ? orNull(about(fetch, feed.contractId)) : null,
		orNull(
			loadNames(
				messages.flatMap((message) => [
					message.walletId,
					...(message.comments ?? []).map((comment) => comment.walletId)
				])
			)
		)
	]);
	const people = Object.fromEntries(
		(names ?? []).map(({ address, name, metadata }) => [
			address,
			{ name, avatar: metadata?.avatar ?? '' }
		])
	);
	const collection = found === 'none' ? null : found;

	const pageMetaTags = {
		title: collection ? `${collection.name} lounge` : 'Lounge',
		description: collection
			? `Posts from people who hold a piece of ${collection.name}.`
			: 'Where people who collect NFTs on the Voi network talk.',
		imageUrl: getImageUrl(collection?.image ?? '') || undefined
	};
	const [post] = messages;
	if (data.server_data.messageId && messages.length === 1) {
		const author = people[post.walletId];
		pageMetaTags.title = `${author?.name || shortAddress(post.walletId)} in the lounge`;
		if (post.message) pageMetaTags.description = post.message;
		if (post.images?.length) pageMetaTags.imageUrl = `${supabaseImageUrl}/${post.images[0]}`;
	}

	return {
		...data,
		feed,
		now: Date.now(),
		people,
		collection,
		missing: feed === null || found === 'none',
		pageMetaTags
	};
};
