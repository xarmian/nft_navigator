const released = new Set<HTMLDialogElement>();
let latestRelease = 0;
let running = false;
const observed = new WeakSet<Element>();

function switchDialogs(root: ParentNode, dialogs: Iterable<HTMLDialogElement>, restore: boolean) {
	const focused = ((root.ownerDocument ?? root) as Document).activeElement as HTMLElement | null;
	let changed = false;
	for (const dialog of dialogs) {
		try {
			if (!dialog.isConnected || !dialog.open || dialog.matches(':modal') === restore) continue;

			// Opening a dialog can scroll its first focusable control into view.
			const scrolled = [dialog, ...dialog.querySelectorAll('*')]
				.filter(element => element.scrollTop || element.scrollLeft)
				.map(element => ({ element, top: element.scrollTop, left: element.scrollLeft }));
			changed = true;
			dialog.close();
			if (restore) {
				dialog.showModal();
			} else {
				dialog.show();
				released.add(dialog);
			}
			for (const { element, top, left } of scrolled) {
				element.scrollTo({ top, left, behavior: 'instant' });
			}
		} catch {
			// A dialog failure must not interrupt the wallet request or its result.
		}
	}
	if (changed && focused?.isConnected) {
		try {
			focused.focus({ preventScroll: true });
		} catch {
			// Focus restoration is best effort.
		}
	}
}

function restoreDialogs(root: ParentNode) {
	if (!released.size) return;
	// An earlier request may never settle. Restore its dialogs in current document order too.
	const dialogs = [...released];
	dialogs.sort((a, b) => {
		try {
			return a.compareDocumentPosition(b) & a.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
		} catch {
			return 0;
		}
	});
	released.clear();
	switchDialogs(root, dialogs, true);
}

/**
 * Makes open modal dialogs non-modal, so that a window elsewhere in the page can be used.
 * Call the returned function when the request ends.
 *
 * `covering` names the elements the window is added to, and the window inside them. It can
 * appear late, after another dialog opened or after the request failed, and it can stay open
 * after the request ended, so the dialogs stay below it for as long as it is there.
 */
export function releaseTopLayer(root: ParentNode = document, covering?: { host: string; window: string }): () => void {
	const release = ++latestRelease;
	running = true;
	const hosts = covering ? [...root.querySelectorAll(covering.host)] : [];
	const update = () => {
		if (covering && hosts.some(host => host.querySelector(covering.window))) {
			switchDialogs(root, root.querySelectorAll('dialog'), false);
		} else if (!running) {
			restoreDialogs(root);
		}
	};
	for (const host of hosts) {
		if (observed.has(host)) continue;
		observed.add(host);
		new MutationObserver(update).observe(host, { childList: true, subtree: true });
	}
	switchDialogs(root, root.querySelectorAll('dialog'), false);
	return () => {
		if (release !== latestRelease) return;
		running = false;
		update();
	};
}
