import { test } from 'node:test';
import assert from 'node:assert/strict';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { toAtomicPrice } from './atomicPrice.ts';

const prices: [number, number, string][] = [
	[8.2, 6, '8200000'],
	[1.001, 6, '1001000'],
	[16.1, 6, '16100000'],
	[2.3, 6, '2300000'],
	[0.000001, 6, '1'],
	[1234567.891234, 6, '1234567891234'],
	[0, 6, '0'],
	[42, 6, '42000000'],
	[42, 0, '42'],
	[1e-7, 7, '1'],
	[1e21, 6, '1000000000000000000000000000'],
	[1.23e21, 0, '1230000000000000000000']
];

for (const [price, decimals, atomic] of prices) {
	test(`converts ${price} exactly with ${decimals} decimals`, () => {
		assert.equal(toAtomicPrice(price, decimals), atomic);
	});
}

// Both 0.0000001 and 1e-7 have the same number binding.
for (const [price, decimals] of [
	[0.0000001, 6],
	[1.0000001, 6],
	[1.5, 0],
	[-1, 6],
	[NaN, 6],
	[Infinity, 6]
]) {
	test(`refuses ${price} with ${decimals} decimals`, () => {
		assert.throws(() => toAtomicPrice(price, decimals));
	});
}
