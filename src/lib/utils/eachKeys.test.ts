import { test } from 'node:test';
import assert from 'node:assert/strict';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { withEachKeys } from './eachKeys.ts';

const keysOf = (rows: { key: string }[]) => rows.map((r) => r.key);

test('a unique item keeps its own id as its key', () => {
	const rows = withEachKeys([{ id: 3 }, { id: 1 }, { id: 2 }], (x: { id: number }) => x.id);
	assert.deepEqual(keysOf(rows), ['3', '1', '2']);
});

test('keys stay with their items when the list is reordered or filtered', () => {
	const a = { id: 'a' },
		b = { id: 'b' },
		c = { id: 'c' };
	const before = withEachKeys([a, b, c], (x: { id: string }) => x.id);
	const after = withEachKeys([c, a], (x: { id: string }) => x.id);
	const keyOf = (rows: { item: unknown; key: string }[], item: unknown) =>
		rows.find((r) => r.item === item)?.key;
	assert.equal(keyOf(after, a), keyOf(before, a));
	assert.equal(keyOf(after, c), keyOf(before, c));
});

test('a repeated id gets a distinct key for each later occurrence', () => {
	const rows = withEachKeys(
		[
			{ address: 'X', name: 'one' },
			{ address: 'Y', name: 'two' },
			{ address: 'X', name: 'three' },
			{ address: 'X', name: 'four' }
		],
		(w: { address: string }) => w.address
	);
	assert.deepEqual(keysOf(rows), ['X', 'Y', 'X#1', 'X#2']);
	assert.equal(new Set(keysOf(rows)).size, rows.length);
	assert.deepEqual(
		rows.map((r) => r.item.name),
		['one', 'two', 'three', 'four']
	);
});

test('an id that already looks like a repeat key cannot collide with one', () => {
	const rows = withEachKeys([{ id: 'X' }, { id: 'X' }, { id: 'X#1' }], (x: { id: string }) => x.id);
	assert.equal(new Set(keysOf(rows)).size, rows.length);
});

test('an empty or missing list gives no rows', () => {
	assert.deepEqual(
		withEachKeys([], (x: { id: string }) => x.id),
		[]
	);
	assert.deepEqual(
		withEachKeys(undefined, (x: { id: string }) => x.id),
		[]
	);
	assert.deepEqual(
		withEachKeys(null, (x: { id: string }) => x.id),
		[]
	);
});
