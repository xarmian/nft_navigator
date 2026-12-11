import { test } from 'node:test';
import assert from 'node:assert/strict';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { isActiveQuery, queryKey, createLatestGate, searchView } from './tokenSearch.ts';

test('isActiveQuery: empty search and filters is inactive', () => assert.equal(isActiveQuery('', {}), false));
test('isActiveQuery: whitespace search with empty filters is inactive', () => assert.equal(isActiveQuery('   ', { a: '', b: '' }), false));
test('isActiveQuery: non-empty search is active', () => assert.equal(isActiveQuery(' cat ', {}), true));
test('isActiveQuery: a non-empty filter is active', () => assert.equal(isActiveQuery('', { a: '', b: 'x' }), true));

test('queryKey: drops empty filters and sorts keys', () => assert.equal(queryKey('', { a: '', b: 'x' }), queryKey('', { b: 'x' })));
test('queryKey: key order does not matter', () => assert.equal(queryKey('q', { b: '2', a: '1' }), queryKey('q', { a: '1', b: '2' })));
test('queryKey: trims the search text', () => assert.equal(queryKey('  q ', {}), queryKey('q', {})));
test('queryKey: different search gives a different key', () => assert.notEqual(queryKey('q', {}), queryKey('r', {})));
test('queryKey: different filter value gives a different key', () => assert.notEqual(queryKey('', { a: '1' }), queryKey('', { a: '2' })));
test('queryKey: empty query equals all-empty filters', () => assert.equal(queryKey('', {}), queryKey(' ', { a: '' })));

test('createLatestGate: only the newest ticket is latest', () => {
	const gate = createLatestGate();
	const first = gate.begin();
	const second = gate.begin();
	assert.ok(second > first);
	assert.equal(gate.isLatest(first), false);
	assert.equal(gate.isLatest(second), true);
});

test('searchView: inactive is unfiltered', () => assert.equal(searchView({ active: false, status: 'loaded', count: 0 }), 'unfiltered'));
test('searchView: inactive while loading is unfiltered', () => assert.equal(searchView({ active: false, status: 'loading', count: 0 }), 'unfiltered'));
test('searchView: active loading', () => assert.equal(searchView({ active: true, status: 'loading', count: 3 }), 'loading'));
test('searchView: active error', () => assert.equal(searchView({ active: true, status: 'error', count: 3 }), 'error'));
test('searchView: active loaded empty', () => assert.equal(searchView({ active: true, status: 'loaded', count: 0 }), 'empty'));
test('searchView: active loaded with results', () => assert.equal(searchView({ active: true, status: 'loaded', count: 2 }), 'results'));
test('searchView: active idle is loading', () => assert.equal(searchView({ active: true, status: 'idle', count: 0 }), 'loading'));
