import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Slice } from './draw';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import * as draw from './draw.ts';

test('a name that is there twice has a slice twice as wide', () => {
	const wheel: Slice[] = draw.slices(draw.readNames('a\nb\n\n  \na\nc'));
	assert.deepEqual(
		wheel.map(({ name, chances, from, to }) => [name, chances, (to - from) / (2 * Math.PI)]),
		[
			['a', 2, 0.5],
			['b', 1, 0.25],
			['c', 1, 0.25]
		]
	);
	assert.deepEqual(draw.slices([]), []);
	assert.match(draw.slices(['only'])[0].path, /^M\S+ \S+A.*A.*Z$/);
});

test('the wheel stops within one full turn, and names who is at the pointer', () => {
	assert.equal(
		draw.spinTime(() => 0),
		10000
	);
	assert.equal(draw.turnAfter(draw.spinTime(() => 0)), 1800);
	assert.equal(draw.turnAfter(draw.spinTime(() => 0.5)), 1980);
	const wheel = draw.slices(['top right', 'bottom right', 'bottom left', 'top left']);
	assert.equal(draw.atPointer(wheel, 45), 'top right');
	assert.equal(draw.atPointer(wheel, 359), 'bottom right');
	assert.equal(draw.atPointer(wheel, 1800 + 135), 'top left');
	assert.equal(draw.atPointer(wheel, 1800 + 225), 'bottom left');
	assert.equal(draw.atPointer([], 10), null);
});

test('every place on the wheel is reached equally often', () => {
	const wheel = draw.slices(['a', 'b', 'b', 'c']);
	const seen: Record<string, number> = { a: 0, b: 0, c: 0 };
	for (let i = 0; i < 4000; i++) {
		seen[
			draw.atPointer(wheel, draw.turnAfter(draw.spinTime(() => (i + 0.5) / 4000))) ?? 'nobody'
		]++;
	}
	assert.deepEqual(seen, { a: 1000, b: 2000, c: 1000 });
});

test('mixing keeps every name, and the walk takes 3 to 10 seconds', () => {
	const names = ['a', 'b', 'c', 'd'];
	assert.deepEqual(draw.shuffle(names).sort(), names);
	assert.deepEqual(
		draw.shuffle(names, () => 0),
		['b', 'c', 'd', 'a']
	);
	assert.equal(
		draw.walkSeconds(() => 0),
		3
	);
	assert.equal(
		draw.walkSeconds(() => 0.9999),
		10
	);
});

test('a seller counts when online with a healthy node of the right version', () => {
	const row = (health: number, version: string, addresses: string[] | null) => {
		const node: unknown[] = Array(14).fill(null);
		node[2] = health;
		node[11] = addresses;
		node[13] = version;
		return node;
	};
	const health = draw.healthByAddress([
		row(5, '3.22.1', ['good', 'first good']),
		row(4.9, '3.22.1', ['sick', 'first good']),
		row(9, '3.21.0', ['old']),
		row(9, '3.22.1', null)
	]);
	const status = new Map(
		['good', 'sick', 'old', 'first good'].map((name) => [name, 'Online'] as const)
	);
	assert.equal(draw.qualifies('good', status, health), true);
	for (const seller of ['sick', 'old', 'first good', 'unknown']) {
		assert.equal(draw.qualifies(seller, status, health), false, seller);
	}
	assert.equal(draw.qualifies('good', new Map([['good', 'Offline']]), health), false);
	assert.equal(draw.pickOne([]), null);
	assert.equal(
		draw.pickOne(['a', 'b'], () => 0.6),
		'b'
	);
});
