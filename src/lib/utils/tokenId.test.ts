import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ABIType } from 'algosdk';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { exactTokenId } from './tokenId.ts';

test('preserves a large token ID through uint256 encoding', () => {
	const digits = '137397648112249652901074940877813252028403930677483173863819927881753632514';
	const id = exactTokenId(digits);
	assert.equal(id.toString(), digits);
	const uint256 = ABIType.from('uint256');
	assert.equal(uint256.decode(uint256.encode(id)).toString(), digits);
});

for (const input of ['0', '42', 42, '9007199254740993']) {
	test(`converts token ID ${JSON.stringify(input)} exactly`, () => {
		assert.equal(exactTokenId(input), BigInt(input));
	});
}

for (const input of [
	'',
	'0x10',
	'1e3',
	'-1',
	'1.5',
	' ',
	' 42 ',
	-1,
	1.5,
	NaN,
	Number.MAX_SAFE_INTEGER + 1,
	undefined,
	null
]) {
	test(`refuses token ID ${typeof input === 'string' ? JSON.stringify(input) : input}`, () => {
		assert.throws(
			() => exactTokenId(input as string | number),
			new Error("This token's id could not be read.")
		);
	});
}
