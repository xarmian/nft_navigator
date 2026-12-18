import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const sources = ['ulujs/impl/arc72/index.js', 'ulujs/utils/mp.js'];

test('a ulujs upgrade that adds node reads must be checked against algosdk 3 response shapes', () => {
	for (const path of sources) {
		const source = readFileSync(new URL(import.meta.resolve(path)), 'utf8');
		assert.equal(source.match(/\.do\s*\(/g)?.length, 1, path);
	}
});

test('installed ulujs reads algosdk 3 account balances', () => {
	for (const path of sources) {
		const source = readFileSync(new URL(import.meta.resolve(path)), 'utf8');
		assert.ok(!/\[\s*['"]min-balance['"]\s*\]/.test(source), `${path} reads min-balance`);
		assert.ok(source.includes('Number(accInfo.minBalance)'), path);
	}
});

test('the ulujs patch is applied on install', () => {
	const { scripts } = JSON.parse(readFileSync('package.json', 'utf8'));
	assert.equal(scripts.postinstall, 'patch-package');
	const patch = readFileSync('patches/ulujs+3.0.2.patch', 'utf8');
	for (const path of sources) {
		assert.ok(patch.includes(path), path);
	}
});
