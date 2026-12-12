import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import * as tabs from './collectionTabs.ts';

test('Burned accepts both the raw flag and the normalized token value', () => {
	assert.deepEqual([true, 'true', false, 'false'].filter(tabs.isBurned), [true, 'true']);
});

test('token queries use the indexer filters for the requested tab', () => {
	assert.deepEqual(tabs.tokenFilters('burned', 'owner'), { isBurned: true });
	assert.deepEqual(tabs.tokenFilters('mine', 'owner'), { owner: 'owner' });
	assert.deepEqual(tabs.tokenFilters('tokens', 'owner'), {});
});

test('All Tokens uses the bare collection URL and accepts the loader default', () => {
	assert.equal(tabs.tabPath('404543', 'tokens'), '/collection/404543');
	assert.equal(tabs.tabFromSubpage(''), 'tokens');
	assert.equal(tabs.tabFromSubpage('tokens'), 'tokens');
	assert.equal(tabs.tabTitle('tokens', 'Pizza Pets'), 'Pizza Pets');
});

test('every named collection tab round-trips with its own page title', () => {
	const labels = {
		forsale: 'For Sale',
		mine: 'Mine',
		ranking: 'Ranking',
		transactions: 'Transactions',
		collectors: 'Collectors',
		burned: 'Burned Tokens',
		analytics: 'Analytics',
		feed: 'Feed'
	};
	for (const [id, label] of Object.entries(labels)) {
		const path = tabs.tabPath('404543', id);
		assert.equal(path, '/collection/404543/' + id);
		assert.equal(tabs.tabFromSubpage(path.split('/').pop()), id);
		assert.equal(tabs.tabTitle(id, 'Pizza Pets'), label + ' | Pizza Pets');
	}
});

test('a token page advances only its own list and cursor, even if the tab changed', () => {
	const all = { tokens: [{ tokenId: '2' }], nextToken: 'all-2' };
	const pages = tabs.tokenPages(all);
	assert.equal(pages.mine.nextToken, null);
	assert.equal(pages.burned.nextToken, null);
	pages.mine = { tokens: [{ tokenId: '90' }], nextToken: 'mine-2' };
	pages.burned = { tokens: [{ tokenId: '1' }], nextToken: null };
	pages.tokens = tabs.appendTokenPage(pages.tokens, {
		tokens: [{ tokenId: '2' }, { tokenId: '3' }],
		nextToken: 'all-3'
	});
	assert.deepEqual(pages.tokens, {
		tokens: [{ tokenId: '2' }, { tokenId: '3' }],
		nextToken: 'all-3'
	});
	assert.equal(pages.mine.nextToken, 'mine-2');
	assert.equal(pages.burned.nextToken, null);
	assert.equal(pages.ranking.nextToken, 'all-2');
});

test('the active tab selects the matching search, token or listing cursor', () => {
	const pages = tabs.tokenPages({ tokens: [], nextToken: 'all-2' });
	const search = { tokens: [], nextToken: 'search-2' };
	pages.mine.nextToken = 'mine-2';
	assert.equal(tabs.tabCursor('tokens', pages, 'sale-2'), 'all-2');
	assert.equal(tabs.tabCursor('mine', pages, 'sale-2'), 'mine-2');
	assert.equal(tabs.tabCursor('burned', pages, 'sale-2'), null);
	assert.equal(tabs.tabCursor('forsale', pages, 'sale-2'), 'sale-2');
	assert.equal(tabs.tabCursor('collectors', pages, 'sale-2'), null);
	assert.equal(tabs.tabCursor('tokens', { ...pages, tokens: search }, 'sale-2'), 'search-2');
});

test('only same-collection tab navigation bypasses the blocking spinner', () => {
	const route = { id: '/(site)/collection/[cid]/[...subpage]' };
	const all = { route, params: { cid: '404543', subpage: '' } };
	const burned = { route, params: { ...all.params, subpage: 'burned' } };
	assert.equal(tabs.isCollectionTabChange(all, burned), true);
	assert.equal(tabs.isCollectionTabChange(burned, all), true);
	assert.equal(tabs.isCollectionTabChange(burned, { route, params: { cid: '894888' } }), false);
	assert.equal(
		tabs.isCollectionTabChange(all, { route: { id: '/token' }, params: all.params }),
		false
	);
	assert.equal(tabs.isCollectionTabChange(null, all), false);
});

test('extra loaded listings survive a tab change but not a refresh of the same tab', () => {
	assert.equal(tabs.keepLoadedListings(true, 'forsale', 'tokens'), true);
	// After a purchase the route reloads in place; the sold listing must not stay for sale.
	assert.equal(tabs.keepLoadedListings(true, 'forsale', 'forsale'), false);
	assert.equal(tabs.keepLoadedListings(false, 'forsale', 'tokens'), false);
});

test('a same-tab reload replaces all paged lists and preserves Ranking', () => {
	const pages = tabs.tokenPages({ tokens: ['old', 'page two'], nextToken: 'all-3' });
	pages.mine = { tokens: ['mine'], nextToken: 'mine-2' };
	pages.burned = { tokens: ['burned'], nextToken: 'burned-2' };
	pages.ranking = { tokens: ['ranked'], nextToken: null };
	const keys = { tokens: 'search', mine: 'search', burned: 'search' };
	const first = { tokens: ['fresh'], nextToken: 'fresh-2' };

	const result = tabs.refreshTokenPages('tokens', 'tokens', pages, keys, first);
	assert.equal(result.refreshed, true);
	assert.deepEqual(result.pages, {
		tokens: first,
		mine: { tokens: [], nextToken: null },
		burned: { tokens: [], nextToken: null },
		ranking: { tokens: ['ranked'], nextToken: null }
	});
	assert.deepEqual(result.pageKeys, {});
});

test('initial data and tab changes keep loaded pages, cursors, and query keys', () => {
	const pages = tabs.tokenPages({ tokens: ['one', 'two'], nextToken: 'all-3' });
	pages.mine = { tokens: ['mine'], nextToken: 'mine-2' };
	pages.burned = { tokens: ['burned'], nextToken: 'burned-2' };
	const pageKeys = { tokens: 'search', mine: 'owner:search', burned: 'search' };
	const before = structuredClone({ pages, pageKeys });
	const first = { tokens: ['fresh'], nextToken: 'fresh-2' };

	for (const previous of [undefined, 'tokens']) {
		const result = tabs.refreshTokenPages(previous, 'mine', pages, pageKeys, first);
		assert.deepEqual(result, { refreshed: false, ...before });
	}
});

test('a reload on Mine clears the owner-prefixed key', () => {
	const first = { tokens: ['one'], nextToken: null };
	const pages = tabs.tokenPages(first);
	const keys = { mine: 'owner:search' };
	const result = tabs.refreshTokenPages('mine', 'mine', pages, keys, first);
	assert.equal(result.refreshed, true);
	assert.equal(result.pageKeys.mine, undefined);
});
