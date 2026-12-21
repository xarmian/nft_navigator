import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { IPoll } from '$lib/data/types';
import type { Draft } from './lounge';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import * as lounge from './lounge.ts';

test('an address opens one lounge, a feed or nothing', () => {
	assert.deepEqual(lounge.readFeed('all'), { kind: 'all' });
	assert.deepEqual(lounge.readFeed('myfeed'), { kind: 'mine' });
	assert.deepEqual(lounge.readFeed('447482/12'), { kind: 'collection', contractId: 447482 });
	for (const path of ['0', '-1', '1e3', 'abc', '', '99999999999999999']) {
		assert.equal(lounge.readFeed(path), null, path);
	}
});

test('a link in a post cannot run a script', () => {
	assert.equal(lounge.safeLink('https://voi.network/a'), 'https://voi.network/a');
	assert.equal(lounge.safeLink('http://voi.network'), 'http://voi.network/');
	assert.equal(lounge.safeLink('/collection/5'), '/collection/5');
	assert.equal(lounge.safeLink('mailto:a@b.test'), 'mailto:a@b.test');
	for (const href of [
		'javascript:alert(1)',
		' JavaScript:alert(1)',
		'java\nscript:alert(1)',
		'data:text/html,x',
		'vbscript:x',
		'//evil.test',
		'/\\evil.test',
		'blob:https://a.test/x',
		'#a',
		'',
		null
	]) {
		assert.equal(lounge.safeLink(href), null, String(href));
	}
	assert.equal(lounge.safeImage('mailto:a@b.test'), null);
	assert.equal(lounge.safeImage('/a.png'), null);
	assert.equal(lounge.safeImage('https://a.test/a.png'), 'https://a.test/a.png');
});

test('a poll shows shares, and winners only once it is over', () => {
	const poll: IPoll = {
		options: { 0: 'Yes', 1: 'No', 2: 'Maybe' },
		endTime: '2026-01-02T00:00:00Z',
		voteWeight: 'wallet',
		votes: { 0: 2, 1: 2 }
	};
	const open = lounge.pollView(poll, Date.parse('2026-01-01T00:00:00Z'));
	assert.equal(open.total, 4);
	assert.equal(open.ended, false);
	assert.deepEqual(
		open.options.map((option: { votes: number; share: number; wins: boolean }) => [
			option.votes,
			option.share,
			option.wins
		]),
		[
			[2, 0.5, false],
			[2, 0.5, false],
			[0, 0, false]
		]
	);
	const over = lounge.pollView(poll, Date.parse('2026-01-03T00:00:00Z'));
	assert.deepEqual(
		over.options.map((option: { wins: boolean }) => option.wins),
		[true, true, false]
	);
	const nobody = lounge.pollView({ ...poll, votes: undefined }, Date.parse('2026-01-03T00:00:00Z'));
	assert.equal(
		nobody.options.some((option: { wins: boolean }) => option.wins),
		false
	);
});

test('a post needs words or a picture, and a poll two answers and a later end', () => {
	const now = Date.parse('2026-01-01T00:00:00Z');
	const draft: Draft = { text: 'Hi', images: 0, poll: null, isPrivate: false };
	assert.equal(lounge.draftError(draft, now), null);
	assert.equal(lounge.draftError({ ...draft, text: ' ', images: 1 }, now), null);
	assert.ok(lounge.draftError({ ...draft, text: ' ' }, now));
	const poll = { options: ['a', '', ' b '], end: '2026-01-03T00:00', anyone: true };
	assert.equal(lounge.draftError({ ...draft, poll }, now), null);
	assert.ok(lounge.draftError({ ...draft, poll: { ...poll, options: ['a', ' '] } }, now));
	assert.ok(lounge.draftError({ ...draft, poll: { ...poll, end: '2025-01-01T00:00' } }, now));
	assert.ok(lounge.draftError({ ...draft, poll: { ...poll, end: '' } }, now));
	assert.deepEqual(lounge.draftPoll({ ...draft, poll })?.options, { 0: 'a', 2: 'b' });
	assert.equal(lounge.draftPoll({ ...draft, poll })?.publicVoting, true);
	assert.equal(lounge.draftPoll({ ...draft, poll, isPrivate: true })?.publicVoting, false);
	assert.equal(lounge.draftPoll(draft), null);
});

test('the reason of a refusal is read from both kinds of answer', async () => {
	const answer = (body: string) => new Response(body, { status: 401 });
	assert.equal(await lounge.refusal(answer('{"type":"error","error":{"message":"No."}}')), 'No.');
	assert.equal(await lounge.refusal(answer('{"message":"No."}')), 'No.');
	assert.match(await lounge.refusal(answer('<html>')), /Try again/);
});
