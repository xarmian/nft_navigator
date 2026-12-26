import { test } from 'node:test';
import assert from 'node:assert/strict';
import algosdk from 'algosdk';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import * as recipients from './recipients.ts';

const {
	recipientOf,
	fieldText,
	readPaste,
	usableSuggestions,
	answerIsCurrent,
	enterTakes,
	fieldNote,
	firstWithoutAddress,
	leaveOut,
	lostCount
} = recipients as typeof import('./recipients');

const address = (n: number) => algosdk.encodeAddress(new Uint8Array(32).fill(n));
const [A, B, C, D] = [1, 2, 3, 4].map(address);
const zero = address(0);
const cut = B.slice(0, 57);
const wrongSum = `${B.slice(0, 10)}${B[10] === 'A' ? 'B' : 'A'}${B.slice(11)}`;

function refusal(pasted: string, room: number | null) {
	const result = readPaste(pasted, room);
	assert.equal(result.kind, 'refuse', JSON.stringify(result));
	return result.kind === 'refuse' ? result.message : '';
}

test('only a text that is a valid address has a recipient', () => {
	assert.equal(recipientOf(A), A);
	assert.equal(recipientOf(`  ${A}\n`), A);
	for (const text of [
		'',
		' ',
		'alice',
		'alice.algo',
		cut,
		wrongSum,
		A.toLowerCase(),
		`${A} ${B}`
	]) {
		assert.equal(recipientOf(text), '', text);
	}
	assert.equal(recipientOf(undefined), '');
});

test('58 characters are not enough for an address', () => {
	assert.equal(wrongSum.length, 58);
	assert.equal(recipientOf(wrongSum), '');
	assert.equal(recipientOf('x'.repeat(58)), '');
});

test('an address replaced by other text is no longer the recipient', () => {
	for (const text of ['alice', 'a', A.slice(0, 57), `${A}x`, '']) {
		assert.equal(recipientOf(fieldText(text)), '', text);
	}
	assert.equal(recipientOf(fieldText(B)), B);
});

test('the field shows a valid address as it is sent, and other text as typed', () => {
	assert.equal(fieldText(` ${A} `), A);
	assert.equal(fieldText('two words '), 'two words ');
	const other = `${zero.slice(0, 57)}R`;
	assert.ok(algosdk.isValidAddress(other));
	assert.equal(fieldText(other), zero);
	assert.equal(recipientOf(other), zero);
});

test('a list with an entry that is too short changes nothing', () => {
	const message = refusal(`${A}\n${cut}\n${C}`, 3);
	assert.match(message, /^Entry 2, /);
	assert.ok(message.includes(cut.slice(0, 12)));
	assert.ok(!message.includes(cut));
});

test('a list with a wrong checksum changes nothing', () => {
	assert.match(refusal(`${A}\n${B}\n${wrongSum}`, 3), /^Entry 3, /);
	assert.match(refusal(`${wrongSum}\n${B}`, 3), /^Entry 1, /);
	assert.match(refusal(`${A}, bob`, 3), /^Entry 2, bob, /);
});

test('an empty entry in the middle of a list changes nothing', () => {
	assert.match(refusal(`${A}\n\n${C}`, 3), /^Entry 2 is empty/);
	assert.match(refusal(`${A}\r\n  \r\n${C}`, 3), /^Entry 2 is empty/);
	assert.match(refusal(`${A},,${C}`, 3), /^Entry 2 is empty/);
	assert.match(refusal(`${A}, ,${C}`, 3), /^Entry 2 is empty/);
	assert.match(refusal(`${A}\t\t${C}`, 3), /^Entry 2 is empty/);
});

test('empty lines at the start and the end are ignored', () => {
	assert.deepEqual(readPaste(`\n \r\n${A}\r\n ${B} \n\n`, 2), { kind: 'fill', addresses: [A, B] });
	assert.deepEqual(readPaste(`${A},${B},`, 2), { kind: 'fill', addresses: [A, B] });
});

test('lines, commas, tabs and spaces separate addresses', () => {
	for (const between of ['\n', '\r\n', '\r', ',', ', ', ' , ', '\t', ' ', '    ']) {
		assert.deepEqual(
			readPaste([A, B, C].join(between), 3),
			{ kind: 'fill', addresses: [A, B, C] },
			JSON.stringify(between)
		);
	}
});

test('more addresses than pieces from this field down change nothing', () => {
	assert.match(refusal(`${A}\n${B}\n${C}`, 2), /3 addresses.* 2 pieces/);
	assert.match(refusal(`${A} ${B}`, 1), /2 addresses.* 1 piece /);
	assert.deepEqual(readPaste(`${A}\n${B}`, 5), { kind: 'fill', addresses: [A, B] });
});

test('the same address may be in a list more than once', () => {
	assert.deepEqual(readPaste(`${A}\n${A}`, 2), { kind: 'fill', addresses: [A, A] });
});

