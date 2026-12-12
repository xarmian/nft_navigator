import { test } from 'node:test';
import assert from 'node:assert/strict';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { readLoungeMessages } from './loungeFeed.ts';

const guest = { walletId: undefined, isValid: false };
const unverified = { walletId: 'wallet', isValid: false };
const verified = { walletId: 'wallet', isValid: true };
const posts = [{ collectionId: '42', walletId: 'author', message: 'Hello', private: false, timestamp: '2026-01-01' }];

async function readFeed(
	cid: string,
	wallet: typeof guest | typeof verified,
	contractIds: number[] = [],
	messageId: string | null = null
) {
	const calls: unknown[] = [];
	const messages = await readLoungeMessages({ cid, messageId, ...wallet, limit: 100 }, {
		async getTokens(params) {
			calls.push(['getTokens', params]);
			if (!params.owner && !params.contractId) throw new Error('Missing owner or contract');
			return contractIds.map((contractId) => ({ contractId }));
		},
		async getMessages(...args) {
			calls.push(['getMessages', ...args]);
			return posts;
		}
	});
	return { calls, messages };
}

for (const [name, wallet] of Object.entries({ guest, unverified, verified })) {
	test(`all returns only public posts for ${name}`, async () => {
		assert.deepEqual(await readFeed('all', wallet), {
			calls: [['getMessages', null, null, false, wallet.walletId, 100]],
			messages: posts
		});
	});

	test(`0 skips all reads for ${name}`, async () => {
		assert.deepEqual(await readFeed('0', wallet), { calls: [], messages: [] });
	});
}

test('myfeed skips all reads without a wallet', async () => {
	assert.deepEqual(await readFeed('myfeed', guest), { calls: [], messages: [] });
});

for (const [name, wallet] of Object.entries({ unverified, verified })) {
	test(`myfeed skips messages for an empty ${name} wallet`, async () => {
		assert.deepEqual(await readFeed('myfeed', wallet), {
			calls: [['getTokens', { owner: 'wallet' }]],
			messages: []
		});
	});
}

test('myfeed requests only public posts for an unverified owner', async () => {
	assert.deepEqual(await readFeed('myfeed', unverified, [42]), {
		calls: [
			['getTokens', { owner: 'wallet' }],
			['getMessages', ['42'], null, false, 'wallet', 100]
		],
		messages: posts
	});
});

test('myfeed includes private posts once per collection for a verified owner', async () => {
	assert.deepEqual(await readFeed('myfeed', verified, [42, 42, 73]), {
		calls: [
			['getTokens', { owner: 'wallet' }],
			['getMessages', ['42', '73'], null, true, 'wallet', 100]
		],
		messages: posts
	});
});

for (const cid of [',', ' ', 'abc', '42abc']) {
	test(`invalid collection ID "${cid}" skips all reads for a verified wallet`, async () => {
		assert.deepEqual(await readFeed(cid, verified, [42]), { calls: [], messages: [] });
	});
}

for (const messageId of [null, '17']) {
	const page = messageId ? 'message' : 'collection';
	for (const [name, wallet] of Object.entries({ guest, unverified })) {
		test(`${page} requests only public posts without checking ownership for ${name}`, async () => {
			assert.deepEqual(await readFeed('42', wallet, [42], messageId), {
				calls: [['getMessages', '42', messageId, false, wallet.walletId, 100]],
				messages: posts
			});
		});
	}

	for (const ownsToken of [false, true]) {
		test(`${page} checks ownership for a verified ${ownsToken ? 'owner' : 'nonowner'}`, async () => {
			assert.deepEqual(await readFeed('42', verified, ownsToken ? [42] : [], messageId), {
				calls: [
					['getTokens', { owner: 'wallet', contractId: '42' }],
					['getMessages', '42', messageId, ownsToken, 'wallet', 100]
				],
				messages: posts
			});
		});
	}
}
