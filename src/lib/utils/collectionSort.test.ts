import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Collection } from '$lib/data/types';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { collectionTitle, parseMetadataObject, shownAsText, sortCollections } from './collectionSort.ts';

function collection(metadata: string, title?: string) {
	return {
		firstToken: { metadata } as Collection['firstToken'],
		highforgeData: title === undefined ? null : ({ title } as Collection['highforgeData'])
	};
}

test('collectionTitle uses the Highforge title as the card does and cleans only metadata names', () => {
	const metadata = '{"name":"1Fox#1#2"}';
	assert.equal(collectionTitle(collection(metadata, 'Dogs #1')), 'Dogs #1');
	assert.equal(collectionTitle(collection(metadata)), 'Fox2');
	// The card shows an empty Highforge title as blank, so the sort treats it as untitled.
	assert.equal(collectionTitle(collection(metadata, '')), '');
});

test('parseMetadataObject returns the object, or an empty object for anything else', () => {
	assert.deepEqual(parseMetadataObject('{"name":"Fox","image":"ipfs://x"}'), {
		name: 'Fox',
		image: 'ipfs://x'
	});
	for (const raw of [
		undefined,
		null,
		'',
		'<!DOCTYPE html><html><body>Not Found</body></html>',
		'{',
		'null',
		'[1,2]',
		'"text"',
		'42'
	]) {
		assert.deepEqual(parseMetadataObject(raw), {});
	}
});

test('collectionTitle and Name sort tolerate metadata that is an HTML page', () => {
	const html = collection('<!DOCTYPE html><html><body>Not Found</body></html>');
	const named = collection('{"name":"Ant"}');
	assert.equal(collectionTitle(html), '');
	assert.deepEqual(sortCollections([html, named], 'Name', 'Descending'), [html, named]);
});

test('collectionTitle returns an empty string for missing or invalid token names', () => {
	assert.equal(collectionTitle({}), '');
	for (const metadata of ['{', 'null', '"text"', '{}', '{"name":42}']) {
		assert.equal(collectionTitle(collection(metadata)), '');
	}
});

test('Name sorts by displayed title in numeric order and leaves the input unchanged', () => {
	const untitled = collection('{}');
	const ten = collection('{"name":"Aardvark"}', 'Fox 10');
	const two = collection('{"name":"fox #2"}');
	const input = [ten, untitled, two];
	const before = [...input];

	const ascending = sortCollections(input, 'Name', 'Ascending');
	assert.notEqual(ascending, input);
	assert.deepEqual(ascending, [two, ten, untitled]);
	assert.deepEqual(input, before);
	assert.deepEqual(sortCollections(input, 'Name', 'Descending'), [untitled, ten, two]);
	assert.deepEqual(input, before);
});

test('Name keeps the input order for titles that differ only in case', () => {
	const lower = collection('{"name":"fox"}');
	const upper = collection('{"name":"FOX"}');
	const ant = collection('{"name":"Ant"}');
	assert.deepEqual(sortCollections([upper, ant, lower], 'Name', 'Ascending'), [ant, upper, lower]);
});

test('Mint groups missing and non-finite rounds after finite rounds in ascending order', () => {
	const missing = {};
	const invalid = { mintRound: -Infinity };
	const early = { mintRound: 2 };
	const late = { mintRound: 10 };
	const input = [missing, late, invalid, early];
	assert.deepEqual(sortCollections(input, 'Mint', 'Ascending'), [early, late, missing, invalid]);
	assert.deepEqual(sortCollections(input, 'Mint', 'Descending'), [invalid, missing, late, early]);
});

test('Popularity treats missing values as zero and reverses ties in descending order', () => {
	const missing = {};
	const zero = { popularity: 0 };
	const popular = { popularity: 5 };
	const input = [missing, popular, zero];
	assert.deepEqual(sortCollections(input, 'Popularity', 'Ascending'), [missing, zero, popular]);
	assert.deepEqual(sortCollections(input, 'Popularity', 'Descending'), [popular, zero, missing]);
});

test('Randomize shuffles a copy using the supplied seed regardless of direction', () => {
	function seededRandom() {
		let seed = 42;
		return () => {
			seed = (1664525 * seed + 1013904223) >>> 0;
			return seed / 2 ** 32;
		};
	}

	const input = [1, 2, 3, 4].map((mintRound) => ({ mintRound }));
	const before = [...input];
	const shuffled = sortCollections(input, 'Randomize', 'Ascending', seededRandom());
	assert.notDeepEqual(shuffled, before);
	assert.deepEqual(new Set(shuffled), new Set(before));
	assert.equal(shuffled.length, before.length);
	assert.deepEqual(sortCollections(input, 'Randomize', 'Descending', seededRandom()), shuffled);
	assert.deepEqual(input, before);
});

test('an unknown sort returns a copy in input order or its reverse', () => {
	const input = [{ mintRound: 2 }, { mintRound: 1 }];
	const copy = sortCollections(input, 'Unknown', 'Ascending');
	assert.notEqual(copy, input);
	assert.deepEqual(copy, input);
	assert.deepEqual(sortCollections(input, 'Unknown', 'Descending'), [input[1], input[0]]);
});

test('shownAsText empties a name, image or description that is no text and leaves the rest', () => {
	const odd = { name: 7, image: ['ipfs://a'], description: { a: 1 }, royalties: 5, properties: { a: 1 } };
	assert.deepEqual(shownAsText(odd), { ...odd, name: '', image: '', description: '' });
	assert.deepEqual(odd.image, ['ipfs://a']);
	const usual = { name: 'One', image: 'ipfs://a', royalties: 'AAAA' };
	assert.equal(shownAsText(usual), usual);
	const missing = { name: null, properties: {} };
	assert.equal(shownAsText(missing), missing);
	assert.equal(shownAsText(null), null);
	assert.equal(shownAsText('text'), 'text');
});
