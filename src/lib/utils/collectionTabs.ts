import type { NavigationTarget } from '@sveltejs/kit';

// The indexer sends a boolean. processTokenResponse converts it to a string.
export function isBurned(value: boolean | string): boolean {
	return value === true || value === 'true';
}

export function tokenFilters(tab: string, owner?: string) {
	if (tab === 'burned') return { isBurned: true };
	if (tab === 'mine') return { owner };
	return {};
}

export const tabNames = {
	tokens: 'All Tokens',
	forsale: 'For Sale',
	mine: 'Mine',
	ranking: 'Ranking',
	transactions: 'Transactions',
	collectors: 'Collectors',
	burned: 'Burned Tokens',
	analytics: 'Analytics',
	feed: 'Feed'
};

export type CollectionTab = keyof typeof tabNames;

export function tabFromSubpage(subpage?: string): CollectionTab {
	return subpage && Object.hasOwn(tabNames, subpage) ? (subpage as CollectionTab) : 'tokens';
}

export function tabPath(contractId: string, tab: string): string {
	return `/collection/${contractId}${tab === 'tokens' ? '' : '/' + tab}`;
}

export function tabTitle(tab: string, collection: string): string {
	const id = tabFromSubpage(tab);
	return id === 'tokens' ? collection : `${tabNames[id]} | ${collection}`;
}

type RouteTarget = Pick<NavigationTarget, 'route' | 'params'> | null;

export function isCollectionTabChange(from: RouteTarget, to: RouteTarget): boolean {
	return (
		from?.route.id === '/(site)/collection/[cid]/[...subpage]' &&
		to?.route.id === from.route.id &&
		!!from.params?.cid &&
		from.params.cid === to.params?.cid
	);
}

type TokenPage<T> = { tokens: T[]; nextToken: string | null };
export type PagedTab = 'tokens' | 'mine' | 'burned';

export function isPagedTab(tab: string): tab is PagedTab {
	return tab === 'tokens' || tab === 'mine' || tab === 'burned';
}

export function tokenPages<T>(first: TokenPage<T>): Record<PagedTab | 'ranking', TokenPage<T>> {
	return {
		tokens: first,
		mine: { tokens: [], nextToken: null },
		burned: { tokens: [], nextToken: null },
		ranking: { ...first }
	};
}

export function tabCursor<T>(
	tab: string,
	pages: ReturnType<typeof tokenPages<T>>,
	listingsNextToken: string | null
): string | null {
	if (tab === 'forsale') return listingsNextToken;
	return isPagedTab(tab) || tab === 'ranking' ? pages[tab].nextToken : null;
}

export function appendTokenPage<T extends { tokenId: string }>(
	page: TokenPage<T>,
	more: TokenPage<T>
): TokenPage<T> {
	// A token pinned by a number search can also occur on a later page.
	const seen = new Set(page.tokens.map((token) => token.tokenId));
	return {
		tokens: [...page.tokens, ...more.tokens.filter((token) => !seen.has(token.tokenId))],
		nextToken: more.nextToken
	};
}

// A tab change reloads the route too, and must not drop listings loaded past page one.
// A reload of the same tab follows a purchase or a wallet change, so page one replaces them.
export function keepLoadedListings(expanded: boolean, shownTab: string, nextTab: string): boolean {
	return expanded && shownTab !== nextTab;
}

export function refreshTokenPages<T>(
	previousTab: string | undefined,
	nextTab: string,
	pages: ReturnType<typeof tokenPages<T>>,
	pageKeys: Partial<Record<PagedTab, string>>,
	first: TokenPage<T>
): { refreshed: boolean; pages: typeof pages; pageKeys: typeof pageKeys } {
	if (previousTab !== nextTab) return { refreshed: false, pages, pageKeys };
	return {
		refreshed: true,
		pages: { ...tokenPages(first), ranking: pages.ranking },
		pageKeys: {}
	};
}