test('a field with one recipient takes one address and refuses several', () => {
	assert.deepEqual(readPaste(` \n${A}\n `, null), { kind: 'fill', addresses: [A] });
	for (const pasted of [`${A}\n${B}`, `${A} ${B}`, `${A},${B}`, `${A}\n${cut}`, `alice ${A}`]) {
		assert.match(refusal(pasted, null), /one address/);
	}
	assert.match(refusal(`${A.slice(0, 30)}\n${A.slice(30)}`, null), /one address/);
});

test('text that is no list is pasted as text', () => {
	for (const pasted of ['', '\n', 'alice', 'alice.algo', 'two words', cut, wrongSum, ` ${cut}\n`]) {
		assert.deepEqual(readPaste(pasted, null), { kind: 'text' }, pasted);
		assert.deepEqual(readPaste(pasted, 3), { kind: 'text' }, pasted);
	}
});

test('suggestions without a valid address are left out', () => {
	assert.deepEqual(
		usableSuggestions([
			{ address: A, name: 'a' },
			{ address: cut, name: 'b' },
			{ address: C, name: 'c' }
		]),
		[
			{ address: A, name: 'a' },
			{ address: C, name: 'c' }
		]
	);
});

test('an answer counts only for the text and the request it belongs to', () => {
	const asked = { id: 4, text: 'carol' };
	assert.equal(answerIsCurrent(asked, { id: 4, text: 'carol' }), true);
	assert.equal(answerIsCurrent(asked, { id: 5, text: 'carol' }), false);
	assert.equal(answerIsCurrent(asked, { id: 4, text: 'bob' }), false);
});

test('Enter takes the highlighted suggestion, the address in the field, or the first suggestion', () => {
	const found = [
		{ address: A, name: 'a' },
		{ address: B, name: 'b' }
	];
	assert.equal(enterTakes('al', found, 1), B);
	assert.equal(enterTakes('al', found, -1), A);
	assert.equal(enterTakes('', found, -1), A);
	assert.equal(enterTakes(` ${C} `, [], -1), C);
});

test('Enter never passes raw text on', () => {
	for (const text of ['', 'carol', cut, wrongSum]) {
		assert.equal(enterTakes(text, [], -1), '', text);
		assert.equal(enterTakes(text, [], 3), '', text);
	}
	assert.equal(enterTakes('carol', [{ address: cut, name: 'carol' }], 0), '');
});

test('a field says why it has no recipient yet', () => {
	assert.equal(fieldNote('', 'idle', 0), '');
	assert.equal(fieldNote('  ', 'answered', 0), '');
	assert.equal(fieldNote(A, 'idle', 0), '');
	assert.equal(fieldNote('carol', 'searching', 0), 'Searching');
	assert.match(fieldNote('carol', 'answered', 0), /No wallet found/);
	assert.match(fieldNote('carol', 'answered', 2), /Not chosen yet/);
	assert.match(fieldNote('carol', 'idle', 0), /Not chosen yet/);
	assert.match(fieldNote(cut, 'idle', 0), /not a full, valid address/);
	assert.match(fieldNote(wrongSum, 'idle', 0), /not a full, valid address/);
});

test('17 pieces with a bad last destination: the check before sending finds it', () => {
	const destinations = Array.from({ length: 17 }, () => A);
	assert.equal(firstWithoutAddress(destinations), -1);
	for (const bad of ['', 'x', cut, wrongSum, undefined]) {
		assert.equal(firstWithoutAddress([...destinations.slice(0, 16), bad]), 16, bad);
	}
	assert.equal(firstWithoutAddress([undefined, 'x']), 0);
});

test('the recipient of the one piece left moves into the single field', () => {
	const each = { a: A, b: B };
	assert.deepEqual(leaveOut({ separate: true, single: D, each }, ['b']), {
		separate: false,
		single: B,
		each: {}
	});
	assert.deepEqual(leaveOut({ separate: true, single: D, each: { a: A, b: 'bo' } }, ['b']), {
		separate: false,
		single: 'bo',
		each: {}
	});
	assert.equal(leaveOut({ separate: true, single: D, each: { a: A } }, ['b']).single, '');
});

test('leaving a piece out keeps the other recipients with their pieces', () => {
	const each = { a: A, b: B, c: C };
	assert.deepEqual(leaveOut({ separate: true, single: '', each }, ['a', 'c']), {
		separate: true,
		single: '',
		each: { a: A, c: C }
	});
	assert.equal(leaveOut({ separate: false, single: D, each }, ['b']).single, D);
});

test('only a send to the zero address needs the checkbox', () => {
	assert.equal(lostCount('send', [A, zero, B, zero]), 2);
	assert.equal(lostCount('send', [zero]), 1);
	assert.equal(lostCount('send', [`${zero.slice(0, 57)}R`]), 1);
	assert.equal(lostCount('send', [A, B]), 0);
	assert.equal(lostCount('approve', [zero]), 0);
	assert.equal(lostCount('revoke', [zero]), 0);
});
