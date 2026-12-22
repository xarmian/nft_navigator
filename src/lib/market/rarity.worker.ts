import type { Token } from '$lib/data/types';
import { calculateTokenRanks, type IToken } from '$lib/utils/mimir';
import { parseMetadataObject } from '$lib/utils/collectionSort';
import type { TraitCounts } from './collections';
import { plain } from './piece';

export type RankRequest = { tokens: IToken[]; traits: TraitCounts };

/** Compares every piece with every other, which would freeze the page for a large collection. */
self.onmessage = ({ data }: MessageEvent<RankRequest>) => {
	const tokens = data.tokens.map((token) => {
		const metadata = parseMetadataObject(token.metadata);
		return {
			...token,
			metadata,
			// The search in this order runs in the browser, and looks through these.
			traits: Object.entries(metadata.properties ?? {}).map(
				([name, value]) => `${name}: ${plain(value)}`
			),
			rank: null
		};
	}) as unknown as Token[];
	calculateTokenRanks(tokens, data.traits);
	self.postMessage(tokens.sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity)));
};
