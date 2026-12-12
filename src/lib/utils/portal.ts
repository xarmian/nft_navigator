type PortalNode = { parentElement: { closest(selector: string): Element | null } | null };

// Where a moved element goes: an open dialog it sits in (so it stays in the top layer), otherwise the body.
export function portalTarget(node: PortalNode, body: Element): Element {
	return node.parentElement?.closest('dialog[open]') ?? body;
}

// Move the element out of its ancestors so transformed or clipping ones can't position or clip it.
export function portal(node: HTMLElement) {
	portalTarget(node, document.body).appendChild(node);
	return {
		destroy() {
			node.remove();
		}
	};
}
