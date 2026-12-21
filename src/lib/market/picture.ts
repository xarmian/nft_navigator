// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { IPFS_GATEWAY, resolveIpfsUrl } from '../utils/ipfs.ts';

export type Size = { width: number; height: number };

/** Reads the size from the first bytes of a PNG or JPEG file. Null for anything else. */
export function pictureSize(bytes: Uint8Array): Size | null {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	const size = (width: number, height: number) => (width && height ? { width, height } : null);
	if (bytes.length >= 24 && view.getUint32(0) === 0x89504e47) {
		return size(view.getUint32(16), view.getUint32(20));
	}
	if (bytes.length < 4 || view.getUint16(0) !== 0xffd8) return null;
	// A JPEG is a chain of segments. The one that starts a frame holds the size.
	let at = 2;
	while (at + 9 <= bytes.length && bytes[at] === 0xff) {
		const marker = bytes[at + 1];
		const frame = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
		if (frame) return size(view.getUint16(at + 7), view.getUint16(at + 5));
		at += 2 + view.getUint16(at + 2);
	}
	return null;
}

const HEAD = 32 * 1024;
const TIMEOUT = 1000;
const KNOWN_LIMIT = 2000;
const known = new Map<string, number>();

/**
 * Width divided by height, or null when it cannot be told quickly. Anyone can write a picture
 * address into a token, so the server only asks the two hosts that serve nearly all of the art.
 */
export async function pictureRatio(fetch: typeof globalThis.fetch, image: string) {
	const url = resolveIpfsUrl(image);
	if (!url?.startsWith('https://prod.cdn.highforge.io/') && !url?.startsWith(IPFS_GATEWAY)) {
		return null;
	}
	const answer = known.get(url);
	if (answer) return answer;
	try {
		const response = await fetch(url, {
			headers: { range: `bytes=0-${HEAD - 1}` },
			redirect: 'error',
			signal: AbortSignal.timeout(TIMEOUT)
		});
		// Without a partial answer this would be the whole file.
		if (response.status !== 206) {
			await response.body?.cancel();
			return null;
		}
		const size = pictureSize(new Uint8Array(await response.arrayBuffer()));
		if (!size) return null;
		if (known.size >= KNOWN_LIMIT) known.clear();
		const ratio = size.width / size.height;
		known.set(url, ratio);
		return ratio;
	} catch {
		return null;
	}
}

/** The position of the ratio closest to square, or 0 when none is known. */
export function closestToSquare(ratios: (number | null)[]): number {
	let best = 0;
	let distance = Infinity;
	ratios.forEach((ratio, index) => {
		if (!ratio) return;
		const from = Math.abs(Math.log(ratio));
		if (from < distance - 0.01) [best, distance] = [index, from];
	});
	return best;
}
