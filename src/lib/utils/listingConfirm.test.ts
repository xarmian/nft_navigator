import { test } from 'node:test';
import assert from 'node:assert/strict';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { classifyTarget } from './txFlow.ts';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import * as confirmation from './listingConfirm.ts';

const {
	confirmsListing,
	tokenAfterArcpayPoll,
	findConfirmedListing,
	classifyListing,
	reloadThenReport,
	tokenForConfirmedListing,
	isArcpayListingLive
} = confirmation;

const submitted = {
	collectionId: 15,
	tokenId: '7',
	seller: 'seller',
	mpContractId: 34,
	price: '8200000',
	firstRound: 200
};
const listing = {
	collectionId: 15,
	tokenId: 7,
	seller: 'seller',
	mpContractId: 34,
	currency: 0,
	price: 8200000,
	createRound: 200,
	sale: null,
	delete: null
};
const unchanged = classifyTarget('market', 'market', 'market');
const approved = classifyTarget('initial', 'market', 'market');

test('a new listing in the first valid round confirms a re-price with unchanged approval', () => {
	const match = findConfirmedListing([{ ...listing, price: 1 }, listing], submitted);
	assert.equal(match, listing);
	assert.equal(classifyListing([unchanged], !!match, false), 'confirmed');
});

test('string fields match a later listing without losing atomic precision', () => {
	const price = '9007199254740993';
	const record = {
		...listing,
		collectionId: '15',
		tokenId: '7',
		mpContractId: '34',
		currency: '0',
		price,
		createRound: '201'
	};
	const other = { ...record, price: '9007199254740992' };
	assert.equal(findConfirmedListing([other, record], { ...submitted, price }), record);
});

test('a listing at the same price before the first valid round is stale', () => {
	assert.equal(findConfirmedListing([{ ...listing, createRound: '199' }], submitted), undefined);
});

test('the listing being replaced never confirms its own re-price', () => {
	const old = { ...listing, mpListingId: 5 };
	const fresh = { ...listing, mpListingId: '6' };
	const replacing = { ...submitted, replacedListingIds: [5] };
	assert.equal(findConfirmedListing([old], replacing), undefined);
	assert.equal(findConfirmedListing([{ ...old, mpListingId: '5' }], replacing), undefined);
	assert.equal(findConfirmedListing([old, fresh], replacing), fresh);
});

test('a same-price listing with the second replaced ID cannot confirm the new listing', () => {
	const old = { ...listing, mpListingId: '9007199254740993' };
	const replacing = { ...submitted, replacedListingIds: ['5', 9007199254740993n] };
	assert.equal(findConfirmedListing([old], replacing), undefined);
});

test('a run after an abandoned request needs the exact listing to confirm', () => {
	assert.equal(confirmsListing('confirmed', false, false), true);
	assert.equal(confirmsListing('confirmed', false, true), false);
	assert.equal(confirmsListing('confirmed', true, true), true);
	assert.equal(confirmsListing('pending', false, false), false);
});

test('only the submitted active listing matches', () => {
	for (const change of [
		{ collectionId: 16 },
		{ tokenId: '8' },
		{ seller: 'other' },
		{ mpContractId: 35 },
		{ currency: 1 },
		{ price: '8200001' },
		{ sale: {} },
		{ delete: {} }
	]) {
		assert.equal(
			findConfirmedListing([{ ...listing, ...change }], submitted),
			undefined,
			JSON.stringify(change)
		);
	}
});

test('missing or malformed fields cannot confirm a listing', () => {
	for (const change of [
		{ createRound: undefined },
		{ createRound: '201x' },
		{ createRound: Infinity },
		{ currency: '' },
		{ currency: undefined },
		{ price: '8.2e6' },
		{ seller: undefined }
	]) {
		assert.equal(findConfirmedListing([{ ...listing, ...change }], submitted), undefined);
	}
	assert.equal(findConfirmedListing([listing], { ...submitted, firstRound: NaN }), undefined);
});

const unexpected = classifyTarget('initial', 'other', 'market');
const initial = classifyTarget('initial', 'initial', 'market');

test('an unexpected approval can be followed by marketplace approval', () => {
	assert.equal(classifyListing([unexpected], false, false), 'pending');
	assert.equal(classifyListing([unexpected, approved], false, true), 'confirmed');
});

test('an exact match after an unexpected approval confirms immediately', () => {
	assert.equal(classifyListing([unexpected, initial], true, false), 'confirmed');
});

test('only the last successful read can establish an unexpected approval', () => {
	assert.equal(classifyListing([initial, unexpected], false, true), 'unexpected');
	assert.equal(classifyListing([unexpected, initial], false, true), 'pending');
});

test('an exact match wins over an unexpected approval in the same read', () => {
	assert.equal(classifyListing([unexpected], true, false), 'confirmed');
	assert.equal(classifyListing([unexpected], true, true), 'confirmed');
});

test('marketplace approval still counts after a stale read', () => {
	assert.equal(classifyListing([approved, initial], false, true), 'confirmed');
});

test('a first listing can confirm before approval is indexed', () => {
	assert.equal(classifyListing([initial], true, false), 'confirmed');
});

test('approval alone confirms only after polling for a listing finishes', () => {
	assert.equal(classifyListing([approved], false, false), 'pending');
	assert.equal(classifyListing([approved], false, true), 'confirmed');
});

