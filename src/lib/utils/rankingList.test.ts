import { test } from 'node:test';
import assert from 'node:assert/strict';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { rankingViewTokens, filterRankingTokens } from './rankingList.ts';

type T = {
	tokenId: string;
	owner?: string;
	ownerNFD?: string | null;
	contractId?: number;
	traits?: string[];
	metadata?: { name?: string; envoiName?: string; properties?: Record<string, string> };
};

const full: T[] = Array.from({ length: 120 }, (_, i) => ({
	tokenId: String(i + 1),
	owner: `OWNER${i % 7}`,
	contractId: 894888,
	traits: [i % 2 ? 'Icy' : 'Warm'],
	metadata: { name: `Dorky ${i + 1}`, properties: { Background: i % 2 ? 'Blue' : 'Red' } }
}));
const ids = (list: T[]) => list.map((x) => x.tokenId);
const ranking = (shared: T[], searchText = '', filters: Record<string, string> = {}) =>
	rankingViewTokens({ rankingLoaded: true, rankingTokens: full, sharedTokens: shared, searchText, filters });

test('rankingViewTokens: loaded Ranking renders the full list', () => assert.equal(ranking(full.slice(0, 10)).length, 120));
test('rankingViewTokens: full list survives a search result in the shared list', () => {
	assert.deepEqual(ids(ranking([full[4]])), ids(full));
});
test('rankingViewTokens: full list survives a clear that restores the first page', () => {
	assert.deepEqual(ids(ranking(full.slice(0, 10))), ids(full));
});
test('rankingViewTokens: full list survives a Load more on another tab', () => {
	assert.deepEqual(ids(ranking(full.slice(0, 60))), ids(full));
});
test('rankingViewTokens: full list survives an empty shared list', () => {
	assert.deepEqual(ids(ranking([])), ids(full));
});
test('rankingViewTokens: search filters the full list, not the shared list', () => {
	assert.deepEqual(ids(ranking([full[0]], 'Dorky 11')), ['11', '110', '111', '112', '113', '114', '115', '116', '117', '118', '119']);
});
test('rankingViewTokens: before Ranking has loaded it shows the shared list', () => {
	const shared = full.slice(0, 10);
	assert.deepEqual(
		rankingViewTokens({ rankingLoaded: false, rankingTokens: [], sharedTokens: shared, searchText: 'x', filters: {} }),
		shared
	);
});

test('filterRankingTokens: empty query keeps every token', () => assert.equal(filterRankingTokens(full, '', {}).length, 120));
test('filterRankingTokens: matches name case-insensitively', () => assert.deepEqual(ids(filterRankingTokens(full, 'dorky 12', {})), ['12', '120']));
test('filterRankingTokens: matches a trait', () => assert.equal(filterRankingTokens(full, 'icy', {}).length, 60));
test('filterRankingTokens: matches token id by substring', () => {
	const list: T[] = [{ tokenId: '7' }, { tokenId: '17' }, { tokenId: '8' }];
	assert.deepEqual(ids(filterRankingTokens(list, '7', {})), ['7', '17']);
});
test('filterRankingTokens: matches owner', () => assert.equal(filterRankingTokens(full, 'owner3', {}).length, 17));
test('filterRankingTokens: matches owner NFD', () => {
	const list: T[] = [{ tokenId: '1', ownerNFD: 'alice.algo' }, { tokenId: '2', ownerNFD: null }];
	assert.deepEqual(ids(filterRankingTokens(list, 'alice', {})), ['1']);
});
test('filterRankingTokens: matches envoi name only for the envoi contract', () => {
	const list: T[] = [
		{ tokenId: '1', contractId: 797609, metadata: { envoiName: 'bob.voi' } },
		{ tokenId: '2', contractId: 1, metadata: { envoiName: 'bob.voi' } }
	];
	assert.deepEqual(ids(filterRankingTokens(list, 'bob', {})), ['1']);
});
test('filterRankingTokens: trait filters must all match', () => {
	assert.equal(filterRankingTokens(full, '', { Background: 'Blue' }).length, 60);
	assert.equal(filterRankingTokens(full, 'icy', { Background: 'Red' }).length, 0);
});
test('filterRankingTokens: empty filter values are ignored', () => assert.equal(filterRankingTokens(full, '', { Background: '' }).length, 120));
test('filterRankingTokens: a token number query also matches that exact id', () => {
	const list: T[] = [
		{ tokenId: '2', metadata: { name: 'Something' } },
		{ tokenId: '20', metadata: { name: 'Other' } }
	];
	assert.deepEqual(ids(filterRankingTokens(list, 'DORKS #2', {})), ['2']);
});
test('filterRankingTokens: a token number query still matches names', () => {
	const list: T[] = [{ tokenId: '9', metadata: { name: 'DORKS #2 tribute' } }];
	assert.deepEqual(ids(filterRankingTokens(list, 'DORKS #2', {})), ['9']);
});
