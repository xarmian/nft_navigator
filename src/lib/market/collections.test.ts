import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { ICollection, ISale, ITransfer } from '$lib/utils/mimir';
import type { CollectionEntry, CollectionSale, IndexState, PieceQuery } from './collections';
import type { Piece } from './piece';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import * as c from './collections.ts';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { closestToSquare, pictureRatio, pictureSize } from './picture.ts';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { tabNames } from '../utils/collectionTabs.ts';

function collection(contractId: number, supply: number, extra: Record<string, unknown> = {}) {
	return {
		contractId,
		name: `Set ${contractId}`,
		imageUrl: '',
		metadata: '',
		mintRound: contractId,
		totalSupply: String(supply),
		burnedSupply: '0',
		uniqueOwners: 1,
		globalState: [],
		firstToken: { metadata: JSON.stringify({ name: 'First', image: 'first.png' }) },
		...extra
	} as unknown as ICollection;
}

const listing = (contractId: number, price: number) =>
	({ contractId, tokenId: String(price), price }) as Piece;

test('collections are grouped by size, with names and badges apart from the art', () => {
	const entries: CollectionEntry[] = c.collectionEntries(
		[
			collection(1, 10),
			collection(2, 9),
			collection(3, 1),
			collection(4, 3, { burnedSupply: '2' }),
			collection(5, 2, { burnedSupply: '2' }),
			collection(6, 40, { globalState: [{ key: 'achievement_token', value: 1 }] }),
			collection(7, 40, { firstToken: { metadata: '{"name":"enVoi name .voi"}' } }),
			collection(8, 1, { name: null, firstToken: { metadata: null } }),
			collection(9, 1, { firstToken: null })
		],
		null
	);
	const groups = Object.fromEntries(entries.map((e) => [e.contractId, e.group]));
	assert.deepEqual(groups, {
		1: 'sets',
		2: 'small',
		3: 'single',
		4: 'single',
		6: 'other',
		7: 'other',
		8: 'other'
	});
	assert.equal(entries.find((e) => e.contractId === 3)?.image, 'first.png');
	assert.equal(c.holderCount({ uniqueOwners: 4, burnedSupply: '1' }), 3);
	assert.equal(c.holderCount({ uniqueOwners: 4, burnedSupply: '0' }), 4);
});

test('the index sorts, filters and keeps collections without a price last', () => {
	const entries: CollectionEntry[] = c.collectionEntries(
		[collection(1, 10), collection(2, 9), collection(3, 1, { name: 'Zebra' })],
		[listing(1, 500e6), listing(1, 900e6), listing(3, 100e6)]
	);
	const state: IndexState = { size: null, sort: 'price', query: '', forSale: false };
	const ids = (next: Partial<IndexState>) =>
		c.findCollections(entries, { ...state, ...next }).map((e: CollectionEntry) => e.contractId);
	assert.deepEqual(ids({}), [3, 1, 2]);
	assert.deepEqual(ids({ sort: 'forsale' }), [1, 3, 2]);
	assert.deepEqual(ids({ sort: 'newest' }), [3, 2, 1]);
	assert.deepEqual(ids({ sort: 'pieces', forSale: true }), [1, 3]);
	assert.deepEqual(ids({ query: ' zeb ' }), [3]);
});

test('the index address holds the whole state and ignores values it does not know', () => {
	const state: IndexState = { size: 'single', sort: 'newest', query: 'a b', forSale: true };
	assert.deepEqual(c.readIndex(new URL(c.indexUrl(state), 'https://x').searchParams), state);
	const plain = c.readIndex(new URLSearchParams('size=toString&sort=constructor'));
	assert.deepEqual(plain, { size: null, sort: 'holders', query: '', forSale: false });
	assert.equal(c.indexUrl(plain), '/collection');
});

