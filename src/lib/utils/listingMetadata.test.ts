import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import algosdk from 'algosdk';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { listingMetadata, shouldEnforceRoyalties } from './listingMetadata.ts';

// The decoder used by mp.list is private. Run the installed implementation.
const source = readFileSync(new URL(import.meta.resolve('ulujs/utils/mp.js')), 'utf8');
const decoder = source.match(/const decodeRoyalties = [\s\S]*?\n};/)?.[0];
assert.ok(decoder, 'Could not find the ulujs royalty decoder');
const zeroAddress = algosdk.encodeAddress(new Uint8Array(32));
const decodeRoyalties = new Function(
	'algosdk',
	'Buffer',
	'zeroAddress',
	`${decoder}\nreturn decodeRoyalties;`
)(algosdk, Buffer, zeroAddress);

const addresses = [1, 2, 3].map((byte) => Buffer.alloc(32, byte));
const points = Buffer.alloc(8);
[250, 5000, 3000, 2000].forEach((value, i) => points.writeUInt16BE(value, 2 * i));
const encoded = Buffer.concat([points, ...addresses]).toString('base64');

test('ulujs receives the original royalty points and all three creators', () => {
	const metadata = Object.freeze({ name: 'Example', royalties: encoded });
	const result = JSON.parse(listingMetadata(metadata));
	assert.deepEqual(decodeRoyalties(result.royalties), {
		royaltyPercent: 2.5,
		royaltyPoints: 250,
		creator1Points: 5000,
		creator2Points: 3000,
		creator3Points: 2000,
		creator1Address: algosdk.encodeAddress(addresses[0]),
		creator2Address: algosdk.encodeAddress(addresses[1]),
		creator3Address: algosdk.encodeAddress(addresses[2]),
		creatorAddressCount: 3
	});
	assert.deepEqual(result, metadata);
});

test('keeps valid unpadded base64 intact', () => {
	const royalties = encoded.replace(/=$/, '');
	const result = JSON.parse(listingMetadata({ royalties }));
	assert.equal(result.royalties, royalties);
	assert.deepEqual(decodeRoyalties(result.royalties), decodeRoyalties(encoded));
});

const noRoyalties = {
	royaltyPercent: 0,
	royaltyPoints: 0,
	// The marketplace contract refuses a listing unless the three shares add up to 10000.
	creator1Points: 10000,
	creator2Points: 0,
	creator3Points: 0,
	creator1Address: zeroAddress,
	creator2Address: zeroAddress,
	creator3Address: zeroAddress,
	creatorAddressCount: 0
};

const withoutRoyalties: [string, object | null | undefined][] = [
	['missing royalties', { name: 'Example' }],
	['null royalties', { name: 'Example', royalties: null }],
	['empty royalties', { name: 'Example', royalties: '' }]
];
for (const [label, metadata] of withoutRoyalties) {
	test(`ulujs reads no royalty and a full creator share for ${label}`, () => {
		const result = JSON.parse(listingMetadata(metadata));
		assert.deepEqual(decodeRoyalties(result.royalties || ''), noRoyalties);
	});
}

const notLoaded: [string, object | null | undefined][] = [
	['undefined', undefined],
	['null', null],
	['empty', {}],
	['envoi keys', { envoiName: 'bob.voi', envoiMetadata: {}, displayName: 'bob.voi' }],
	['envoi keys and avatar', { envoiName: 'bob.voi', avatar: undefined, envoiMetadata: {} }],
	['envoi keys and name', { name: 'bob.voi', envoiName: 'bob.voi', envoiMetadata: {} }],
	['envoi keys and image', { envoiName: 'bob.voi', image: 'https://example.com/a.png' }]
];
for (const [label, metadata] of notLoaded) {
	test(`refuses to list when the metadata did not load: ${label}`, () => {
		assert.throws(() => listingMetadata(metadata), /details could not be loaded/i);
	});
	test(`lists a royalty-exempt token without its metadata: ${label}`, () => {
		const result = JSON.parse(listingMetadata(metadata, false));
		assert.deepEqual(decodeRoyalties(result.royalties || ''), noRoyalties);
	});
}

for (const [label, royalties] of [
	['a decoded object', { royaltyPoints: 250 }],
	['a false value', false],
	['a truncated address', Buffer.alloc(103).toString('base64')],
	['invalid base64', '!' + encoded],
	['a percentage as text', '5%'],
	['a number', 5],
	['a list of numbers', [1, 2]]
] as const) {
	test(`rejects ${label} before listing`, () => {
		assert.throws(() => listingMetadata({ royalties }), /invalid royalty data/i);
	});
}

test('refuses to list when the metadata is still text', () => {
	const text = JSON.stringify({ royalties: encoded }) as unknown as { royalties?: unknown };
	assert.throws(() => listingMetadata(text), /details could not be loaded/i);
});

test('exempts a collection from royalties by its contract id, as a number or a string', () => {
	assert.equal(shouldEnforceRoyalties(421076, [421076]), false);
	assert.equal(shouldEnforceRoyalties('421076', [421076]), false);
	assert.equal(shouldEnforceRoyalties(421077, [421076]), true);
});

test('lists a resolved envoi name whose own metadata loaded', () => {
	const own = { name: 'bob.voi', envoiName: 'bob.voi', avatar: undefined, envoiMetadata: {} };
	const withRoyalties = JSON.parse(listingMetadata({ ...own, royalties: encoded }));
	assert.equal(withRoyalties.royalties, encoded);
	const without = JSON.parse(listingMetadata({ ...own, properties: {} } as object));
	assert.deepEqual(decodeRoyalties(without.royalties), noRoyalties);
});

function record(...values: number[]): string {
	const bytes = Buffer.alloc(104);
	values.forEach((value, i) => bytes.writeUInt16BE(value, 2 * i));
	return bytes.toString('base64');
}

test('a zero royalty whose shares do not add up is listed with no royalty', () => {
	const result = JSON.parse(listingMetadata({ royalties: record(0, 0, 0, 0) }));
	assert.deepEqual(decodeRoyalties(result.royalties), noRoyalties);
});

test('a zero royalty whose shares add up is kept as it is', () => {
	const royalties = record(0, 5000, 5000, 0);
	assert.equal(JSON.parse(listingMetadata({ royalties })).royalties, royalties);
});

test('refuses a real royalty whose shares do not add up', () => {
	assert.throws(() => listingMetadata({ royalties: record(500, 5000, 0, 0) }), /invalid royalty data/i);
});
