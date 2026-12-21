import { error, type ServerLoadEvent } from '@sveltejs/kit';
import {
	loadAllTokens,
	loadCollection,
	loadFirstMint,
	loadListings,
	loadNames
} from '$lib/market/collectionLoad';
import {
	artistLinks,
	countTraits,
	creatorLinks,
	holderCount,
	mintingNow,
	type TraitCounts
} from '$lib/market/collections';
import { orNull } from '$lib/market/load';
import { pictureRatio } from '$lib/market/picture';
import { collectionName, isArt, isNameToken } from '$lib/market/piece';
import { parseCollectionId } from '$lib/utils/loungeIds';
import { parseMetadataObject } from '$lib/utils/collectionSort';
import { getImageUrl } from '$lib/utils/functions';

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const count = (value: unknown) => Number(value) || 0;

// Nothing here depends on the view, so changing views does not load it again.
export const load = async ({ fetch, params }: ServerLoadEvent) => {
	const contractId = parseCollectionId(params.cid);
	if (contractId === null) error(404, 'No collection has this number.');

	const [found, listed] = await Promise.all([
		orNull(loadCollection(fetch, contractId).then((collection) => collection ?? 'none')),
		orNull(loadListings(fetch, contractId))
	]);
	if (found === 'none') error(404, 'No collection has this number.');

	const prices = listed?.filter((p) => p.unit === undefined).map((p) => p.price ?? 0) ?? [];
	const base = {
		contractId,
		now: Date.now(),
		forSale: listed?.length ?? null,
		lowest: prices.length ? Math.min(...prices) : null,
		/** What each piece for sale costs, for the cards that show one. */
		prices: Object.fromEntries(
			(listed ?? []).map(({ tokenId, price, unit }) => [
				tokenId,
				{ price, ...(unit === undefined ? {} : { unit }) }
			])
		)
	};
	if (!found) {
		const name = listed?.[0]?.collection || `Collection ${contractId}`;
		return { ...base, collection: null, name, pageMetaTags: { title: name } };
	}

	const metadata = parseMetadataObject(found.metadata);
	const first = parseMetadataObject(found.firstToken?.metadata);
	const firstName = text(first.name);
	const name = collectionName(found, firstName, contractId);
	const cover = text(found.imageUrl);
	const pieces = count(found.totalSupply) - count(found.burnedSupply);

	const ownTraits = metadata.traitCount as TraitCounts | null | undefined;
	const hasTraits = !!ownTraits && Object.keys(ownTraits).length > 0;
	const countable =
		!hasTraits &&
		!!first.properties &&
		isArt(contractId) &&
		!isNameToken({ contractId, name: firstName });

	const [people, minted, coverRatio, traits] = await Promise.all([
		orNull(loadNames([found.creator])),
		found.firstToken
			? orNull(loadFirstMint(fetch, contractId, String(found.firstToken.tokenId)))
			: null,
		cover && pieces > 1 ? pictureRatio(fetch, cover) : null,
		countable
			? orNull(loadAllTokens(fetch, contractId, { most: 1000 }).then(countTraits))
			: hasTraits
				? ownTraits
				: null
	]);
	const creator = people?.[0];
	const description = text(metadata.description) || text(first.description);

	return {
		...base,
		name,
		collection: {
			// The only piece of a collection is on the page already, so its cover would repeat it.
			cover: pieces > 1 ? cover : '',
			coverRatio,
			description,
			creator: {
				address: found.creator,
				name: creator?.name ?? null,
				location: text(creator?.metadata?.location),
				links: creatorLinks(creator?.metadata)
			},
			pieces,
			burned: count(found.burnedSupply),
			holders: holderCount(found),
			minted,
			minting: mintingNow(found.globalState, Date.now()),
			onHighforge: count(metadata.applicationID) === contractId,
			links: artistLinks(metadata),
			traits: traits ?? {}
		},
		pageMetaTags: {
			title: name,
			description: description || `${name}, an NFT collection on the Voi network.`,
			imageUrl: getImageUrl(cover || text(first.image)) || undefined
		}
	};
};