test('every tab address the page used to have opens its view', () => {
	const expected: Record<string, unknown> = {
		tokens: { redirect: '/collection/7' },
		forsale: { view: 'forsale' },
		mine: { redirect: '/collection/7?show=mine' },
		ranking: { redirect: '/collection/7?order=rarity' },
		transactions: { redirect: '/collection/7/activity' },
		collectors: { redirect: '/collection/7/holders' },
		burned: { redirect: '/collection/7?show=burned' },
		analytics: { redirect: '/collection/7/activity' },
		feed: { redirect: '/lounge/7' }
	};
	assert.deepEqual(Object.keys(expected).sort(), Object.keys(tabNames).sort());
	for (const [tab, answer] of Object.entries(expected)) {
		assert.deepEqual(c.openSubpage(7, tab), answer, tab);
	}
	assert.deepEqual(c.openSubpage(7, undefined), { view: 'pieces' });
	assert.deepEqual(c.openSubpage(7, 'holders'), { view: 'holders' });
	assert.deepEqual(c.openSubpage(7, 'toString'), { redirect: '/collection/7' });
});

test('piece filters survive the trip through the address', () => {
	const query: PieceQuery = {
		text: '#12',
		traits: { Background: 'Icy Water', 'a&b=c': 'x y' },
		show: 'burned',
		rarity: true,
		page: 3
	};
	assert.deepEqual(
		c.readPieceQuery(new URL(c.piecesUrl(7, query), 'https://x').searchParams),
		query
	);
	const none = c.readPieceQuery(new URLSearchParams('page=-2&show=all&trait.=x&trait.A='));
	assert.equal(c.piecesUrl(7, none), '/collection/7');
	assert.equal(c.isPieceFiltered(none), false);
	assert.equal(c.isPieceFiltered({ ...none, rarity: true, page: 2 }), false);
	assert.equal(c.isPieceFiltered({ ...none, show: 'mine' }), true);
});

test('page numbers show the ends, the neighbors and the gaps', () => {
	assert.deepEqual(c.pageNumbers(1, 3), [1, 2, 3]);
	assert.deepEqual(c.pageNumbers(90, 181), [1, null, 89, 90, 91, null, 181]);
	assert.deepEqual(c.pageNumbers(1, 1), [1]);
});

test('traits are counted from the pieces, whatever they are called', () => {
	const token = (properties: unknown) => ({ metadata: JSON.stringify({ properties }) });
	const counts = c.countTraits([
		token({ Hat: 'Red', constructor: 'A' }),
		token({ Hat: 'Red' }),
		token({ Hat: 5 }),
		token(['no']),
		{ metadata: 'broken' },
		{ metadata: null }
	]);
	assert.deepEqual(counts.Hat, { Red: 2, 5: 1 });
	assert.deepEqual(counts.constructor, { A: 1 });
});

test('a mint counts as open only while it can still be used', () => {
	const now = 1_800_000_000_000;
	const state = (extra: Record<string, number>) =>
		Object.entries({ totalMinted: 5, maxSupply: 10, price: 3e6, ...extra }).map(([key, value]) => ({
			key,
			value
		}));
	assert.deepEqual(c.mintingNow(state({}), now), { done: 5, max: 10, price: 3e6, ends: null });
	assert.equal(c.mintingNow(state({ totalMinted: 10 }), now), null);
	assert.equal(c.mintingNow(state({ launchPaused: 1 }), now), null);
	assert.equal(c.mintingNow(state({ launchStart: 1_800_000_001 }), now), null);
	assert.equal(c.mintingNow(state({ launchEnd: 1_799_999_999 }), now), null);
	assert.equal(c.mintingNow(null, now), null);
});

test('creator links are checked before they become links', () => {
	assert.deepEqual(
		c.creatorLinks({
			url: 'www.example.com/me',
			'com.twitter': '@some_one',
			'com.github': 'https://github.com/some-one/'
		}),
		[
			{ label: 'example.com', href: 'https://www.example.com/me' },
			{ label: '@some_one on X', href: 'https://x.com/some_one' },
			{ label: 'some-one on GitHub', href: 'https://github.com/some-one' }
		]
	);
	assert.deepEqual(
		c.creatorLinks({ url: 'javascript:alert(1)', 'com.twitter': 'a/../b', 'com.github': '' }),
		[]
	);
	assert.deepEqual(c.creatorLinks(undefined), []);
});

