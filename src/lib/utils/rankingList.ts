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
 * Whether the full Ranking list belongs to the collection on screen. The page component is
 * reused when navigation moves to another collection, so a list loaded for one collection
 * must not count as loaded for the next.
 */
export function isRankingLoadedFor(
	loadedFor: string | null,
	collectionId: string | null | undefined
): boolean {
	return loadedFor !== null && collectionId != null && loadedFor === collectionId;
}

/**
 * Whether to start loading the full Ranking list: on the Ranking tab, when it is not yet
 * loaded for this collection and no load for this collection is already in flight.
 */
export function shouldStartRankingLoad(state: {
	view: string;
	collectionId: string | null | undefined;
	loadedFor: string | null;
	loadingFor: string | null;
}): boolean {
	if (state.view !== 'ranking' || state.collectionId == null) return false;
	if (isRankingLoadedFor(state.loadedFor, state.collectionId)) return false;
	return state.loadingFor !== state.collectionId;
}

/**
 * Whether a finished full-list load may be kept: only while the page still shows the
 * collection it was started for.
 */
export function acceptRankingLoad(state: {
	requestedFor: string;
	collectionId: string | null | undefined;
}): boolean {
	return state.collectionId != null && state.requestedFor === state.collectionId;
}

/**
 * The list the Ranking tab renders. Once the full collection is loaded, Ranking renders
 * its own list, filtered locally, so whatever a search, clear or Load more writes to the
 * shared paged list cannot shrink it. Before that, or when the full list belongs to
 * another collection, it shows the shared list.
 */
export function rankingViewTokens<T extends RankableToken>(state: {
	rankingLoadedFor: string | null;
	collectionId: string | null | undefined;
	rankingTokens: T[];
	sharedTokens: T[];
	searchText: string;
	filters: Record<string, string>;
}): T[] {
	if (!isRankingLoadedFor(state.rankingLoadedFor, state.collectionId)) return state.sharedTokens;
	return filterRankingTokens(state.rankingTokens, state.searchText, state.filters);
}
