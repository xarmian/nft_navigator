import { test } from 'node:test';
import assert from 'node:assert/strict';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { classifyTarget } from './txFlow.ts';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { findConfirmedListing, classifyListing, isArcpayListingLive } from './listingConfirm.ts';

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
	assert.equal(classifyListing(unchanged, !!match, false), 'confirmed');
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

test('an unexpected approval takes precedence over a listing match', () => {
	const unexpected = classifyTarget('initial', 'other', 'market');
	assert.equal(classifyListing(unexpected, true, false), 'unexpected');
	assert.equal(classifyListing(unexpected, false, true), 'unexpected');
});

test('a first listing can confirm before approval is indexed', () => {
	assert.equal(
		classifyListing(classifyTarget('initial', 'initial', 'market'), true, false),
		'confirmed'
	);
});

test('approval alone confirms only after polling for a listing finishes', () => {
	assert.equal(classifyListing(approved, false, false), 'pending');
	assert.equal(classifyListing(approved, false, true), 'confirmed');
});

test('no listing and no approval change stay pending', () => {
	assert.equal(findConfirmedListing([], submitted), undefined);
	assert.equal(classifyListing(unchanged, false, true), 'pending');
});

const token = { contractId: 15, tokenId: '7' };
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