test('holders are ranked with ties, and the file is safe to open', () => {
	const holders = c.rankHolders(
		[
			{ owner: 'B', tokenCount: 2 },
			{ owner: 'A', tokenCount: 5 },
			{ owner: 'C', tokenCount: 2 },
			{ owner: 'D', tokenCount: 1 }
		],
		{ A: 'a.voi', B: '=HYPERLINK("x"),1' }
	);
	assert.deepEqual(
		holders.map((h: { rank: number }) => h.rank),
		[1, 2, 2, 4]
	);
	assert.equal(
		c.holdersCsv(holders),
		'Address,NFD,TokenCount\nA,a.voi,5\nB,"\'=HYPERLINK(""x""),1",2\nC,,2\nD,,1'
	);
	assert.equal(c.share(1, 3), '33.3%');
	assert.equal(c.share(5, 5), '100%');
	assert.equal(c.share(1, 8687), 'under 0.1%');
});

const sale = (at: string, price: number, extra: Partial<CollectionSale> = {}): CollectionSale => ({
	id: at,
	contractId: 1,
	tokenId: '1',
	from: 'S',
	to: 'B',
	at: Date.parse(at) / 1000,
	price,
	...extra
});

test('the months run from the first sale to now, with the empty ones', () => {
	const other = { unit: { symbol: 'VIA', decimals: 6 } };
	const sales = [
		sale('2025-11-30T23:59:59Z', 10),
		sale('2026-02-01T00:00:00Z', 5),
		sale('2026-02-03T00:00:00Z', 100, other)
	];
	assert.deepEqual(c.salesByMonth(sales, Date.parse('2026-03-01T00:00:00Z')), [
		{ month: '2025-11', sales: 1, volume: 10 },
		{ month: '2025-12', sales: 0, volume: 0 },
		{ month: '2026-01', sales: 0, volume: 0 },
		{ month: '2026-02', sales: 2, volume: 5 },
		{ month: '2026-03', sales: 0, volume: 0 }
	]);
	assert.deepEqual(c.salesByMonth([], Date.now()), []);
	assert.deepEqual(c.salesFigures(sales), {
		sales: 3,
		volume: 15,
		middle: 8,
		highest: 10,
		last: Date.parse('2026-02-03T00:00:00Z') / 1000
	});
	assert.equal(c.salesFigures([sale('2026-02-01T00:00:00Z', 1, other)])?.middle, null);
	assert.equal(c.salesFigures([]), null);
});

test('the log tells sales, mints, burns and transfers apart and joins what happened together', () => {
	const move = (id: string, tokenId: string, fromAddr: string, toAddr: string, timestamp = 100) =>
		({ transactionId: id, contractId: 1, tokenId, fromAddr, toAddr, timestamp }) as ITransfer;
	const sold = c.collectionSale(
		{
			transactionId: 't1',
			collectionId: 1,
			tokenId: '4',
			seller: 'S',
			buyer: 'B',
			price: 7,
			timestamp: 100
		} as ISale,
		undefined
	);
	const entries = c.logEntries(
		[
			move('t1', '4', 'S', 'B'),
			move('t1', '5', 'S', 'B'),
			move('t2', '6', 'ZERO', 'B', 90),
			move('t3', '7', 'ZERO', 'B', 80),
			move('t4', '8', 'ZERO', 'B', 80 - 3600),
			move('t5', '6', 'B', 'ZERO', 1)
		],
		[sold],
		'ZERO'
	);
	assert.deepEqual(
		entries.map((e: { kind: string }) => e.kind),
		['sale', 'transfer', 'mint', 'mint', 'mint', 'burn']
	);
	assert.equal(entries[0].price, 7);
	assert.deepEqual(
		c
			.groupLog(entries)
			.map((g: { tokenId: string; others: { tokenId: string }[] }) => [
				g.tokenId,
				...g.others.map((e) => e.tokenId)
			]),
		[['4'], ['5'], ['6', '7'], ['8'], ['6']]
	);
});

