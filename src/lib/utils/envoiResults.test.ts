import { test } from 'node:test';
import assert from 'node:assert/strict';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { usableSearchResults } from './envoiResults.ts';

test('usableSearchResults: returns an empty list for non-array inputs', () => {
	for (const input of [undefined, null, {}]) {
		assert.deepEqual(usableSearchResults(input), []);
	}
});

test('usableSearchResults: drops entries with a null name or address', () => {
	const input = [
		{ name: null, address: 'A' },
		{ name: 'alice.voi', address: null }
	];
	assert.deepEqual(usableSearchResults(input), []);
});

test('usableSearchResults: drops entries with a missing, blank, or non-string field', () => {
	const input = [{ name: 'alice.voi' }, { address: 'A' }];
	assert.deepEqual(usableSearchResults(input), []);

	for (const value of ['', ' \t ', 42]) {
		assert.deepEqual(usableSearchResults([{ name: value, address: 'A' }]), []);
		assert.deepEqual(usableSearchResults([{ name: 'alice.voi', address: value }]), []);
	}
});

test('usableSearchResults: drops non-object entries', () => {
	assert.deepEqual(usableSearchResults([null, 'alice.voi', 42]), []);
});

test('usableSearchResults: keeps the original objects in order without trimming their fields', () => {
	const input = [
		{ name: ' bob.voi ', address: ' B ' },
		{ name: 'alice.voi', address: 'A' }
	];
	const out = usableSearchResults(input);
	assert.equal(out[0], input[0]);
	assert.equal(out[1], input[1]);
	assert.equal(input[0].name, ' bob.voi ');
	assert.equal(input[0].address, ' B ');
});

test('usableSearchResults: keeps only valid entries in a mixed list', () => {
	const alice = { name: 'alice.voi', address: 'A' };
	const bob = { name: 'bob.voi', address: 'B' };
	const input = [null, alice, { name: null, address: 'C' }, bob, { name: 'eve.voi', address: '' }];
	assert.deepEqual(usableSearchResults(input), [alice, bob]);
});
