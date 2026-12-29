import { test } from 'node:test';
import assert from 'node:assert/strict';
import algosdk from 'algosdk';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { NAUTILUS_CONTRACT_ID, zeroAddress } from '../data/constants.ts';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import * as lookup from './arcpayLookup.ts';

const { arcpayMatters, arcpayRefusal, createArcpayLookup } =
	lookup as typeof import('./arcpayLookup');

const approved = algosdk.getApplicationAddress(1234).toString();
const token = { contractId: 15, tokenId: '7', approved };
const listing = { id: 'listing-1', asset_id: '15/7', app_id: 1234, status: 'active' };
const good = { data: [listing], error: null };

const failures: [string, () => Promise<{ data: unknown; error: unknown } | undefined>][] = [
	['an error in the answer', async () => ({ data: [], error: { message: 'down' } })],
	['no data', async () => ({ data: null, error: null })],
	['an exception', () => Promise.reject(new Error('down'))],
	['no client', async () => undefined],
	['no answer in time', () => new Promise(() => {})]
];

for (const [name, fail] of failures) {
	test(`${name} is "could not be checked", and the next call reads again`, async (t) => {
		t.mock.timers.enable({ apis: ['setTimeout'] });
		t.mock.method(console, 'error', () => {});
		const read = t.mock.fn(async () => good);
		read.mock.mockImplementationOnce(fail as () => Promise<typeof good>);
		const { getTokenListing } = createArcpayLookup(read);

		const first = getTokenListing(token);
		t.mock.timers.tick(15_000);
		assert.deepEqual(await first, { state: 'unchecked' });

		assert.equal((await getTokenListing(token)).state, 'listing');
		assert.equal(read.mock.callCount(), 2);
	});
}

test('a good empty answer is "none" and is cached', async (t) => {
	const read = t.mock.fn(async () => ({ data: [], error: null }));
	const { getTokenListing } = createArcpayLookup(read);

	assert.deepEqual(await getTokenListing(token), { state: 'none' });
	assert.deepEqual(await getTokenListing(token), { state: 'none' });
	assert.equal(read.mock.callCount(), 1);
});

test('a read from before an invalidation leaves the cache and a newer read alone', async (t) => {
	const answers: ((answer: { data: unknown; error: null }) => void)[] = [];
	const read = t.mock.fn(
		() => new Promise<{ data: unknown; error: null }>((resolve) => answers.push(resolve))
	);
	const { getTokenListing, invalidate } = createArcpayLookup(read);

	const old = getTokenListing(token);
	invalidate();
	const newer = getTokenListing(token);
	answers[0](good);
	assert.equal((await old).state, 'listing');

	const shared = getTokenListing(token);
	assert.equal(read.mock.callCount(), 2);
	answers[1]({ data: [], error: null });
	assert.deepEqual(await newer, { state: 'none' });
	assert.deepEqual(await shared, { state: 'none' });
});

test('Arcpay matters only for an approved address that is not Nautilus', () => {
	const nautilus = algosdk.getApplicationAddress(NAUTILUS_CONTRACT_ID).toString();
	assert.equal(arcpayMatters(''), false);
	assert.equal(arcpayMatters(zeroAddress), false);
	assert.equal(arcpayMatters(nautilus), false);
	assert.equal(arcpayMatters(approved), true);
});

test('the Nautilus dialog refuses an Arcpay listing and no other', () => {
	assert.match(arcpayRefusal({ source: 'arcpay' }) ?? '', /cancel that listing first/);
	assert.equal(arcpayRefusal({ source: null }), null);
	assert.equal(arcpayRefusal(null), null);
});
