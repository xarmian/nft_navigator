import { goto } from '$app/navigation';
import type { OnNavigate } from '@sveltejs/kit';

const NAME = 'piece';

/** The piece a token page is about, or null for any other page. */
function pieceOf(target: OnNavigate['to']): string | null {
	const { cid, tokenid } = target?.params ?? {};
	return cid && tokenid ? `${cid}_${tokenid}` : null;
}

/** The picture of a piece that is on screen. A page can show one twice, so the used link wins. */
function pictureOf(key: string): HTMLElement | null {
	const shown = [
		...document.querySelectorAll<HTMLElement>(`[data-piece="${CSS.escape(key)}"]`)
	].filter((element) => {
		const box = element.getBoundingClientRect();
		return box.width > 0 && box.bottom > 0 && box.top < window.innerHeight;
	});
	const link = document.activeElement?.closest('a');
	return shown.find((element) => link?.contains(element)) ?? shown[0] ?? null;
}

/** The clicked piece grows into its own page, and shrinks back to its place on the way out. */
export function growPiece(navigation: OnNavigate): Promise<void> | void {
	if (!document.startViewTransition) return;
	if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
	const from = pieceOf(navigation.from);
	const to = pieceOf(navigation.to);
	const key = to ?? from;
	if (!key || from === to) return;
	const before = pictureOf(key);
	if (!before) return;

	before.style.viewTransitionName = NAME;
	let after: HTMLElement | null = null;
	return new Promise((resolve) => {
		const transition = document.startViewTransition(async () => {
			before.style.viewTransitionName = '';
			resolve();
			// A navigation that was given up leaves the page as it was.
			await navigation.complete.catch(() => {});
			// Going back while the picture was being taken moves the address but not the page.
			if (navigation.to && navigation.to.url.pathname !== location.pathname) {
				void goto(location.href, { replaceState: true });
				return;
			}
			after = pictureOf(key);
			if (after) after.style.viewTransitionName = NAME;
		});
		transition.ready.catch(() => {});
		transition.finished
			.catch(() => {})
			.finally(() => {
				if (after) after.style.viewTransitionName = '';
			});
	});
}
