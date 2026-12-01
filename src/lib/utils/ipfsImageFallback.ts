// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { nextIpfsGatewayUrl } from './ipfs.ts';

type ImageLike = { tagName: string; src: string; currentSrc?: string };

function isImage(target: unknown): target is ImageLike {
	return (
		!!target &&
		typeof target === 'object' &&
		'src' in target &&
		(target as { tagName?: unknown }).tagName === 'IMG'
	);
}

/**
 * Capture-phase `error` listener: when an image on a known IPFS gateway fails,
 * retry it on the next gateway and stop the event so the component's own error
 * handler does not run while the retry is pending. Otherwise do nothing.
 */
export function handleIpfsImageError(event: Event): void {
	const target: unknown = event.target;
	if (!isImage(target)) return;
	const next = nextIpfsGatewayUrl(target.currentSrc || target.src);
	if (!next) return;
	event.stopImmediatePropagation();
	target.src = next;
}
