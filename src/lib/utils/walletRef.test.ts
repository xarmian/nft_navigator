import { test } from 'node:test';
import assert from 'node:assert/strict';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { pickerInstanceFor, signerOf, toWalletRef } from './walletRef.ts';

const account = { address: 'A', walletId: 'wallet' };

test('a missing account has no wallet reference or signer', () => {
	assert.equal(toWalletRef(null), null);
	assert.equal(toWalletRef(undefined), null);
	assert.equal(signerOf(null), null);
});

test('missing flags default to false and the signer identifies the account and wallet', () => {
	const ref = toWalletRef(account);
	assert.deepEqual(ref, { ...account, isWatch: false, authenticated: false });
	assert.deepEqual(signerOf(ref), account);
});

test('watch accounts retain their flags but cannot sign', () => {
	const watched = { ...account, isWatch: true, authenticated: true };
	const ref = toWalletRef(watched);
	assert.deepEqual(ref, watched);
	assert.equal(signerOf(ref), null);
});

test('the picker moves from the phone menu to the header at 1024 pixels', () => {
	assert.equal(pickerInstanceFor(1023), 'menu');
	assert.equal(pickerInstanceFor(1024), 'header');
});
