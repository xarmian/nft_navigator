import { test } from 'node:test';
import assert from 'node:assert/strict';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { classifyTokenLookup } from './tokenLookup.ts';

test('classifyTokenLookup: ok with a matching token is found', () => assert.equal(classifyTokenLookup(true, { tokens: [{ tokenId: '42' }] }, '42'), 'found'));
test('classifyTokenLookup: compares token ids as strings', () => assert.equal(classifyTokenLookup(true, { tokens: [{ tokenId: 42 }] }, '42'), 'found'));
test('classifyTokenLookup: ok with empty tokens is missing', () => assert.equal(classifyTokenLookup(true, { tokens: [] }, '42'), 'missing'));
test('classifyTokenLookup: ok with tokens lacking the id is missing', () => assert.equal(classifyTokenLookup(true, { tokens: [{ tokenId: '7' }] }, '42'), 'missing'));
test('classifyTokenLookup: ok without a tokens array is failed', () => assert.equal(classifyTokenLookup(true, { message: 'x' }, '42'), 'failed'));
test('classifyTokenLookup: not ok is failed', () => assert.equal(classifyTokenLookup(false, { tokens: [{ tokenId: '42' }] }, '42'), 'failed'));
test('classifyTokenLookup: null body is failed', () => assert.equal(classifyTokenLookup(true, null, '42'), 'failed'));
