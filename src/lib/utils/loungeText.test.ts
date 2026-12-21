import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { readPoll, readPost, safeImage, safeLink } from './loungeText.ts';

test('a link opens a web page, a mail address or a page of this site', () => {
	assert.equal(safeLink('https://voi.network/a?b=1#c'), 'https://voi.network/a?b=1#c');
	assert.equal(safeLink(' HTTP://voi.network '), 'http://voi.network/');
	assert.equal(safeLink('mailto:a@voi.network'), 'mailto:a@voi.network');
	assert.equal(safeLink('/collection/447482'), '/collection/447482');
});

test('any other link is refused', () => {
	for (const href of [
		'javascript:alert(1)',
		' JavaScript:alert(1)',
		'java\nscript:alert(1)',
		'\u0001javascript:alert(1)',
		'data:text/html,x',
		'vbscript:x',
		'blob:https://voi.network/x',
		'//voi.network',
		'/\\voi.network',
		'/\t/voi.network',
		'page',
		'https://',
		'',
		undefined,
		null,
		7
	]) {
		assert.equal(safeLink(href), null, JSON.stringify(href));
	}
});

test('a picture comes from a web address', () => {
	assert.equal(safeImage('https://voi.network/a.png'), 'https://voi.network/a.png');
	for (const href of ['mailto:a@voi.network', '/logout', 'data:image/svg+xml,x', 'javascript:1']) {
		assert.equal(safeImage(href), null, href);
	}
});

test('a post is read into parts, and mail addresses stay as they are', () => {
	const [paragraph] = readPost('Hi **you**, bob@voi.network') ?? [];
	assert.equal(paragraph.type, 'paragraph');
	assert.match(JSON.stringify(paragraph), /"href":"mailto:bob@voi.network"/);
	assert.equal(readPost('')?.length, 0);
});

test('a post that is very long or deeply nested is shown as it was typed', () => {
	assert.ok(readPost('a'.repeat(4000)));
	assert.equal(readPost('a'.repeat(4001)), null);
	assert.ok(readPost('> '.repeat(5) + 'a'));
	assert.ok(readPost('- a\n  - b\n    - c\n      - d'));
	for (const mark of ['>', '- ', '> ', '1. ']) {
		assert.equal(readPost(mark.repeat(1000) + 'a'), null, mark);
	}
});

test('a poll without answers is no poll', () => {
	const poll = { options: { 0: 'Yes' }, endTime: '', voteWeight: 'wallet', publicVoting: false };
	assert.equal(readPoll(poll as never), poll);
	for (const bad of [null, undefined, {}, { options: null }, { options: 'x' }, 'x', 7]) {
		assert.equal(readPoll(bad as never), undefined, JSON.stringify(bad));
	}
});

test('posts and comments are shown through LoungeText and its own parts', () => {
	const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
	const message = read('../../routes/(site)/lounge/[...cid]/Message.svelte');
	assert.equal(message.match(/<LoungeText\b/g)?.length, 2);
	assert.doesNotMatch(message, /svelte-markdown|@html/);
	const part = (name: string) => read(`../component/lounge/Lounge${name}.svelte`);
	const text = part('Text');
	for (const name of ['Code', 'Html', 'Image', 'Link']) {
		assert.match(text, new RegExp(`${name.toLowerCase()}: Lounge${name}\\b`));
		assert.doesNotMatch(part(name), /@html/);
	}
	assert.match(text, /<Markdown source={parts\b[^>]* renderers={renderers\b/);
	assert.match(part('Link'), /link = \$derived\(safeLink\(href\)\)[^]*{#if link}[^]*href={link}/);
	assert.match(part('Image'), /src = \$derived\(safeImage\(href\)\)[^]*{#if src}[^]*<img {src}/);
	assert.doesNotMatch(part('Code'), /class/);
	assert.match(message, /poll = readPoll\(message\.poll\)/);
});
