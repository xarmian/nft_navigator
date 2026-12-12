import { test } from 'node:test';
import assert from 'node:assert/strict';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { clampMenuShift } from './menuPlacement.ts';

test('a menu inside the viewport margins stays in place', () => {
	assert.equal(clampMenuShift(100, 224, 390), 0);
});

test('a menu touching both margins stays in place', () => {
	assert.equal(clampMenuShift(8, 374, 390), 0);
});

test('a menu past the left edge shifts right to the margin', () => {
	assert.equal(clampMenuShift(-45, 224, 390), 53);
});

test('a menu past the right edge shifts left to the margin', () => {
	assert.equal(clampMenuShift(200, 224, 390), -42);
});

test('a menu too wide to fit always aligns with the left margin', () => {
	assert.equal(clampMenuShift(-10, 400, 390), 18);
	assert.equal(clampMenuShift(20, 400, 390), -12);
});

test('a custom margin sets the distance from the viewport edge', () => {
	assert.equal(clampMenuShift(0, 100, 390, 12), 12);
});

test('non-finite inputs leave the menu in place', () => {
	assert.equal(clampMenuShift(NaN, 224, 390), 0);
	assert.equal(clampMenuShift(-45, Infinity, 390), 0);
	assert.equal(clampMenuShift(-45, 224, Infinity), 0);
	assert.equal(clampMenuShift(-45, 224, 390, NaN), 0);
});
