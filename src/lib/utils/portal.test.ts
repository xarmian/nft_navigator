import { test } from 'node:test';
import assert from 'node:assert/strict';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { portalTarget } from './portal.ts';

const body = { name: 'body' } as unknown as Element;

function nodeIn(openDialog: Element | null) {
	const selectors: string[] = [];
	const node = {
		parentElement: {
			closest(selector: string) {
				selectors.push(selector);
				return openDialog;
			}
		}
	};
	return { node, selectors };
}

test('an element inside an open dialog moves into that dialog', () => {
	const dialog = { name: 'dialog' } as unknown as Element;
	const { node, selectors } = nodeIn(dialog);
	assert.equal(portalTarget(node, body), dialog);
	assert.deepEqual(selectors, ['dialog[open]']);
});

test('an element outside any open dialog moves to the body', () => {
	const { node } = nodeIn(null);
	assert.equal(portalTarget(node, body), body);
});

test('an element with no parent moves to the body', () => {
	assert.equal(portalTarget({ parentElement: null }, body), body);
});
