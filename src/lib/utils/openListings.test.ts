import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { findOpenListingIds, planCancel, planListing } from './openListings.ts';

const query = {
	baseUrl: 'https://indexer.example/v1',
	marketplaceId: 34,
	collectionId: 15,
	tokenId: '7'.repeat(75),
	seller: 'seller'
};
const row = {
	mpContractId: '34',
	collectionId: '15',
	tokenId: query.tokenId,
	seller: query.seller,
	mpListingId: 5,
	sale: null,
	delete: null
};

test('reads every page without active and keeps distinct open listing IDs in order', async () => {
	const signal = new AbortController().signal;
	const cursor = 'a+b/c=';
	const requests: URL[] = [];
	const ids = await findOpenListingIds({
		...query,
		signal,
		fetch: async (input, init) => {
			assert.equal(init?.signal, signal);
			assert.equal(init?.method ?? 'GET', 'GET');
			requests.push(new URL(String(input)));
			if (requests.length === 1)
				return Response.json({
					listings: [
						row,
						{ ...row, seller: 'other', mpListingId: null },
						{ ...row, collectionId: 16, mpListingId: 6 },
						{ ...row, mpContractId: 35, mpListingId: 7 },
						{ ...row, tokenId: String(BigInt(query.tokenId) + 1n), mpListingId: 8 },
						{ ...row, sale: {}, mpListingId: 9 },
						{ ...row, delete: {}, mpListingId: 10 }
					],
					'next-token': cursor
				});
			return Response.json({
				listings: [
					{ ...row, mpListingId: '9007199254740993' },
					{ ...row, mpListingId: '5' },
					{ ...row, collectionId: 15, mpContractId: 34, mpListingId: 0 }
				],
				'next-token': null
			});
		}
	});
	assert.deepEqual(ids, [5n, 9007199254740993n, 0n]);
	assert.equal(requests.length, 2);
	for (const [i, url] of requests.entries()) {
		assert.equal(url.origin + url.pathname, query.baseUrl + '/mp/listings');
		assert.deepEqual(Object.fromEntries(url.searchParams), {
			mpContractId: '34',
			collectionId: '15',
			tokenId: query.tokenId,
			seller: 'seller',
			sold: 'false',
			deleted: 'false',
			limit: '100',
			...(i ? { 'next-token': cursor } : {})
		});
	}
});

test('matches safe numeric token IDs and ignores unsafe numbers', async () => {
	const fetch = async () =>
		Response.json({
			listings: [
				{ ...row, tokenId: 7 },
				{ ...row, tokenId: 9007199254740992 }
			]
		});
	assert.deepEqual(await findOpenListingIds({ ...query, tokenId: '7', fetch }), [5n]);
	assert.deepEqual(await findOpenListingIds({ ...query, tokenId: '9007199254740992', fetch }), []);
});

test('rejects a failed second page instead of returning partial results', async () => {
	let calls = 0;
	await assert.rejects(
		findOpenListingIds({
			...query,
			fetch: async () => {
				if (++calls === 1) return Response.json({ listings: [row], 'next-token': 'more' });
				throw new Error('page two');
			}
		}),
		/page two/
	);
});

test('rejects HTTP errors, invalid JSON and missing or malformed listing arrays', async () => {
	for (const response of [
		Response.json({ listings: [] }, { status: 500 }),
		new Response('invalid'),
		Response.json({}),
		Response.json({ listings: {} })
	]) {
		await assert.rejects(findOpenListingIds({ ...query, fetch: async () => response }));
	}
});

test('rejects an open listing without an exact nonnegative ID', async () => {
	for (const mpListingId of [undefined, -1, '1.2', '1e2', '', 9007199254740992]) {
		await assert.rejects(
			findOpenListingIds({
				...query,
				fetch: async () => Response.json({ listings: [{ ...row, mpListingId }] })
			})
		);
	}
});

