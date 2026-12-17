import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compare } from 'compare-versions';

const { packages } = JSON.parse(
	readFileSync(new URL('../../../package-lock.json', import.meta.url), 'utf8')
);

test('the app uses algosdk 3 with a compatible Pera connector for avm-wallet-svelte', () => {
	assert.match(packages['node_modules/algosdk'].version, /^3\./);
	const pera =
		packages['node_modules/avm-wallet-svelte/node_modules/@perawallet/connect'] ??
		packages['node_modules/@perawallet/connect'];
	assert.ok(compare(pera.version, '1.5.0', '>='));
});

test('arcpay-sdk builds algosdk 2 transactions and must sign them with algosdk 2 connectors', () => {
	const nested = 'node_modules/arcpay-sdk/node_modules/';
	assert.match(packages[nested + 'algosdk'].version, /^2\./);
	assert.equal(packages[nested + '@perawallet/connect'].version, '1.4.1');
	assert.match(packages[nested + '@blockshake/defly-connect'].version, /^1\.1\./);
});
