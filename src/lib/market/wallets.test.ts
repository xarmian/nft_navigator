import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { ISale, IToken, ITransfer } from '$lib/utils/mimir';
import type { HeldPiece, LogEntry } from './wallets';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import * as wallets from './wallets.ts';

const A = 'A'.repeat(57) + 'B';
const B = 'B'.repeat(58);
const NOBODY = 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAY5HFKQ';

function held(contractId: number, tokenId: string, extra: Partial<HeldPiece> = {}): HeldPiece {
	return {
		contractId,
		tokenId,
		name: `Piece ${tokenId}`,
		collection: `Collection ${contractId}`,
		image: 'x.png',
		metadataURI: '',
		approved: NOBODY,
		mintRound: 1,
		...extra
	};
}

function transfer(id: string, extra: Partial<ITransfer> = {}): ITransfer {
	return {
		transactionId: id,
		contractId: 5,
		tokenId: '1',
		fromAddr: A,
		toAddr: B,
		round: 1,
		timestamp: 1000,
		...extra
	};
}

test('a wallet address opens the right view, and old addresses still work', () => {
	const read = wallets.readWalletPath;
	assert.deepEqual(read(`${A}`), { wallet: A, view: null });
	assert.deepEqual(read(`${A}/`), { wallet: A, view: null });
	assert.deepEqual(read(`${A}/created`), { wallet: A, view: 'created' });
	assert.deepEqual(read(`${A}/activity`), { wallet: A, view: 'activity' });
	for (const old of ['analytics', 'collections', 'gallery', 'settings']) {
		assert.deepEqual(read(`${A}/${old}`), { wallet: A, view: 'holdings' }, old);
	}
	assert.deepEqual(read('activity/'), { wallet: null, view: 'activity' });
	assert.deepEqual(read('/'), { wallet: null, view: null });
	assert.deepEqual(read(`${A}/toString`), { wallet: `${A}/toString`, view: null });
	assert.equal(wallets.walletPath(A), `/portfolio/${A}`);
	assert.equal(wallets.walletPath(A, 'forsale'), `/portfolio/${A}/forsale`);
});

test('only a full address counts as a wallet', () => {
	assert.equal(wallets.isWalletAddress(A), true);
	assert.equal(wallets.isWalletAddress(A.toLowerCase()), false);
	assert.equal(wallets.isWalletAddress(`${A}/toString`), false);
	assert.equal(wallets.isWalletAddress(undefined), false);
});

test('a held piece turns into the record a transfer needs', () => {
	const piece = wallets.heldPiece({
		contractId: 5,
		tokenId: '123456789012345678901234567890',
		owner: A,
		approved: B,
		'mint-round': 42,
		metadata: '{"name":"One","image":"ipfs://x"}',
		metadataURI: 'ipfs://y',
		collectionName: 'Works'
	} as unknown as IToken);
	const token = wallets.tokenToSend(piece, A);
	assert.equal(token.contractId, 5);
	assert.equal(token.tokenId, '123456789012345678901234567890');
	assert.equal(token.owner, A);
	assert.equal(token.approved, B);
	assert.equal(token.metadata?.name, 'One');
	assert.equal(token.metadataURI, 'ipfs://y');
	assert.equal(piece.collection, 'Works');
});

test('holdings are found by name, collection and trait, and ordered', () => {
	const list = [
		held(1, '10', { mintRound: 5, traits: ['Eyes: Red'] }),
		held(1, '9', { mintRound: 7 }),
		held(2, '1', { mintRound: 6, collection: 'Waves' })
	];
	const ids = (query: string, sort: string) =>
		wallets
			.filterHoldings(list, query, sort as 'name')
			.map((piece: HeldPiece) => piece.contractId + '_' + piece.tokenId);
	assert.deepEqual(ids('', 'name'), ['2_1', '1_9', '1_10']);
	assert.deepEqual(ids('', 'newest'), ['1_9', '2_1', '1_10']);
	assert.deepEqual(ids('', 'oldest'), ['1_10', '2_1', '1_9']);
	assert.deepEqual(ids('waves', 'name'), ['2_1']);
	assert.deepEqual(ids('red piece', 'name'), ['1_10']);
	assert.equal(list[0].tokenId, '10');
});

test('groups put art first, then the largest', () => {
	const groups = wallets.groupHoldings([
		held(797609, '1'),
		held(797609, '2'),
		held(797609, '3'),
		held(1, '1'),
		held(2, '1'),
		held(2, '2')
	]);
	assert.deepEqual(
		groups.map((group: { contractId: number }) => group.contractId),
		[2, 1, 797609]
	);
	assert.equal(groups[0].pieces.length, 2);
});