test('rejects a cursor cycle as soon as a cursor repeats', async () => {
	let calls = 0;
	await assert.rejects(
		findOpenListingIds({
			...query,
			fetch: async () => Response.json({ listings: [], 'next-token': String(++calls % 2) })
		})
	);
	assert.equal(calls, 3);
});

test('accepts 20 pages and refuses to fetch a 21st', async () => {
	let calls = 0;
	const pages = (total: number) =>
		findOpenListingIds({
			...query,
			fetch: async () =>
				Response.json({ listings: [row], 'next-token': ++calls < total ? String(calls) : null })
		});
	assert.deepEqual(await pages(20), [5n]);
	assert.equal(calls, 20);
	calls = 0;
	await assert.rejects(pages(21));
	assert.equal(calls, 20);
});

const success = (count: number, name = 'list') => ({
	success: true as const,
	txns: Array<string>(count).fill(name)
});
const failure = { success: false as const, error: 'group failed' };
const ids = Array.from({ length: 40 }, (_, i) => BigInt(i + 1));

test('a listing uses the complete group when it fits, including at the group limit', async () => {
	for (const selected of [[], ids.slice(0, 10)]) {
		const built = success(selected.length ? 16 : 1);
		const calls: bigint[][] = [];
		const plan = await planListing({
			ids: selected,
			buildListing: async (batch) => {
				calls.push(batch);
				return built;
			},
			buildDeletes: async () => failure
		});
		assert.deepEqual(calls, [selected]);
		assert.deepEqual(plan, { kind: 'list', txns: built.txns, deletedIds: selected });
	}
});

test('a first listing returns its own error without retrying', async () => {
	let calls = 0;
	const plan = await planListing({
		ids: [],
		buildListing: async () => {
			calls++;
			return failure;
		},
		buildDeletes: async () => success(1)
	});
	assert.deepEqual(plan, { kind: 'error', error: failure.error });
	assert.equal(calls, 1);
});

test('the listing error takes precedence when the listing also fails by itself', async () => {
	const plan = await planListing({
		ids,
		buildListing: async (batch) => {
			if (batch.length) throw new Error('combined build failed');
			return { success: false, error: 'listing failed' };
		},
		buildDeletes: async () => success(1)
	});
	assert.deepEqual(plan, { kind: 'error', error: 'listing failed' });
});

test('a 17-transaction listing clears the first group that fits and never sends the listing alone', async () => {
	const calls: string[] = [];
	const plan = await planListing({
		ids,
		buildListing: async (batch) => {
			calls.push('list ' + batch.length);
			return success(batch.length ? 17 : 2);
		},
		buildDeletes: async (batch) => {
			calls.push('delete ' + batch.length);
			return success(batch.length + 1, 'delete');
		}
	});
	assert.deepEqual(calls, ['list 40', 'list 0', 'list 40', 'delete 16', 'delete 8']);
	assert.deepEqual(plan, {
		kind: 'clear',
		txns: success(9, 'delete').txns,
		deletedIds: ids.slice(0, 8)
	});
});

test('a combined group that fails once is built again before any listing is cleared', async () => {
	const calls: string[] = [];
	const selected = ids.slice(0, 2);
	const plan = await planListing({
		ids: selected,
		buildListing: async (batch) => {
			calls.push('list ' + batch.length);
			return calls.length === 1 ? failure : success(5 + batch.length);
		},
		buildDeletes: async (batch) => {
			calls.push('delete ' + batch.length);
			return success(batch.length);
		}
	});
	assert.deepEqual(calls, ['list 2', 'list 0', 'list 2']);
	assert.deepEqual(plan, { kind: 'list', txns: success(7).txns, deletedIds: selected });
});

test('a failed last delete returns a retry message', async () => {
	const calls: number[] = [];
	const plan = await planListing({
		ids: ids.slice(0, 3),
		buildListing: async (batch) => success(batch.length ? 17 : 1),
		buildDeletes: async (batch) => {
			calls.push(batch.length);
			if (batch.length > 1) throw new Error('failed');
			return failure;
		}
	});
	assert.deepEqual(calls, [3, 1]);
	assert.equal(plan.kind, 'error');
	assert.match(plan.error, /older listings could not be removed.*try again later/i);
});

