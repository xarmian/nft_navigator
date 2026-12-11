import { test } from 'node:test';
import assert from 'node:assert/strict';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { mineTabView, createWalletRequestGuard } from './walletCollections.ts';

test('mineTabView: no wallet shows the connect prompt', () => assert.equal(mineTabView({ hasWallet: false, status: 'idle', count: 0 }), 'connect'));
test('mineTabView: no wallet wins over a stale loading status', () => assert.equal(mineTabView({ hasWallet: false, status: 'loading', count: 0 }), 'connect'));
test('mineTabView: wallet with the query in flight is loading', () => assert.equal(mineTabView({ hasWallet: true, status: 'loading', count: 0 }), 'loading'));
test('mineTabView: wallet before the query starts is loading', () => assert.equal(mineTabView({ hasWallet: true, status: 'idle', count: 0 }), 'loading'));
test('mineTabView: loaded with no collections is empty', () => assert.equal(mineTabView({ hasWallet: true, status: 'loaded', count: 0 }), 'empty'));
test('mineTabView: loaded with collections shows results', () => assert.equal(mineTabView({ hasWallet: true, status: 'loaded', count: 3 }), 'results'));
test('mineTabView: failed query is an error, not empty', () => assert.equal(mineTabView({ hasWallet: true, status: 'error', count: 0 }), 'error'));

test('createWalletRequestGuard: the latest request for the current wallet is accepted', () => {
	const guard = createWalletRequestGuard();
	const ticket = guard.begin('A');
	assert.equal(guard.accepts(ticket, 'A'), true);
});
test('createWalletRequestGuard: a response for the previous wallet is ignored', () => {
	const guard = createWalletRequestGuard();
	const first = guard.begin('A');
	const second = guard.begin('B');
	assert.equal(guard.accepts(first, 'B'), false);
	assert.equal(guard.accepts(second, 'B'), true);
});
test('createWalletRequestGuard: an older request for the same wallet is ignored', () => {
	const guard = createWalletRequestGuard();
	const first = guard.begin('A');
	const second = guard.begin('A');
	assert.equal(guard.accepts(first, 'A'), false);
	assert.equal(guard.accepts(second, 'A'), true);
});
test('createWalletRequestGuard: a response is ignored once the wallet changed', () => {
	const guard = createWalletRequestGuard();
	const ticket = guard.begin('A');
	assert.equal(guard.accepts(ticket, 'B'), false);
});
test('createWalletRequestGuard: disconnecting invalidates the request in flight', () => {
	const guard = createWalletRequestGuard();
	const ticket = guard.begin('A');
	guard.begin(null);
	assert.equal(guard.accepts(ticket, 'A'), false);
	assert.equal(guard.accepts(ticket, null), false);
});
