import { test } from 'node:test';
import assert from 'node:assert/strict';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { insertMessage, insertComment, savePost, sendReaction } from './loungeWrites.ts';

const message = { collectionId: 42, walletId: 'wallet', message: 'Hello', private: false, images: [] };
const comment = { parent_message_id: 17, walletId: 'wallet', comment: 'Hi' };

function writeClient(data: { id?: number }[] | null, error: Error | null = null) {
	return {
		from(table: string) {
			return {
				insert(row: object) {
					assert.equal(table, row === message ? 'messages' : 'comments');
					return Object.assign(Promise.resolve({ data: null, error }), {
						select: async () => ({ data, error })
					});
				}
			};
		},
		async rpc(name: string, args: object) {
			assert.equal(name, 'handle_reaction_json');
			assert.deepEqual(args, {
				p_message_id: 17,
				p_comment_id: null,
				p_wallet_id: 'wallet',
				p_reaction: 2
			});
			return { data: null, error };
		}
	};
}

test('database errors fail posts, replies and reactions', async (t) => {
	const log = t.mock.method(console, 'error', () => {});
	const client = writeClient(null, new Error('Write failed'));
	assert.equal(await insertMessage(client, message), null);
	assert.equal(await insertComment(client, comment), false);
	assert.equal(await sendReaction(client, 17, null, 'wallet', 2), false);
	assert.equal(log.mock.callCount(), 3);
});

test('a saved post returns its ID and replies and reactions succeed with null data', async () => {
	const client = writeClient([{ id: 17 }]);
	assert.equal(await insertMessage(client, message), 17);
	assert.equal(await insertComment(client, comment), true);
	assert.equal(await sendReaction(client, 17, null, 'wallet', 2), true);
});

test('a post requires a returned ID and keeps a zero ID', async () => {
	for (const data of [null, [], [{}]]) {
		assert.equal(await insertMessage(writeClient(data), message), null);
	}
	assert.equal(await insertMessage(writeClient([{ id: 0 }]), message), 0);
});

test('a picture that fails to store stops the post and removes its pictures', async (t) => {
	t.mock.method(console, 'error', () => {});
	const removed: string[] = [];
	let inserted = 0;
	const result = await savePost(['first', 'second'], {
		store: async (key: string) => {
			if (key === 'second') throw new Error('Upload failed');
		},
		remove: async (key: string) => {
			removed.push(key);
		},
		insert: async () => ++inserted
	});
	assert.equal(inserted, 0);
	assert.deepEqual(removed, ['first', 'second']);
	assert.equal(result, 'pictures not stored');
});