const PNG = [0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52];

test('the size of a picture is read from its first bytes', () => {
	assert.deepEqual(pictureSize(new Uint8Array([...PNG, 0, 0, 1, 0, 0, 0, 0, 200])), {
		width: 256,
		height: 200
	});
	const jpeg = [0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 2, 0xff, 0xc2, 0, 11, 8, 0, 90, 0, 120, 3, 0, 0];
	assert.deepEqual(pictureSize(new Uint8Array(jpeg)), { width: 120, height: 90 });
	assert.equal(pictureSize(new Uint8Array(jpeg.slice(0, 12))), null);
	assert.equal(pictureSize(new Uint8Array([])), null);
	assert.equal(pictureSize(new TextEncoder().encode('<svg xmlns="http://www.w3.org">')), null);
	assert.equal(closestToSquare([null, 1.5, 1, 1.004, 0.5]), 2);
	assert.equal(closestToSquare([null, null]), 0);
});

test('the server only asks known hosts about a picture', async () => {
	const asked: string[] = [];
	const fetch = (async (url: string) => {
		asked.push(url);
		return new Response(new Uint8Array([...PNG, 0, 0, 0, 30, 0, 0, 0, 10]), { status: 206 });
	}) as unknown as typeof globalThis.fetch;
	assert.equal(await pictureRatio(fetch, 'http://169.254.169.254/latest'), null);
	assert.equal(await pictureRatio(fetch, 'https://prod.cdn.highforge.io.evil.test/a.png'), null);
	assert.equal(await pictureRatio(fetch, ''), null);
	assert.deepEqual(asked, []);
	assert.equal(await pictureRatio(fetch, 'https://prod.cdn.highforge.io/m/1/a.png'), 3);
	assert.equal(await pictureRatio(fetch, 'https://prod.cdn.highforge.io/m/1/a.png'), 3);
	assert.equal(asked.length, 1);
	const whole = (async () => new Response('x', { status: 200 })) as unknown as typeof fetch;
	assert.equal(await pictureRatio(whole, 'https://prod.cdn.highforge.io/m/1/b.png'), null);
});

test('a creator profile with values that are no text gives no links', () => {
	assert.deepEqual(c.creatorLinks({ url: {}, 'com.twitter': 7, 'com.github': [] } as never), []);
});

test('a number finds a burned piece only among the burned ones', () => {
	assert.equal(c.belongsInView({ isBurned: true, owner: 'A' }, 'all'), false);
	assert.equal(c.belongsInView({ isBurned: 'true', owner: 'A' }, 'burned'), true);
	assert.equal(c.belongsInView({ isBurned: false, owner: 'A' }, 'burned'), false);
	assert.equal(c.belongsInView({ isBurned: false, owner: 'A' }, 'mine', 'A'), true);
	assert.equal(c.belongsInView({ isBurned: false, owner: 'A' }, 'mine', 'B'), false);
});

test('a profile that names the same page twice gives one link', () => {
	const links = c.creatorLinks({
		url: 'https://x.com/foo',
		'com.twitter': '@foo',
		'com.github': 'foo'
	} as never);
	assert.deepEqual(
		links.map((link) => link.href),
		['https://x.com/foo', 'https://github.com/foo']
	);
});

test('traits that are no text are counted and do not throw', () => {
	const odd = { properties: { a: { toString: 1, valueOf: 1 }, b: null } };
	assert.deepEqual(
		{ ...c.countTraits([{ metadata: odd }]).a },
		{ '{"toString":1,"valueOf":1}': 1 }
	);
});