test('no listing and no approval change stay pending', () => {
	assert.equal(findConfirmedListing([], submitted), undefined);
	assert.equal(classifyListing([unchanged], false, true), 'pending');
});

const token = { contractId: 15, tokenId: '7' };
const submittedToken = {
	...token,
	owner: 'seller',
	approved: 'initial',
	mintRound: 100,
	metadataURI: '',
	rank: null,
	isBurned: '0',
	marketData: {
		...listing,
		tokenId: '7',
		transactionId: 'old',
		mpListingId: 1,
		createTimestamp: 0,
		sales: null,
		auctions: null,
		source: null,
		type: 'sale'
	}
};

test('a confirmed listing replaces stale approval while keeping refreshed token fields', () => {
	const refreshed = { ...submittedToken, rank: 2 };
	assert.deepEqual(tokenForConfirmedListing(submittedToken, refreshed, 'market'), {
		...refreshed,
		approved: 'market',
		marketData: null
	});
	assert.equal(refreshed.approved, 'initial');
});

test('a confirmed listing uses the submitted token when token reads are empty', () => {
	assert.deepEqual(tokenForConfirmedListing(submittedToken, undefined, 'market'), {
		...submittedToken,
		approved: 'market',
		marketData: null
	});
});

test('a confirmed listing preserves a token with current approval', () => {
	const current = { ...submittedToken, approved: 'market' };
	assert.equal(tokenForConfirmedListing(submittedToken, current, 'market'), current);
});

test('an exact listing corrects even an unexpected approval', () => {
	const other = { ...submittedToken, approved: 'other' };
	assert.deepEqual(tokenForConfirmedListing(submittedToken, other, 'market'), {
		...other,
		approved: 'market',
		marketData: null
	});
});

test('reports the confirmed token only after the reload finishes', async (t) => {
	let resolve!: () => void;
	const pending = new Promise<void>((done) => {
		resolve = done;
	});
	const reload = t.mock.fn(() => pending);
	const report = t.mock.fn();

	const finished = reloadThenReport(reload, token, report);
	await Promise.resolve();
	assert.equal(report.mock.callCount(), 0);
	resolve();
	await finished;

	assert.equal(reload.mock.callCount(), 1);
	assert.equal(report.mock.callCount(), 1);
	assert.equal(report.mock.calls[0].arguments[0], token);
});

for (const failure of ['rejects', 'throws synchronously']) {
	test(`reports the confirmed token even when the reload ${failure}`, async (t) => {
		const warn = t.mock.method(console, 'warn', () => {});
		const reload = t.mock.fn(() => {
			const error = new Error('Reload failed');
			if (failure === 'rejects') return Promise.reject(error);
			throw error;
		});
		const report = t.mock.fn();

		await reloadThenReport(reload, token, report);

		assert.equal(reload.mock.callCount(), 1);
		assert.equal(warn.mock.callCount(), 1);
		assert.equal(report.mock.callCount(), 1);
		assert.equal(report.mock.calls[0].arguments[0], token);
	});
}

test('reloads without reporting when there is no confirmed token', async (t) => {
	const reload = t.mock.fn(() => Promise.resolve());
	const report = t.mock.fn();

	await reloadThenReport(reload, undefined, report);

	assert.equal(reload.mock.callCount(), 1);
	assert.equal(report.mock.callCount(), 0);
});

test('resolves with a warning when reporting the confirmed token throws', async (t) => {
	const warn = t.mock.method(console, 'warn', () => {});
	const reload = t.mock.fn(() => Promise.resolve());
	const report = t.mock.fn(() => {
		throw new Error('Report failed');
	});

	await reloadThenReport(reload, token, report);

	assert.equal(reload.mock.callCount(), 1);
	assert.equal(report.mock.callCount(), 1);
	assert.equal(warn.mock.callCount(), 1);
});

const arcpay = { asset_id: '15/7', id: 'listing-1', status: 'active' };

test('Arcpay confirms the exact active listing ID for this token', () => {
	assert.equal(isArcpayListingLive(arcpay, 'listing-1', token), true);
});

test('Arcpay rejects another ID, an inactive listing, or a different token', () => {
	assert.equal(isArcpayListingLive(arcpay, 'listing-2', token), false);
	for (const change of [
		{ status: 'pending' },
		{ status: 'inactive' },
		{ asset_id: '15/8' },
		{ asset_id: '16/7' }
	]) {
		assert.equal(isArcpayListingLive({ ...arcpay, ...change }, 'listing-1', token), false);
	}
});

test('after an Arcpay poll a new owner wins, otherwise the latest approved read', () => {
	const before = { owner: 'seller', approved: 'zero' };
	const seen = { owner: 'seller', approved: 'market' };
	const sold = { owner: 'buyer', approved: 'zero' };
	assert.equal(tokenAfterArcpayPoll('seller', seen, sold), sold);
	assert.equal(tokenAfterArcpayPoll('seller', seen, before), seen);
	assert.equal(tokenAfterArcpayPoll('seller', undefined, before), before);
	assert.equal(tokenAfterArcpayPoll('seller', seen, undefined), seen);
	assert.equal(tokenAfterArcpayPoll('seller', undefined, undefined), undefined);
});
