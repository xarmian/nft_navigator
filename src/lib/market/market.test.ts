import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { ICollection, IListing } from '$lib/utils/mimir';
import type { CollectionRow, Piece, SaleRow } from './piece';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import * as prices from './price.ts';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import * as pieces from './piece.ts';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { groupSales, mixPieces } from './selection.ts';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import * as saleFilters from './saleFilters.ts';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { createSearch, isAddress } from './search.ts';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { when } from './when.ts';

const { budgetPosition, countWithin, formatAmount, formatPrice, parseBudget, shortPrice } = prices;

function piece(contractId: number, tokenId: string, extra: Partial<Piece> = {}): Piece {
	return {
		contractId,
		tokenId,
		name: `Piece ${tokenId}`,
		collection: `Collection ${contractId}`,
		image: 'x.png',
		metadataURI: '',
		...extra
	};
}

test('prices are exact and compact', () => {
	assert.equal(formatPrice(667000000), '667 VOI');
	assert.equal(formatPrice(20000000000000), '20,000,000 VOI');
	assert.equal(formatAmount(1234500000), '1,234.5');
	assert.equal(formatAmount('1'), '0.000001');
	assert.equal(formatAmount(0), '0');
	assert.equal(formatAmount('1000000', 0), '1,000,000');
	assert.equal(formatPrice(1500, { symbol: 'VIA', decimals: 2 }), '15 VIA');
	assert.equal(formatAmount('nonsense'), '');
});

test('a price in a list is short, and the full amount goes with it when they differ', () => {
	const VIA = { symbol: 'VIA', decimals: 2 };
	const WHOLE = { symbol: 'PTS', decimals: 0 };
	const TINY = { symbol: 'ETH', decimals: 18 };
	for (const [atomic, unit, text, full] of [
		// From a thousand up the part after the point goes.
		[657030223390, undefined, '657,030 VOI', '657,030.22339 VOI'],
		[7500500000, undefined, '7,501 VOI', '7,500.5 VOI'],
		[1000400000, undefined, '1,000 VOI', '1,000.4 VOI'],
		[20000000000000, undefined, '20,000,000 VOI', undefined],
		// From one up there are at most two decimals.
		[999999000, undefined, '1,000 VOI', '999.999 VOI'],
		[420690000, undefined, '420.69 VOI', undefined],
		[12345678, undefined, '12.35 VOI', '12.345678 VOI'],
		[1000001, undefined, '1 VOI', '1.000001 VOI'],
		// Below one there are three digits after the zeros.
		[999999, undefined, '1 VOI', '0.999999 VOI'],
		[123456, undefined, '0.123 VOI', '0.123456 VOI'],
		[1236, undefined, '0.00124 VOI', '0.001236 VOI'],
		[1, undefined, '0.000001 VOI', undefined],
		[0, undefined, '0 VOI', undefined],
		[123456, VIA, '1,235 VIA', '1,234.56 VIA'],
		[5, VIA, '0.05 VIA', undefined],
		[1234567, WHOLE, '1,234,567 PTS', undefined],
		['1234567890123456789', TINY, '1.23 ETH', '1.234567890123456789 ETH'],
		['12345', TINY, '0.0000000000000123 ETH', '0.000000000000012345 ETH']
	] as const) {
		assert.deepEqual(shortPrice(atomic, unit), { text, full }, String(atomic));
	}
});

test('no price above zero is shown as zero, and a rounded one always has its full amount', () => {
	for (let atomic = 1; atomic < 4e12; atomic = Math.ceil(atomic * 1.37)) {
		const { text, full } = shortPrice(atomic);
		assert.notEqual(text, '0 VOI', String(atomic));
		assert.equal(full ?? text, formatPrice(atomic));
	}
});

test('a typed budget accepts separators and refuses anything that is not an amount', () => {
	assert.equal(parseBudget('1,500'), 1500);
	assert.equal(parseBudget(' 0.5 '), 0.5);
	for (const bad of ['', '0', '-5', '1e5', 'abc', '1.2.3', null, undefined]) {
		assert.equal(parseBudget(bad), null, String(bad));
	}
});

