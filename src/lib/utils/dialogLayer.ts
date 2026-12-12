const released = new Set<HTMLDialogElement>();
let latestRelease = 0;
let pendingRestore: MutationObserver | undefined;

function cancelPendingRestore() {
	pendingRestore?.disconnect();
	pendingRestore = undefined;
}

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

export function releaseTopLayer(root: ParentNode = document, coveringSelector?: string): () => void {
	const release = ++latestRelease;
	cancelPendingRestore();
	switchDialogs(root, root.querySelectorAll('dialog'), false);
	return function restore() {
		if (release !== latestRelease || !released.size) return;
		if (coveringSelector && root.querySelector(coveringSelector)) {
			if (!pendingRestore) {
				pendingRestore = new MutationObserver(restore);
				pendingRestore.observe(root, { childList: true, subtree: true });
			}
			return;
		}
		cancelPendingRestore();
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
	};
}