const notPrepared =
	'The listing could not be prepared, so nothing was sent to your wallet. Please try again.';

test('two network errors return an error and never clear the listings', async () => {
	let deletes = 0;
	const plan = await planListing({
		ids: [5n],
		buildListing: async (batch) => {
			if (batch.length) throw new TypeError('Failed to fetch');
			return success(2);
		},
		buildDeletes: async (batch) => {
			deletes++;
			return success(batch.length, 'delete');
		}
	});
	assert.deepEqual(plan, { kind: 'error', error: notPrepared });
	assert.equal(deletes, 0);
});

test('only an error that says the group does not fit clears listings', async () => {
	const address = 'A'.repeat(58);
	const status = 'Network request error. Received status ';
	const cases: [string, 'clear' | 'error'][] = [
		['17 transactions grouped together but max group size is 16', 'clear'],
		[
			'logic eval error: pc=123 dynamic cost budget exceeded, executing b: local program cost was 700',
			'clear'
		],
		['box read budget (2048) exceeded', 'clear'],
		['logic eval error: write budget (1024) exceeded 2048. Details: app=5, pc=9', 'clear'],
		['logic eval error: read budget exceeded (4096 > 2048)', 'clear'],
		['logic eval error: write budget exceeded (4096 > 2048) while creating box 0x6162', 'clear'],
		['cannot add extra box refs to satisfy write budget of 4096 bytes', 'clear'],
		['logic eval error: invalid Box reference 0x6162. Details: app=5, pc=9', 'clear'],
		['logic eval error: unavailable App 5. Details: app=6, pc=9', 'clear'],
		['logic eval error: unavailable Asset 5', 'clear'],
		[`logic eval error: unavailable Account ${address}`, 'clear'],
		[`logic eval error: unavailable Holding 5+${address}`, 'clear'],
		[`logic eval error: unavailable Local State 5+${address}`, 'clear'],
		['tx references exceed MaxAppTotalTxnReferences = 8', 'clear'],
		['tx.Boxes too long, max number of box references is 8', 'clear'],
		[status + '400 (Bad Request): box read budget (2048) exceeded', 'clear'],
		[status + '400 (Bad Request)', 'error'],
		[status + '503 (Service Unavailable)', 'error'],
		[status + '429 (Too Many Requests)', 'error'],
		[status + '429 (Too Many Requests): rate limit exceeded', 'error'],
		['rate limit exceeded', 'error'],
		['logic eval error: assert failed pc=9', 'error'],
		['', 'error']
	];
	for (const [text, kind] of cases) {
		for (const error of [text, new Error(text)]) {
			for (const thrown of [false, true]) {
				const plan = await planListing({
					ids: [5n],
					buildListing: async (batch) => {
						if (!batch.length) return success(2);
						if (thrown) throw error;
						return { success: false, error };
					},
					buildDeletes: async () => success(1, 'delete')
				});
				assert.deepEqual(
					plan,
					kind === 'clear'
						? { kind, txns: ['delete'], deletedIds: [5n] }
						: { kind, error: notPrepared },
					text
				);
			}
		}
	}
});

const buildApproval = async () => success(1, 'approval');
const alone = { txns: success(1, 'approval').txns, deletedIds: [] };

test('cancel builds the approval alone alongside the lookup, so it is ready when time runs out', async () => {
	const events: string[] = [];
	const plan = await planCancel({
		timeoutMs: 5,
		findIds: () => {
			events.push('lookup');
			return new Promise<bigint[]>(() => {});
		},
		buildCancel: async () => success(2),
		buildApproval: async () => {
			events.push('approval');
			return success(1, 'approval');
		}
	});
	assert.deepEqual(events, ['approval', 'lookup']);
	assert.deepEqual(plan, alone);
});

