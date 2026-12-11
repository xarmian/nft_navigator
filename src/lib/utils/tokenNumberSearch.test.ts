import { test } from 'node:test';
import assert from 'node:assert/strict';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { parseTokenNumberQuery, mergeTokenIdMatch, pinTokenFirst } from './tokenNumberSearch.ts';

test('parseTokenNumberQuery: plain number', () => assert.equal(parseTokenNumberQuery('2'), 2));
test('parseTokenNumberQuery: #N', () => assert.equal(parseTokenNumberQuery('#2'), 2));
test('parseTokenNumberQuery: NAME #N', () => assert.equal(parseTokenNumberQuery('DORKS #2'), 2));
test('parseTokenNumberQuery: NAME#N without a space', () => assert.equal(parseTokenNumberQuery('DORKS#15'), 15));
test('parseTokenNumberQuery: surrounding spaces are ignored', () => assert.equal(parseTokenNumberQuery('  DORKS #2  '), 2));
test('parseTokenNumberQuery: spaces around a plain number', () => assert.equal(parseTokenNumberQuery(' 42 '), 42));
test('parseTokenNumberQuery: leading zeros', () => assert.equal(parseTokenNumberQuery('#007'), 7));
test('parseTokenNumberQuery: zero', () => assert.equal(parseTokenNumberQuery('0'), 0));
test('parseTokenNumberQuery: # alone', () => assert.equal(parseTokenNumberQuery('#'), null));
test('parseTokenNumberQuery: NAME # alone', () => assert.equal(parseTokenNumberQuery('DORKS #'), null));
test('parseTokenNumberQuery: N# is not a token number', () => assert.equal(parseTokenNumberQuery('2#'), null));
test('parseTokenNumberQuery: decimal', () => assert.equal(parseTokenNumberQuery('2.5'), null));
test('parseTokenNumberQuery: #decimal', () => assert.equal(parseTokenNumberQuery('#2.5'), null));
test('parseTokenNumberQuery: NAME #decimal', () => assert.equal(parseTokenNumberQuery('DORKS #2.5'), null));
test('parseTokenNumberQuery: negative', () => assert.equal(parseTokenNumberQuery('-2'), null));
test('parseTokenNumberQuery: #negative', () => assert.equal(parseTokenNumberQuery('#-2'), null));
test('parseTokenNumberQuery: very long digit string', () => assert.equal(parseTokenNumberQuery('123456789012345678901234567890'), null));
test('parseTokenNumberQuery: very long #digits', () => assert.equal(parseTokenNumberQuery('DORKS #99999999999999999999'), null));
test('parseTokenNumberQuery: largest safe integer', () => assert.equal(parseTokenNumberQuery(String(Number.MAX_SAFE_INTEGER)), Number.MAX_SAFE_INTEGER));
test('parseTokenNumberQuery: empty', () => assert.equal(parseTokenNumberQuery(''), null));
test('parseTokenNumberQuery: spaces only', () => assert.equal(parseTokenNumberQuery('   '), null));
test('parseTokenNumberQuery: a word', () => assert.equal(parseTokenNumberQuery('Icy'), null));
test('parseTokenNumberQuery: NAME N without # is not a token number', () => assert.equal(parseTokenNumberQuery('DORKS 2'), null));
test('parseTokenNumberQuery: # followed by a space', () => assert.equal(parseTokenNumberQuery('# 2'), null));
test('parseTokenNumberQuery: digits then text', () => assert.equal(parseTokenNumberQuery('#2 Icy'), null));
test('parseTokenNumberQuery: undefined-like input', () => assert.equal(parseTokenNumberQuery(undefined as unknown as string), null));

const t = (tokenId: string, name = `T${tokenId}`) => ({ tokenId, name });

test('mergeTokenIdMatch: id match first, then text results', () => {
	const merged = mergeTokenIdMatch([t('2')], [t('5'), t('9')], 2);
	assert.deepEqual(merged.map((x: { tokenId: string }) => x.tokenId), ['2', '5', '9']);
});
test('mergeTokenIdMatch: removes the id match from the text results', () => {
	const merged = mergeTokenIdMatch([t('2')], [t('5'), t('2'), t('9')], 2);
	assert.deepEqual(merged.map((x: { tokenId: string }) => x.tokenId), ['2', '5', '9']);
});
test('mergeTokenIdMatch: missing id gives the text results alone', () => {
	const text = [t('5'), t('9')];
	assert.deepEqual(mergeTokenIdMatch([], text, 2), text);
});
test('mergeTokenIdMatch: both empty is empty', () => assert.deepEqual(mergeTokenIdMatch([], [], 2), []));
test('mergeTokenIdMatch: id match alone', () => {
	assert.deepEqual(mergeTokenIdMatch([t('2')], [], 2).map((x: { tokenId: string }) => x.tokenId), ['2']);
});
test('mergeTokenIdMatch: ignores id results for another token', () => {
	const merged = mergeTokenIdMatch([t('1'), t('3')], [t('5')], 2);
	assert.deepEqual(merged.map((x: { tokenId: string }) => x.tokenId), ['5']);
});
test('mergeTokenIdMatch: compares ids as strings', () => {
	const merged = mergeTokenIdMatch([{ tokenId: 2 }], [{ tokenId: '2' }, { tokenId: 4 }], 2);
	assert.deepEqual(merged.map((x: { tokenId: string | number }) => String(x.tokenId)), ['2', '4']);
});
test('mergeTokenIdMatch: no token number keeps the text results', () => {
	const text = [t('5')];
	assert.deepEqual(mergeTokenIdMatch([t('2')], text, null), text);
});

const idsOf = (list: { tokenId: string }[]) => list.map((x) => x.tokenId);
test('pinTokenFirst: moves the pinned token to the front after sorting', () => {
	assert.deepEqual(idsOf(pinTokenFirst([t('1'), t('2'), t('3')], '2')), ['2', '1', '3']);
});
test('pinTokenFirst: already first is unchanged', () => {
	assert.deepEqual(idsOf(pinTokenFirst([t('2'), t('1')], '2')), ['2', '1']);
});
test('pinTokenFirst: no pin keeps the order', () => {
	assert.deepEqual(idsOf(pinTokenFirst([t('3'), t('1')], null)), ['3', '1']);
});
test('pinTokenFirst: a pin not in the list keeps the order', () => {
	assert.deepEqual(idsOf(pinTokenFirst([t('3'), t('1')], '9')), ['3', '1']);
});
