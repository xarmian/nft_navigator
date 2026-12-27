import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { saleAction } from './saleAction.ts';

test('a listed piece can be canceled on Arcpay and repriced elsewhere', () => {
	assert.equal(saleAction({ source: 'arcpay' }), 'cancel');
	assert.equal(saleAction({ source: 'nautilus' }), 'price');
	assert.equal(saleAction({}), 'price');
	assert.equal(saleAction(null), 'list');
});
