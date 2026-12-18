import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

test('ulujs constructors and marketplace calls use the wrapped client', () => {
	// Match through the statement so nested arguments are included.
	// /\b(?:new\s+(?:arc72|arc200|Contract|CONTRACT)|mp\.\w+)\s*\([^;]*/g
	const calls = /\b(?:new\s+(?:arc72|arc200|Contract|CONTRACT)|mp\.\w+)\s*\([^;]*/g;
	for (const file of globSync('src/**/*.{ts,js,svelte}')) {
		const source = readFileSync(file, 'utf8');
		if (!/\bfrom\s+['"]ulujs['"]/.test(source)) continue;
		for (const [call] of source.matchAll(calls)) {
			const client = call.startsWith('new')
				? /^[^(]+\([^,]+,\s*ulujsAlgodClient\s*[,)]/
				: /\balgodClient\s*:\s*ulujsAlgodClient\b/;
			assert.match(call, client, file);
			assert.doesNotMatch(call, /\balgodClient\b(?!\s*:)/, file);
		}
	}
});

test('a ulujs upgrade that adds node reads must be checked against algosdk 3 response shapes', () => {
	for (const path of ['ulujs/impl/arc72/index.js', 'ulujs/utils/mp.js']) {
		const source = readFileSync(new URL(import.meta.resolve(path)), 'utf8');
		assert.equal(source.match(/\.do\s*\(/g)?.length, 1, path);
	}
});
