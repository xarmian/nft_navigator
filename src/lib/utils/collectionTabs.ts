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
