import { mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// @ts-expect-error The installed Node types do not list registerHooks.
import { registerHooks } from 'node:module';

const CONTRACT = 797609;
const LISTING_APP = 1234;
const CURRENCIES = {
	voi: { type: 'voi', id: '0', decimals: 6 },
	arc200: { type: 'arc200', id: '6779767', decimals: 6 }
};
const TYPES = ['sale', 'auction', 'dutch'];

type AppCall = { appIndex?: number; appArgs?: Uint8Array[] };

/** Load the installed SDK with its listing function and byte encoder also exported. */
async function loadSdk() {
	registerHooks({
		load(url: string, context: unknown, nextLoad: (url: string, context: unknown) => any) {
			const loaded = nextLoad(url, context);
			if (!/\/arcpay-sdk\/dist\/main-[^/]+\.js$/.test(url)) return loaded;
			const source = String(loaded.source);
			for (const start of ['async function i1(', 'function Ii(', 'function j(', 'import z,']) {
				assert.ok(
					source.includes(`\n${start}`),
					`arcpay-sdk no longer has "${start}": find its new name and update this test`
				);
			}
			return {
				...loaded,
				source: `${source}\nexport { i1 as createListing, j as toBytes, z as algosdk };`
			};
		}
	});
	Object.assign(globalThis, { window: globalThis });
	const entry = import.meta.resolve('arcpay-sdk');
	const main = /from "(\.\/main-[^"]+\.js)"/.exec(readFileSync(new URL(entry), 'utf8'));
	assert.ok(main, 'arcpay-sdk no longer imports a main-*.js file');
	return import(new URL(main[1], entry).href);
}

// The SDK logs every simulated transaction.
mock.method(console, 'log', () => {});

const { createListing, toBytes, algosdk } = await loadSdk();
const address = algosdk.getApplicationAddress(1);

/** Create a listing with a stubbed network, and return the application calls sent to be signed. */
async function listingCalls(tokenId: string, currency: object, type: string): Promise<AppCall[]> {
	const sent: AppCall[] = [];
	const composer = algosdk.AtomicTransactionComposer.prototype;
	composer.simulate = async () => ({
		simulateResponse: { txnGroups: [{ txnResults: [{ txnResult: { applicationIndex: 1 } }] }] }
	});
	composer.execute = async function () {
		sent.push(...this.buildGroup().map(({ txn }: { txn: AppCall }) => txn));
		return { confirmedRound: 1, txIDs: ['TX'], methodResults: [] };
	};
	const reply = (value: object) => ({ do: async () => value });
	const algod = {
		getTransactionParams: () =>
			reply({
				fee: 1000,
				firstRound: 1,
				lastRound: 1000,
				genesisID: 'test',
				genesisHash: 'A'.repeat(43) + '='
			}),
		accountInformation: () => reply({}),
		getApplicationByID: () =>
			reply({ params: { 'global-state': [{ key: btoa('fees_app_id'), value: { uint: 99 } }] } })
	};
	const query = {
		select: () => query,
		eq: () => query,
		returns: async () => ({ data: [{ contracts: { byte_code: 'CoEBQw==' } }] })
	};
	await createListing(
		{ chain: 'voi', key: 'voi:mainnet', services: { getCreatedAppId: async () => LISTING_APP } },
		{ provide: () => {} },
		{ algodClient: algod, transactionSigner: async () => [] },
		{ from: () => query },
		{ address },
		{
			type,
			currency,
			price: 5,
			priceMin: 1,
			priceMax: 5,
			duration: 24,
			asset: { type: 'arc72', id: `${CONTRACT}/${tokenId}` }
		}
	);
	return sent.filter((txn) => txn.appArgs?.length);
}

/** The token ID bytes of the create call and of the approval, for every way to list a token. */
async function sentTokenIds(tokenId: string) {
	const found: { listing: string; created: Uint8Array; approved: Uint8Array }[] = [];
	for (const [name, currency] of Object.entries(CURRENCIES)) {
		for (const type of TYPES) {
			const listing = `${type} in ${name}`;
			const [create, approve] = await listingCalls(tokenId, currency, type);
			assert.deepEqual([...create.appArgs![0]], [...toBytes(CONTRACT, 8)], listing);
			assert.equal(approve.appIndex, CONTRACT, listing);
			found.push({ listing, created: create.appArgs![1], approved: approve.appArgs![2] });
		}
	}
	return found;
}

test('a large token ID reaches both listing transactions exactly', async () => {
	const uint256 = algosdk.ABIType.from('uint256');
	for (const id of [
		'9007199254740993',
		'137397648112249652901074940877813252028403930677483173863819927881753632514'
	]) {
		for (const { listing, created, approved } of await sentTokenIds(id)) {
			assert.equal(uint256.decode(created).toString(), id, `create call, ${listing}`);
			assert.equal(uint256.decode(approved).toString(), id, `approval, ${listing}`);
		}
	}
});

test('a small token ID is encoded as before', async () => {
	const before = [...toBytes(42, 32)];
	assert.deepEqual(before, [...new Array(31).fill(0), 42]);
	for (const { listing, created, approved } of await sentTokenIds('42')) {
		assert.deepEqual([...created], before, `create call, ${listing}`);
		assert.deepEqual([...approved], before, `approval, ${listing}`);
	}
});
