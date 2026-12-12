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
