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