test('the budget scale gives every step the same width', () => {
	assert.equal(budgetPosition(250), 0.2);
	assert.equal(budgetPosition(125), 0.1);
	assert.equal(budgetPosition(750), 0.5);
	assert.equal(budgetPosition(10000), 0.8);
	assert.equal(budgetPosition(50000), 0.9);
	assert.equal(budgetPosition(null), 1);
	assert.deepEqual(countWithin([250e6, 251e6, 9e9], [250, 500, 10000]), [1, 2, 3]);
});

const market = (id: number) => `market-${id}`;

function listing(extra: Record<string, unknown> = {}, token: Record<string, unknown> = {}) {
	return {
		collectionId: '7',
		tokenId: '3',
		price: 5000000,
		seller: 'S',
		mpContractId: 9,
		createTimestamp: 100,
		collection: { name: 'Boats' },
		token: {
			owner: 'S',
			approved: 'market-9',
			metadata: JSON.stringify({ name: 'Boat 3', image: 'b.png', properties: { Hull: 'Red' } }),
			metadataURI: 'u',
			...token
		},
		...extra
	} as unknown as IListing;
}

test('a listing becomes a piece only while it can still be bought', () => {
	assert.deepEqual(pieces.pieceFromListing(listing(), market), {
		contractId: 7,
		tokenId: '3',
		name: 'Boat 3',
		collection: 'Boats',
		image: 'b.png',
		metadataURI: 'u',
		owner: 'S',
		traits: ['Hull: Red'],
		price: 5000000,
		listedAt: 100
	});
	assert.equal(pieces.pieceFromListing(listing({}, { owner: 'other' }), market), null);
	assert.equal(pieces.pieceFromListing(listing({}, { approved: 'nobody' }), market), null);
	assert.equal(pieces.pieceFromListing(listing({ token: undefined }), market), null);
});

test('broken metadata still gives a piece with a usable name', () => {
	const broken = pieces.pieceFromListing(
		listing({ collection: { name: '' } }, { metadata: '<!DOCTYPE html>' }),
		market
	);
	assert.equal(broken?.name, 'Collection 7 #3');
	assert.equal(broken?.image, '');
	assert.deepEqual(broken?.traits, []);
});

test('an unnamed collection is called after its first piece', () => {
	assert.equal(pieces.collectionName({ name: '' }, 'Galactic Groovers #1', 5), 'Galactic Groovers');
	assert.equal(pieces.collectionName({ name: '', metadata: '{"title":"T"}' }, 'X #1', 5), 'T');
	assert.equal(pieces.collectionName(null, '', 5), 'Collection 5');
});

test('top collections count supply sent as strings and read the lowest VOI price', () => {
	const collections = [
		{ contractId: 1, name: 'A', totalSupply: '10', burnedSupply: '2', uniqueOwners: 3 },
		{ contractId: 2, name: 'B', totalSupply: '5', burnedSupply: '0', uniqueOwners: 8 },
		{ contractId: 797610, name: '', totalSupply: '5', burnedSupply: '0', uniqueOwners: 99 }
	].map((c) => ({
		...c,
		imageUrl: '',
		firstToken: { metadata: '{}' }
	})) as unknown as ICollection[];
	const listed = [
		piece(1, '1', { price: 9 }),
		piece(1, '2', { price: 4 }),
		piece(1, '3', { price: 1, unit: { symbol: 'VIA', decimals: 6 } })
	];
	const rows = pieces.topCollections(collections, listed, 5);
	// The indexer counts the address that burned pieces go to as an owner.
	assert.equal(rows.find((row) => row.contractId === 1)?.holders, 2);
	assert.deepEqual(
		rows.map((r: CollectionRow) => [r.name, r.pieces, r.forSale, r.from]),
		[
			['B', 5, 0, null],
			['A', 8, 3, 4]
		]
	);
	assert.equal(pieces.topCollections(collections, null, 5)[0].forSale, null);
});

