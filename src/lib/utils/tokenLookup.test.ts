import { test } from 'node:test';
import assert from 'node:assert/strict';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { canUseCollectionCache, classifyTokenLookup, isWholeCollectionQuery } from './tokenLookup.ts';

test('classifyTokenLookup: ok with a matching token is found', () => assert.equal(classifyTokenLookup(true, { tokens: [{ tokenId: '42' }] }, '42'), 'found'));
test('classifyTokenLookup: compares token ids as strings', () => assert.equal(classifyTokenLookup(true, { tokens: [{ tokenId: 42 }] }, '42'), 'found'));
test('classifyTokenLookup: ok with empty tokens is missing', () => assert.equal(classifyTokenLookup(true, { tokens: [] }, '42'), 'missing'));
test('classifyTokenLookup: ok with tokens lacking the id is missing', () => assert.equal(classifyTokenLookup(true, { tokens: [{ tokenId: '7' }] }, '42'), 'missing'));
test('classifyTokenLookup: ok without a tokens array is failed', () => assert.equal(classifyTokenLookup(true, { message: 'x' }, '42'), 'failed'));
test('classifyTokenLookup: not ok is failed', () => assert.equal(classifyTokenLookup(false, { tokens: [{ tokenId: '42' }] }, '42'), 'failed'));
test('classifyTokenLookup: null body is failed', () => assert.equal(classifyTokenLookup(true, null, '42'), 'failed'));

test('isWholeCollectionQuery: only a collection without a limit can be ranked and cached', () => {
	assert.equal(isWholeCollectionQuery({ contractId: 42 }), true);
	assert.equal(isWholeCollectionQuery({ contractId: 42, limit: undefined }), true);
	assert.equal(isWholeCollectionQuery({ contractId: 42, limit: 10 }), false);
	assert.equal(isWholeCollectionQuery({ contractId: 42, limit: 0 }), false);
});
test('isWholeCollectionQuery: a forced refresh can update the cache', () => assert.equal(isWholeCollectionQuery({ contractId: 42, invalidate: true }), true));
test('isWholeCollectionQuery: one owner cannot update the cache', () => assert.equal(isWholeCollectionQuery({ contractId: 42, owner: 'wallet' }), false));
test('isWholeCollectionQuery: one token cannot update the cache', () => assert.equal(isWholeCollectionQuery({ contractId: 42, tokenId: '7' }), false));

test('canUseCollectionCache: only a collection without a limit can come from the cache', () => {
	assert.equal(canUseCollectionCache({ contractId: 42 }), true);
	assert.equal(canUseCollectionCache({ contractId: 42, limit: 10 }), false);
});
test('canUseCollectionCache: one owner in a collection cannot', () => assert.equal(canUseCollectionCache({ contractId: 42, owner: 'wallet' }), false));
test('canUseCollectionCache: one token cannot', () => assert.equal(canUseCollectionCache({ contractId: 42, tokenId: '7' }), false));
test('canUseCollectionCache: a forced refresh cannot', () => assert.equal(canUseCollectionCache({ contractId: 42, invalidate: true }), false));
test('canUseCollectionCache: an owner without a collection cannot', () => assert.equal(canUseCollectionCache({ owner: 'wallet' }), false));
