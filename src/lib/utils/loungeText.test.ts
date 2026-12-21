import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { safeImage, safeLink } from './loungeText.ts';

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

test('posts and comments are both shown through LoungeText, which shows tags as text', () => {
	const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
	const message = read('../../routes/(site)/lounge/[...cid]/Message.svelte');
	assert.equal(message.match(/<LoungeText\b/g)?.length, 2);
	assert.doesNotMatch(message, /svelte-markdown|@html/);
	const text = read('../component/lounge/LoungeText.svelte');
	assert.match(text, /{ html: LoungeHtml, image: LoungeImage, link: LoungeLink }/);
	assert.match(text, /<Markdown {source} renderers={renderers\b/);
	assert.match(read('../component/lounge/LoungeLink.svelte'), /safeLink\(href\)/);
	assert.match(read('../component/lounge/LoungeImage.svelte'), /safeImage\(href\)/);
	assert.doesNotMatch(read('../component/lounge/LoungeHtml.svelte'), /@html/);
});
