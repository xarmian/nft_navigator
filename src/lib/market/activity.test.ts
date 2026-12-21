import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { ISale } from '$lib/utils/mimir';
import type { SaleRecord } from './activity';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { collectSales, oldAnalyticsPath, salesCsv } from './activity.ts';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { activityUrl, artistLinks, groupLog, logEntries } from './collections.ts';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { findNames } from './search.ts';

test('addresses of the old analytics page open the matching log', () => {
	assert.equal(oldAnalyticsPath(undefined), '/activity');
	assert.equal(oldAnalyticsPath(''), '/activity');
	assert.equal(oldAnalyticsPath('collections/447482'), '/collection/447482/activity');
	assert.equal(oldAnalyticsPath('collection/447482/'), '/collection/447482/activity');
	assert.equal(oldAnalyticsPath('447482'), '/collection/447482/activity');
	assert.equal(oldAnalyticsPath('collections/0'), '/activity');
	assert.equal(oldAnalyticsPath('collections//evil.test'), '/activity');
	assert.equal(activityUrl(null, true, 3), '/activity?show=sales&page=3');
	assert.equal(activityUrl(5, false), '/collection/5/activity');
});

const sale = (id: string, timestamp: number) =>
	({ transactionId: id, collectionId: 1, tokenId: '1', timestamp }) as ISale;

test('every sale is found once when answers overlap', async () => {
	const all = [sale('a', 9), sale('b', 7), sale('c', 7), sale('d', 7), sale('e', 3)];
	const asked: (number | null)[] = [];
	const ask = async (until: number | null) => {
		asked.push(until);
		const left = all.filter((entry) => until === null || entry.timestamp <= until);
		return { sales: left.slice(0, 4), total: left.length };
	};
	const found: ISale[] = await collectSales(ask);
	assert.deepEqual(
		found.map((entry) => entry.transactionId),
		['a', 'b', 'c', 'd', 'e']
	);
	assert.deepEqual(asked, [null, 7]);
});

test('reading sales ends when an answer brings nothing new', async () => {
	let asked = 0;
	const found = await collectSales(async () => {
		asked++;
		return { sales: [sale('a', 5)], total: 10 };
	});
	assert.equal(found.length, 1);
	assert.equal(asked, 2);
});

test('the sales file has exact prices, and says when a currency is unknown', () => {
	const record: SaleRecord = {
		id: 'T',
		contractId: 4,
		tokenId: '9',
		from: 'S',
		to: 'B',
		at: 0,
		round: 3,
		price: 1_234_500_000
	};
	const lines = salesCsv([
		record,
		{ ...record, unit: { symbol: 'USDC', decimals: 2 } },
		{ ...record, unit: null }
	]).split('\n');
	assert.equal(
		lines[0],
		'Date/Time,Block,Transaction ID,Collection,Token,Seller,Buyer,Amount,Currency'
	);
	assert.equal(lines[1], '1970-01-01T00:00:00.000Z,3,T,4,9,S,B,1234.5,VOI');
	assert.match(lines[2], /,12345000,USDC$/);
	assert.match(lines[3], /,1234500000,Unknown$/);
});

test('a log of several collections keeps pieces with the same number apart', () => {
	const move = (contractId: number) => ({
		transactionId: 'T',
		contractId,
		tokenId: '1',
		fromAddr: 'S',
		toAddr: 'B',
		timestamp: 5,
		round: 1
	});
	const sold = { id: 'T', contractId: 2, tokenId: '1', from: 'S', to: 'B', at: 5, price: 1 };
	const entries = logEntries([move(1), move(2)], [sold], 'ZERO');
	assert.deepEqual(
		entries.map((entry: { kind: string }) => entry.kind),
		['transfer', 'sale']
	);
	assert.equal(groupLog(logEntries([move(1), move(2)], [], 'ZERO')).length, 2);
});

test('links of an artist are shown only when they are plain https addresses', () => {
	const links = (value: Record<string, unknown>) => artistLinks(value);
	assert.deepEqual(
		links({
			website: 'https://www.gekofam.com',
			twitter: ' https://x.com/Gekofam?s=09 ',
			discord: 'https://discord.gg/fgMD3KAZWg'
		}),
		[
			{ label: 'gekofam.com', href: 'https://www.gekofam.com/' },
			{ label: 'x.com', href: 'https://x.com/Gekofam?s=09' },
			{ label: 'discord.gg', href: 'https://discord.gg/fgMD3KAZWg' }
		]
	);
	for (const value of [
		'javascript:alert(1)',
		'JAVASCRIPT://x.com/%0aalert(1)',
		'data:text/html,hi',
		'http://discord.gg/a',
		'//evil.test',
		'x.com/name',
		': https://x.com/name',
		'https:?//twitter.com/name',
		'https://x.com@evil.test/name',
		'https://user:pass@evil.test',
		'https://localhost/a',
		'https://1.2.3.4/a',
		'https://[::1]/a',
		'https://x.com:8443/a',
		'https://a b.test',
		'java\nscript:alert(1)',
		'',
		7,
		null,
		{ toString: () => 'https://evil.test' }
	]) {
		assert.deepEqual(links({ website: value }), [], String(value));
	}
});

test('the name of a link is the host it opens, whatever field it came from', () => {
	assert.deepEqual(artistLinks({ twitter: 'https://x.com.evil.test/x.com' }), [
		{ label: 'x.com.evil.test', href: 'https://x.com.evil.test/x.com' }
	]);
	assert.equal(artistLinks({ website: 'https://х.com/' })[0].label, 'xn--u1a.com');
	assert.equal(artistLinks({ website: 'https://a.test', twitter: 'https://a.test/' }).length, 1);
});

test('a failed name lookup is an error, and an empty one is not', async () => {
	const answer = (status: number, body: string) =>
		(async () => new Response(body, { status })) as unknown as typeof fetch;
	assert.deepEqual(await findNames(answer(200, '{"results":[]}'), 'zz'), []);
	assert.equal(
		(await findNames(answer(200, '{"results":[{"name":"a.voi","address":"A"},{}]}'), 'a')).length,
		1
	);
	await assert.rejects(findNames(answer(500, '{}'), 'a'));
	await assert.rejects(findNames(answer(200, '{"error":"down"}'), 'a'));
	await assert.rejects(findNames(answer(200, '<html>'), 'a'));
});
