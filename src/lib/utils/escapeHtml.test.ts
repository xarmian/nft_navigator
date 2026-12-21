import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { escapeHtml } from './escapeHtml.ts';

test('text keeps its meaning and cannot be read as markup', () => {
	assert.equal(escapeHtml('Fish & Chips'), 'Fish &amp; Chips');
	assert.equal(escapeHtml(`<b a="1" c='2'>`), '&lt;b a=&quot;1&quot; c=&#39;2&#39;&gt;');
	assert.equal(escapeHtml(7), '7');
	assert.equal(escapeHtml(undefined), '');
	assert.equal(escapeHtml(null), '');
});

test('tooltips escape every name and address they show', () => {
	const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
	const pie = read('lib/component/ui/PieChart.svelte');
	assert.match(pie, /src="\${escapeHtml\(getImageUrl\(/);
	assert.match(pie, /alt="\${escapeHtml\(collection\.highforgeData\?\.title/);
	assert.match(pie, /\${escapeHtml\(collection\.highforgeData\?\.title \|\| `Collection #/);
	assert.doesNotMatch(pie, /\${collection\.highforgeData\?\.title/);
	const owners = read(
		'routes/(site)/collection/[cid]/[...subpage]/components/CollectionAnalytics.svelte'
	);
	assert.match(owners, /\${escapeHtml\(item\.name\)}/);
	assert.doesNotMatch(owners, /\${item\.name}/);
	const wheel = read('routes/(site)/nftgames/SpinWheel.svelte');
	const start = wheel.indexOf('tooltipElement.innerHTML');
	const tooltip = wheel.slice(start, wheel.indexOf('`;', start));
	const shown = tooltip.match(/\${[^}]*}/g);
	assert.deepEqual(shown, [
		'${escapeHtml(name)}',
		'${escapeHtml(address)}',
		'${escapeHtml(points)}'
	]);
});
