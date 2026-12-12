import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { releaseTopLayer } from './dialogLayer.ts';

function setup() {
	const calls: string[] = [];
	const focus = {
		isConnected: true,
		focus(options: FocusOptions) {
			calls.push(options.preventScroll ? 'focus' : 'scroll');
			root.activeElement = focus;
		}
	};
	const root = {
		activeElement: focus as typeof focus | null,
		querySelectorAll: () => [outer, inner]
	};

	function dialog(name: string) {
		const content = {
			scrollTop: 100, scrollLeft: 0,
			scrollTo({ top }: { top: number }) { this.scrollTop = top; }
		};
		return {
			open: true, modal: true, isConnected: true, content,
			matches(selector: string) { return selector === ':modal' && this.modal; },
			querySelectorAll: () => [content],
			DOCUMENT_POSITION_FOLLOWING: 4,
			compareDocumentPosition: () => name === 'outer' ? 4 : 2,
			close() {
				calls.push(name + '.close');
				this.open = this.modal = false;
				root.activeElement = null;
			},
			show() {
				calls.push(name + '.show');
				this.open = true;
				content.scrollTop = 0;
			},
			showModal() {
				calls.push(name + '.showModal');
				this.open = this.modal = true;
				content.scrollTop = 0;
			}
		};
	}
	const outer = dialog('outer');
	const inner = dialog('inner');
	return { root: root as unknown as ParentNode, outer, inner, focus, calls };
}

function setupWindows(t: TestContext) {
	const dialogs = setup();
	const windows = new Set<string>();
	const observed = new Set<unknown>();
	const callbacks = new Set<() => void>();
	const host = { querySelector: (query: string) => (query === '.window' && windows.size ? {} : null) };
	const all = dialogs.root.querySelectorAll.bind(dialogs.root);
	const root = Object.assign(dialogs.root, {
		querySelectorAll: (query: string) => (query === '.host' ? [host] : all(query))
	}) as unknown as ParentNode;
	class Observer {
		callback: () => void;
		constructor(callback: () => void) { this.callback = callback; }
		observe(target: unknown, options: MutationObserverInit) {
			assert.ok(options.childList && options.subtree);
			assert.ok(!observed.has(target), 'a host is observed once');
			observed.add(target);
			callbacks.add(this.callback);
		}
		disconnect() {}
	}
	Object.assign(globalThis, { MutationObserver: Observer });
	t.after(() => { Reflect.deleteProperty(globalThis, 'MutationObserver'); });
	const notify = () => { for (const callback of callbacks) callback(); };
	return {
		...dialogs,
		add(name: string) { windows.add(name); notify(); },
		remove(name: string) { windows.delete(name); notify(); },
		release: () => releaseTopLayer(root, { host: '.host', window: '.window' })
	};
}

test('restoration is immediate when no window is open', (t) => {
	const { release, outer, inner } = setupWindows(t);
	const restore = release();
	assert.ok(!outer.modal && !inner.modal);
	restore();
	assert.ok(outer.modal && inner.modal);
});

test('restoration waits for the last window and happens once', (t) => {
	const { release, add, remove, outer, inner, calls } = setupWindows(t);
	const restore = release();
	add('first');
	add('second');
	calls.length = 0;
	restore();
	remove('first');
	assert.deepEqual(calls, []);
	remove('second');
	assert.ok(outer.modal && inner.modal);
	restore();
	assert.deepEqual(calls, ['outer.close', 'outer.showModal', 'inner.close', 'inner.showModal', 'focus']);
});

test('a window that appears after the call ended still goes above the dialogs', (t) => {
	const { release, add, remove, outer, inner } = setupWindows(t);
	release()();
	assert.ok(outer.modal && inner.modal);
	add('error');
	assert.ok(outer.open && inner.open && !outer.modal && !inner.modal);
	remove('error');
	assert.ok(outer.modal && inner.modal);
});

test('a dialog opened before the window appears does not cover it', (t) => {
	const { release, add, inner } = setupWindows(t);
	inner.open = inner.modal = false;
	release();
	inner.showModal();
	add('wallet');
	assert.ok(inner.open && !inner.modal);
});

test('a window closed without an answer leaves the dialogs open and non-modal', (t) => {
	const { release, add, remove, outer, inner } = setupWindows(t);
	release();
	add('wallet');
	remove('wallet');
	assert.ok(outer.open && inner.open && !outer.modal && !inner.modal);
});

test('an older call that ends does not restore while a newer one is running', (t) => {
	const { release, add, remove, outer, inner } = setupWindows(t);
	const older = release();
	const newer = release();
	add('wallet');
	older();
	remove('wallet');
	assert.ok(!outer.modal && !inner.modal);
	newer();
	assert.ok(outer.modal && inner.modal);
});

test('nested dialogs stay open and restore in document order with the inner dialog on top', () => {
	const { root, outer, inner, calls } = setup();
	const restore = releaseTopLayer(root);
	assert.deepEqual(calls, ['outer.close', 'outer.show', 'inner.close', 'inner.show', 'focus']);
	assert.ok(outer.open && inner.open && !outer.modal && !inner.modal);
	assert.equal(inner.content.scrollTop, 100);
	calls.length = 0;
	restore();
	restore();
	assert.deepEqual(calls, ['outer.close', 'outer.showModal', 'inner.close', 'inner.showModal', 'focus']);
	assert.equal(inner.content.scrollTop, 100);
});

test('non-modal and closed dialogs are left alone', () => {
	const { root, outer, inner, calls } = setup();
	outer.modal = false;
	inner.open = inner.modal = false;
	releaseTopLayer(root)();
	assert.deepEqual(calls, []);
});

test('restoration skips dialogs closed or removed during the call', () => {
	const { root, outer, inner, calls } = setup();
	const restore = releaseTopLayer(root);
	inner.close();
	outer.isConnected = false;
	calls.length = 0;
	restore();
	assert.deepEqual(calls, []);
});

test('only the latest release restores dialogs, including those from an unanswered call', () => {
	const { root, outer, inner, calls } = setup();
	outer.open = outer.modal = false;
	const older = releaseTopLayer(root);
	outer.showModal();
	const newer = releaseTopLayer(root);
	calls.length = 0;
	older();
	assert.deepEqual(calls, []);
	assert.ok(!outer.modal && !inner.modal);
	newer();
	assert.deepEqual(calls, ['outer.close', 'outer.showModal', 'inner.close', 'inner.showModal', 'focus']);
});

test('a disconnected focus target is skipped when restoring', () => {
	const { root, focus, calls } = setup();
	const restore = releaseTopLayer(root);
	focus.isConnected = false;
	calls.length = 0;
	restore();
	assert.ok(!calls.includes('focus'));
});

test('one dialog throwing during release or restore does not block the others', () => {
	const { root, outer, inner } = setup();
	const fail = () => { throw new Error('Dialog unavailable'); };
	const close = outer.close;
	outer.close = fail;
	const firstRestore = releaseTopLayer(root);
	assert.ok(inner.open && !inner.modal);
	firstRestore();
	assert.ok(inner.modal);
	outer.close = close;
	const restore = releaseTopLayer(root);
	outer.showModal = fail;
	restore();
	assert.ok(inner.modal);
});
