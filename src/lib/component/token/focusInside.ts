const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select, [tabindex="0"]';

/** Moves focus into a notice, keeps it there, and puts it back when the notice goes away. */
export function focusInside(node: HTMLElement) {
	const before = document.activeElement as HTMLElement | null;
	(node.querySelector<HTMLElement>(FOCUSABLE) ?? node).focus();

	function onkeydown(event: KeyboardEvent) {
		if (event.key !== 'Tab') return;
		const stops = [...node.querySelectorAll<HTMLElement>(FOCUSABLE)];
		if (!stops.length) return;
		const first = stops[0];
		const last = stops[stops.length - 1];
		if (event.shiftKey && document.activeElement === first) {
			event.preventDefault();
			last.focus();
		} else if (!event.shiftKey && document.activeElement === last) {
			event.preventDefault();
			first.focus();
		}
	}

	node.addEventListener('keydown', onkeydown);
	return {
		destroy() {
			node.removeEventListener('keydown', onkeydown);
			if (before?.isConnected) before.focus({ preventScroll: true });
		}
	};
}