test('the log prices a sale and tells mints and burns apart', () => {
	const entries: LogEntry[] = wallets.logEntries(
		[
			transfer('mint', { fromAddr: NOBODY, timestamp: 1 }),
			transfer('sale', { timestamp: 3, contractId: '5' as unknown as number }),
			transfer('gift', { timestamp: 2 }),
			transfer('burn', { toAddr: NOBODY, timestamp: 4 })
		],
		[
			{ transactionId: 'sale', collectionId: 5, tokenId: '1', price: 7000000, currency: 0 },
			// The same transaction can sell another piece, which must not price this one.
			{ transactionId: 'gift', collectionId: 5, tokenId: '2', price: 1, currency: 0 }
		] as ISale[]
	);
	assert.deepEqual(
		entries.map((entry) => entry.kind),
		['burned', 'sold', 'sent', 'minted']
	);
	assert.equal(entries[1].price, 7000000);
	assert.equal(entries[2].price, undefined);
	assert.equal(wallets.walletAction(entries[1], A), 'sold');
	assert.equal(wallets.walletAction(entries[1], B), 'bought');
	assert.equal(wallets.walletAction(entries[2], A), 'sent');
	assert.equal(wallets.walletAction(entries[2], B), 'received');
	assert.equal(wallets.walletAction(entries[0], A), 'burned');
});

test('pieces that moved together share a line', () => {
	const entries: LogEntry[] = wallets.logEntries(
		[
			transfer('1', { tokenId: '1', timestamp: 9000 }),
			transfer('2', { tokenId: '2', timestamp: 8000 }),
			transfer('3', { tokenId: '3', timestamp: 8000, toAddr: A, fromAddr: B }),
			transfer('4', { tokenId: '4', timestamp: 1000 })
		],
		[]
	);
	const groups = wallets.groupLog(entries);
	assert.deepEqual(
		groups.map((group: { entries: LogEntry[] }) => group.entries.length),
		[2, 1, 1]
	);
});

test('traits say how many pieces share them only when that is known', () => {
	const counts = wallets.traitCountOf('{"traitCount":{"Eyes":{"Red":20,"Blue":900}}}');
	assert.deepEqual(
		wallets.traitList({ properties: { Eyes: 'Red', Hat: 'None', Empty: '' } }, counts, 200),
		[
			{ name: 'Eyes', value: 'Red', count: 20, share: 0.1 },
			{ name: 'Hat', value: 'None', count: null, share: null }
		]
	);
	// A count above the number of pieces is wrong, so it is not shown.
	assert.equal(wallets.traitList({ properties: { Eyes: 'Blue' } }, counts, 200)[0].count, null);
	assert.deepEqual(wallets.traitList({ attributes: [{ trait_type: 'Size', value: 3 }, null] }), [
		{ name: 'Size', value: '3', count: null, share: null }
	]);
	assert.deepEqual(wallets.traitList(undefined), []);
	assert.equal(wallets.traitCountOf('<html>'), null);
	assert.equal(wallets.traitCountOf('{"traitCount":{}}'), null);
	assert.equal(wallets.formatShare(0.1), '10%');
	assert.equal(wallets.formatShare(0.061), '6.1%');
	assert.equal(wallets.formatShare(0.0001), 'under 0.1%');
	assert.equal(wallets.formatShare(1), '100%');
});

test('royalties are read from the first two bytes', () => {
	assert.equal(wallets.royaltyPercent(btoa('\x02\xbc' + '\0'.repeat(102))), 7);
	assert.equal(wallets.royaltyPercent(''), 0);
	assert.equal(wallets.royaltyPercent('not base64!'), 0);
	assert.equal(wallets.royaltyPercent(undefined), 0);
	assert.equal(wallets.royaltyPercent('5%'), 0);
	assert.equal(wallets.royaltyPercent(5), 0);
	assert.equal(wallets.royaltyPercent([1, 2]), 0);
});

test('a profile cannot put anything but a web address in a link', () => {
	assert.equal(wallets.webUrl('javascript:alert(1)'), null);
	assert.equal(wallets.webUrl('https://voi.network'), 'https://voi.network/');
	assert.equal(wallets.webUrl('https://'), null);
	assert.equal(wallets.webUrl({} as never), null);
	assert.equal(wallets.profileHandle({} as never), '');
	assert.equal(wallets.profileHandle('https://x.com/corn/'), 'corn');
	assert.equal(wallets.profileHandle('@corn'), 'corn');
	assert.equal(wallets.profileHandle('corn/../x'), '');
});

test('published trait counts keep only what can be counted', () => {
	const counts = (traitCount: unknown) => wallets.traitCountOf(JSON.stringify({ traitCount }));
	assert.deepEqual(counts({ Eyes: null, Hat: { Red: 2 } }), { Hat: { Red: 2 } });
	assert.deepEqual(counts({ Hat: { Red: null, Blue: '3', Green: {}, Pink: 'many' } }), {
		Hat: { Blue: 3 }
	});
	assert.deepEqual(counts({ Hat: 'Red', Eyes: ['Blue'], Fur: {} }), null);
	assert.equal(counts(['Red']), null);
	assert.equal(counts('Red'), null);
	assert.equal(counts(null), null);
});