test('the mix takes turns between collections and is the same all day', () => {
	const large = Array.from({ length: 200 }, (_, i) => piece(1, String(i)));
	const all = [...large, piece(2, '1'), piece(2, '2'), piece(3, '1')];
	const options = { count: 9, perCollection: 2, seed: 20000 };
	const picked = mixPieces(all, options);
	assert.equal(picked.length, 5);
	assert.equal(picked.filter((p: Piece) => p.contractId === 1).length, 2);
	assert.equal(new Set(picked.slice(0, 3).map((p: Piece) => p.contractId)).size, 3);
	assert.deepEqual(mixPieces([...all].reverse(), options), picked);
	assert.notDeepEqual(mixPieces(all, { ...options, seed: 20001 }), picked);
});

test('sales by one buyer in one go share a line', () => {
	const sale = (tokenId: string, soldAt: number, extra: Partial<SaleRow> = {}): SaleRow => ({
		piece: piece(1, tokenId),
		price: 5,
		buyer: 'B',
		soldAt,
		...extra
	});
	const groups = groupSales(
		[sale('1', 10000), sale('2', 10060), sale('3', 10030, { buyer: 'C' }), sale('4', 100)],
		10
	);
	assert.deepEqual(
		groups.map((g: SaleRow & { others: number }) => [g.piece.tokenId, g.others]),
		[
			['2', 1],
			['3', 0],
			['4', 0]
		]
	);
});

const listed = [
	piece(1, 'a', { price: 100e6, listedAt: 3, traits: ['Hat: Red Cap'] }),
	piece(1, 'b', { price: 900e6, listedAt: 1 }),
	piece(2, 'c', { price: 250e6, listedAt: 2 }),
	piece(2, 'd', { price: 1, listedAt: 4, unit: { symbol: 'VIA', decimals: 6 } })
];
const ids = (list: Piece[]) => list.map((p) => p.tokenId).join('');

test('filters survive the trip through the address', () => {
	const filters = { max: 750.5, collection: 12, query: 'red cap', sort: 'price-low' as const };
	const url = new URL(saleFilters.saleUrl(filters), 'https://x.test');
	assert.deepEqual(saleFilters.readFilters(url.searchParams), filters);
	assert.equal(saleFilters.saleUrl(saleFilters.NO_FILTERS), '/forsale');
	assert.deepEqual(
		saleFilters.readFilters(new URLSearchParams('max=abc&collection=x&sort=toString')),
		saleFilters.NO_FILTERS
	);
});

test('pieces are filtered by budget, collection and words, then ordered', () => {
	const run = (extra: object) =>
		ids(saleFilters.filterPieces(listed, { ...saleFilters.NO_FILTERS, ...extra }));
	assert.equal(run({}), 'dacb');
	assert.equal(run({ sort: 'oldest' }), 'bcad');
	assert.equal(run({ sort: 'price-low' }), 'acbd');
	assert.equal(run({ sort: 'price-high' }), 'bcad');
	// Other currencies cannot be measured against a budget in VOI.
	assert.equal(run({ max: 250 }), 'ac');
	assert.equal(run({ collection: 2 }), 'dc');
	assert.equal(run({ query: 'CAP red' }), 'a');
	assert.equal(run({ query: 'cap blue' }), '');
	assert.deepEqual(
		saleFilters.saleCollections(listed).map((c: { count: number }) => c.count),
		[2, 2]
	);
});

test('only the latest search is reported', async () => {
	const waiting: Record<string, (value: string[]) => void> = {};
	const seen: string[] = [];
	const search = createSearch({
		findCollections: (query: string) =>
			new Promise<string[]>((resolve) => (waiting[query] = resolve)),
		findWallets: async () => [] as string[],
		onResults: (answer: { query: string }) => seen.push(answer.query)
	});
	const first = search.run('ab');
	const second = search.run('abc');
	waiting.abc(['new']);
	await second;
	waiting.ab(['old']);
	await first;
	// Once with the collections and once when the wallets are in, and never for the older query.
	assert.deepEqual(seen, ['abc', 'abc']);

	const third = search.run('abcd');
	search.cancel();
	waiting.abcd(['late']);
	await third;
	assert.deepEqual(seen, ['abc', 'abc']);
});

