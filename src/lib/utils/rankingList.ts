// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { parseTokenNumberQuery } from './tokenNumberSearch.ts';

export type RankableToken = {
	tokenId: string | number;
	owner?: string;
	ownerNFD?: string | null;
	contractId?: number;
	traits?: string[];
	metadata?: { name?: string; envoiName?: string; properties?: Record<string, string> } | null;
};

/**
 * Filter the full Ranking list locally by search text (name, trait, token id, owner,
 * owner NFD, Envoi name) and trait filters. A token-number query such as `DORKS #2`
 * also matches that exact token id.
 */
export function filterRankingTokens<T extends RankableToken>(
	tokens: T[],
	searchText: string,
	filters: Record<string, string>
): T[] {
	const hasFilters = Object.values(filters ?? {}).some((v) => v !== '');
	if (searchText === '' && !hasFilters) return tokens;
	const q = searchText.toLowerCase();
	const tokenNumber = parseTokenNumberQuery(searchText);
	return tokens.filter((token) => {
		const searchMatch =
			!searchText ||
			token.metadata?.name?.toLowerCase().includes(q) ||
			token.traits?.some((trait) => trait.toLowerCase().includes(q)) ||
			token.tokenId.toString().includes(q) ||
			(tokenNumber !== null && String(token.tokenId) === String(tokenNumber)) ||
			token.owner?.toLowerCase().includes(q) ||
			token.ownerNFD?.toLowerCase().includes(q) ||
			(token.contractId === 797609 && token.metadata?.envoiName?.toLowerCase().includes(q));
		const filterMatch = Object.entries(filters ?? {}).every(
			([key, value]) => value === '' || token.metadata?.properties?.[key] === value
		);
		return Boolean(searchMatch) && filterMatch;
	});
}

/**
 * The list the Ranking tab renders. Once the full collection is loaded, Ranking renders
 * its own list, filtered locally, so whatever a search, clear or Load more writes to the
 * shared paged list cannot shrink it. Before that it shows the shared list.
 */
export function rankingViewTokens<T extends RankableToken>(state: {
	rankingLoaded: boolean;
	rankingTokens: T[];
	sharedTokens: T[];
	searchText: string;
	filters: Record<string, string>;
}): T[] {
	if (!state.rankingLoaded) return state.sharedTokens;
	return filterRankingTokens(state.rankingTokens, state.searchText, state.filters);
}
