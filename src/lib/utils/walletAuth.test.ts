import { test } from 'node:test';
import assert from 'node:assert/strict';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { zeroAddress } from '../data/constants.ts';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { isWalletVerified } from './walletAuth.ts';

const token = 'sample-token';

for (const [name, walletId, credential] of [
	['a missing wallet', undefined, token],
	['an empty wallet', '', token],
	['a missing token', 'wallet', undefined],
	['an empty token', 'wallet', ''],
	['the zero address', zeroAddress, token]
]) {
	test(`skips verification for ${name}`, async (t) => {
		const verify = t.mock.fn(async () => true);
		assert.equal(await isWalletVerified(walletId, credential, verify), false);
		assert.equal(verify.mock.callCount(), 0);
	});
}

test('accepts a wallet when the verifier returns true for its credentials', async () => {
	assert.equal(await isWalletVerified('wallet', token, async (id, value) => {
		return id === 'wallet' && value === token;
	}), true);
});

test('rejects false and truthy non-boolean verification results', async () => {
	assert.equal(await isWalletVerified('wallet', token, async () => false), false);
	// @ts-expect-error Exercise a verifier that violates its return type.
	assert.equal(await isWalletVerified('wallet', token, async () => 'true'), false);
});

test('logs only the error message when verification rejects', async (t) => {
	const log = t.mock.method(console, 'error', () => {});
	const error = Object.assign(new Error('Expired'), { token });
	assert.equal(await isWalletVerified('wallet', token, () => Promise.reject(error)), false);
	assert.deepEqual(log.mock.calls.map(call => call.arguments), [['Expired']]);
});

test('redacts the token from the message when verification throws synchronously', async (t) => {
	const log = t.mock.method(console, 'error', () => {});
	assert.equal(await isWalletVerified('wallet', token, () => {
		throw new Error(`Invalid ${token}`);
	}), false);
	assert.deepEqual(log.mock.calls.map(call => call.arguments), [['Invalid [redacted]']]);
});
