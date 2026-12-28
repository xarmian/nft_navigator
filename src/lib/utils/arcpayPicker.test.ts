import { mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// @ts-expect-error The installed Node types do not list registerHooks.
import { registerHooks } from 'node:module';

/** Load the installed SDK with its wallet reader and HTTP client also exported. */
async function loadSdk() {
	registerHooks({
		load(url: string, context: unknown, nextLoad: (url: string, context: unknown) => any) {
			const loaded = nextLoad(url, context);
			if (!/\/arcpay-sdk\/dist\/main-[^/]+\.js$/.test(url)) return loaded;
			const source = String(loaded.source);
			for (const start of ['async function pw(', 'const le = ']) {
				assert.ok(
					source.includes(`\n${start}`),
					`arcpay-sdk no longer has "${start}": find its new name and update this test`
				);
			}
			return { ...loaded, source: `${source}\nexport { pw as getAddressAssets, le as http };` };
		}
	});
	Object.assign(globalThis, { window: globalThis });
	const entry = import.meta.resolve('arcpay-sdk');
	const main = /from "(\.\/main-[^"]+\.js)"/.exec(readFileSync(new URL(entry), 'utf8'));
	assert.ok(main, 'arcpay-sdk no longer imports a main-*.js file');
	return import(new URL(main[1], entry).href);
}

const { getAddressAssets, http } = await loadSdk();

test('a piece with empty or unreadable metadata does not stop the wallet from loading', async () => {
	const metadata = ['', 'not json', 'null', JSON.stringify({ name: 'Good piece' })];
	const tokens = metadata.map((value, tokenId) => ({
		contractId: 797609,
		tokenId,
		metadata: value
	}));
	mock.method(http, 'get', async () => ({ data: { tokens } }));

	const assets: { id: string; name?: string }[] = await getAddressAssets(
		{},
		'OWNER',
		'voi:mainnet'
	);

	assert.deepEqual(
		assets.map(({ id }) => id),
		['797609/0', '797609/1', '797609/2', '797609/3']
	);
	assert.equal(assets[3].name, 'Good piece');
});
