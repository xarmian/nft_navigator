import { test } from 'node:test';
import assert from 'node:assert/strict';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { messageHasComment, parseCollectionId, parseCommentId } from './loungeIds.ts';

test('parseCollectionId accepts positive safe integers and their decimal strings', () => {
	for (const id of [1, 42, Number.MAX_SAFE_INTEGER]) {
		assert.equal(parseCollectionId(id), id);
		assert.equal(parseCollectionId(String(id)), id);
	}
});

test('parseCollectionId rejects malformed strings and unsafe integers', () => {
	for (const raw of [
		'',
		' ',
		',',
		'%2C',
		'0',
		'042',
		'-1',
		'1.5',
		'1e3',
		' 42',
		'42,43',
		'abc',
		'４２',
		String(Number.MAX_SAFE_INTEGER + 1),
		Number.MAX_SAFE_INTEGER + 1
	]) {
		assert.equal(parseCollectionId(raw), null, JSON.stringify(raw));
	}
});

test('parseCollectionId rejects nonpositive numbers, fractions and other input types', () => {
	for (const raw of [undefined, null, 0, -1, NaN, 1.5, true, [42]]) {
		assert.equal(parseCollectionId(raw), null, String(raw));
	}
});

test('parseCommentId treats missing, empty and zero IDs as message reactions', () => {
	for (const raw of [undefined, null, '', 0, '0']) {
		assert.equal(parseCommentId(raw), null);
	}
});

test('parseCommentId accepts a positive comment ID as a number or string', () => {
	assert.equal(parseCommentId(17), 17);
	assert.equal(parseCommentId('17'), 17);
});

test('parseCommentId distinguishes invalid IDs from message reactions', () => {
	for (const raw of ['abc', ' ', '017', -1, 1.5, NaN, false, Number.MAX_SAFE_INTEGER + 1]) {
		assert.equal(parseCommentId(raw), undefined, String(raw));
	}
});

test('messageHasComment matches only comments on the given message', () => {
	const message = { comments: [{ id: 3 }, { id: 17 }, { id: '21' }] };
	assert.equal(messageHasComment(message, 17), true);
	assert.equal(messageHasComment(message, 21), true);
	assert.equal(messageHasComment(message, 18), false);
});

test('messageHasComment returns false without a message or comments', () => {
	assert.equal(messageHasComment({}, 17), false);
	assert.equal(messageHasComment(null, 17), false);
	assert.equal(messageHasComment(undefined, 17), false);
});