test('a failed lookup keeps the other results and says so', async () => {
	let answer: unknown;
	await createSearch({
		findCollections: async () => {
			throw new Error('down');
		},
		findWallets: async () => ['w'],
		onResults: (value: unknown) => (answer = value)
	}).run('ab');
	assert.deepEqual(answer, {
		query: 'ab',
		collections: [],
		wallets: ['w'],
		failed: true,
		done: true
	});
});

test('collections are shown before slow wallets, and wallets only add to them', async () => {
	let finish: (value: string[]) => void = () => {};
	const seen: unknown[] = [];
	const run = createSearch({
		findCollections: async () => ['c'],
		findWallets: () => new Promise<string[]>((resolve) => (finish = resolve)),
		onResults: (value: { collections: string[]; wallets: string[]; done: boolean }) =>
			seen.push([value.collections, value.wallets, value.done])
	}).run('ab');
	await new Promise((resolve) => setTimeout(resolve));
	assert.deepEqual(seen, [[['c'], [], false]]);
	finish(['w']);
	await run;
	assert.deepEqual(seen[1], [['c'], ['w'], true]);
});

test('addresses are recognized in either case', () => {
	assert.equal(isAddress('a'.repeat(58)), true);
	assert.equal(isAddress('A'.repeat(57)), false);
	assert.equal(isAddress('1'.repeat(58)), false);
});

test('times read as an age, then as a date', () => {
	const now = Date.UTC(2026, 11, 21, 12);
	const before = (seconds: number) => now / 1000 - seconds;
	assert.equal(when(before(20), now), 'Just now');
	assert.equal(when(before(60), now), '1 minute ago');
	assert.equal(when(before(7300), now), '2 hours ago');
	assert.equal(when(before(9 * 86400), now), '9 days ago');
	assert.equal(when(Date.UTC(2025, 8, 2) / 1000, now), 'Sep 2, 2025');
});

test('text colors meet WCAG AA on both backgrounds in both themes', () => {
	const css = readFileSync(new URL('../../app.css', import.meta.url), 'utf8');
	const block = (selector: string) => {
		const body = css.slice(css.indexOf(`${selector} {`)).split('}')[0];
		return Object.fromEntries(
			[...body.matchAll(/--([\w-]+): (\d+) (\d+) (\d+);/g)].map((m) => [
				m[1],
				m.slice(2).map(Number)
			])
		);
	};
	const luminance = (rgb: number[]) =>
		rgb
			.map((c) => c / 255)
			.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
			.reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
	const contrast = (a: number[], b: number[]) => {
		const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
		return (high + 0.05) / (low + 0.05);
	};
	for (const theme of [':root', '.dark']) {
		const colors = block(theme);
		for (const text of ['ink', 'ink-2', 'magenta', 'good', 'bad']) {
			for (const ground of ['ground', 'water']) {
				const ratio = contrast(colors[text], colors[ground]);
				assert.ok(ratio >= 4.5, `${theme} ${text} on ${ground} is ${ratio.toFixed(2)}`);
			}
		}
		assert.ok(contrast(colors['magenta-contrast'], colors.magenta) >= 4.5, `${theme} buttons`);
	}
});

test('a piece whose traits are no text can be read', () => {
	const odd = { toString: 1, valueOf: 1 };
	const read = (metadata: object) =>
		pieces.pieceFromToken({ metadata: JSON.stringify(metadata) } as never, 5, '1').traits;
	assert.deepEqual(read({ properties: { a: odd, b: 2 } }), [
		'a: {"toString":1,"valueOf":1}',
		'b: 2'
	]);
	assert.deepEqual(read({ attributes: [{ trait_type: odd, value: odd }] }), [
		'{"toString":1,"valueOf":1}: {"toString":1,"valueOf":1}'
	]);
});