test('cancel does not wait for the approval alone when the group is ready', async () => {
	const plan = await planCancel({
		findIds: async () => [1n],
		buildCancel: async () => success(5, 'cancel'),
		buildApproval: () => new Promise<never>(() => {})
	});
	assert.deepEqual(plan, { txns: success(5, 'cancel').txns, deletedIds: [1n] });
});

test('cancel returns null only when the approval alone cannot be built either', async () => {
	for (const broken of [
		async () => failure,
		async () => {
			throw new Error('offline');
		}
	]) {
		const plan = await planCancel({
			findIds: async () => [1n],
			buildCancel: async () => failure,
			buildApproval: broken
		});
		assert.equal(plan, null);
	}
});

test('cancel skips the group for an empty or failed lookup', async () => {
	let builds = 0;
	for (const findIds of [
		async () => [],
		async () => {
			throw new Error('offline');
		}
	]) {
		assert.deepEqual(
			await planCancel({
				buildApproval,
				findIds,
				buildCancel: async () => {
					builds++;
					return success(1);
				}
			}),
			alone
		);
	}
	assert.equal(builds, 0);
});

test('cancel aborts a slow lookup even if it ignores the signal', async () => {
	let signal: AbortSignal | undefined;
	const plan = await planCancel({
		buildApproval,
		timeoutMs: 5,
		findIds: (s) => {
			signal = s;
			return new Promise<bigint[]>(() => {});
		},
		buildCancel: async () => success(1)
	});
	assert.deepEqual(plan, alone);
	assert.equal(signal?.aborted, true);
});

test('cancel tries at most 15 IDs and falls back when no group works', async () => {
	const calls: number[] = [];
	const plan = await planCancel({
		buildApproval,
		findIds: async () => ids,
		buildCancel: async (batch) => {
			calls.push(batch.length);
			if (batch.length === 1) throw new Error('failed');
			return batch.length === 3 ? success(0) : failure;
		}
	});
	assert.deepEqual(plan, alone);
	assert.deepEqual(calls, [15, 7, 3, 1]);
});

test('cancel includes four of nine deletes when the whole group is too large', async () => {
	const plan = await planCancel({
		buildApproval,
		findIds: async () => ids.slice(0, 9),
		buildCancel: async (batch) => success(batch.length > 4 ? 17 : 6, 'cancel')
	});
	assert.deepEqual(plan, { txns: success(6, 'cancel').txns, deletedIds: ids.slice(0, 4) });
});

test('cancel gives the lookup and every build one 3-second budget together', async (t) => {
	t.mock.timers.enable({ apis: ['setTimeout'] });
	const calls: number[] = [];
	let settled = false;
	const plan = planCancel({
		buildApproval,
		findIds: async () => {
			t.mock.timers.tick(1500);
			return [1n, 2n];
		},
		buildCancel: async (batch) => {
			calls.push(batch.length);
			if (batch.length === 2) {
				t.mock.timers.tick(1000);
				return failure;
			}
			return new Promise<never>(() => {});
		}
	}).finally(() => (settled = true));
	await new Promise((resolve) => setImmediate(resolve));
	assert.deepEqual(calls, [2, 1]);
	assert.equal(settled, false);
	t.mock.timers.tick(499);
	await new Promise((resolve) => setImmediate(resolve));
	assert.equal(settled, false);
	t.mock.timers.tick(1);
	assert.deepEqual(await plan, alone);
});

test('cancel starts no further build once its budget is spent', async () => {
	const calls: number[] = [];
	const plan = await planCancel({
		buildApproval,
		timeoutMs: 5,
		findIds: async () => [1n, 2n, 3n, 4n],
		buildCancel: async (batch) => {
			calls.push(batch.length);
			await new Promise((resolve) => setTimeout(resolve, 20));
			return failure;
		}
	});
	assert.deepEqual(plan, alone);
	await new Promise((resolve) => setTimeout(resolve, 40));
	assert.deepEqual(calls, [4]);
});
