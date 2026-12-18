import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-expect-error Direct execution requires the .ts extension.
import { ulujsAlgod, withLegacyBalanceFields } from './ulujsAlgod.ts';

class Account {
	amount = 110000n;
	minBalance = 100000n;
	authAddr = { publicKey: new Uint8Array(32) };
}

test('balance conversion keeps the account, its prototype and its authorization address', () => {
	const account = new Account();
	const { authAddr } = account;
	const result = withLegacyBalanceFields(account);
	assert.equal(result, account);
	assert.equal(Object.getPrototypeOf(result), Account.prototype);
	assert.equal(result.authAddr, authAddr);
	assert.equal(result.minBalance, 100000n);
	assert.equal(result.amount, 110000);
	assert.equal(result['min-balance'], 100000);
});

test('chained account requests keep their receiver and return numeric balances for box costs', async () => {
	const account = new Account();
	const request = {
		exclude(value: string) {
			assert.equal(this, request);
			assert.equal(value, 'all');
			return this;
		},
		async do(headers: object) {
			assert.equal(this, request);
			assert.deepEqual(headers, { test: 'header' });
			return account;
		}
	};
	const client = {
		accountInformation(addr: string) {
			assert.equal(this, client);
			assert.equal(addr, 'address');
			return request;
		}
	};
	const wrapped = ulujsAlgod(client);
	const result = await wrapped.accountInformation('address').exclude('all').do({ test: 'header' });
	assert.equal(result, account);
	const { amount, 'min-balance': min } = result as unknown as {
		amount: number;
		'min-balance': number;
	};
	assert.equal(amount - min, 10000);
	assert.equal(28500 - (amount - min), 18500);
});

test('other client methods and properties use the original client', () => {
	const client = {
		params: {},
		getTransactionParams() {
			assert.equal(this, client);
			return this.params;
		},
		accountInformation: () => ({ do: async () => new Account() })
	};
	const wrapped = ulujsAlgod(client);
	assert.equal(wrapped.params, client.params);
	assert.equal(wrapped.getTransactionParams(), client.params);
});
